// node tests/motorcycle-cockpit.mjs
// The view from the motorcycle's seat: hands, levers, dash, picture and cost.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {CHARACTERS} from '../src/characters.js';
import {decodeVisitors} from '../src/visitor-library.js';
import {position as skinned} from './visitor-skin.mjs';
import {MotorcycleCockpit,bar} from '../src/motorcycle-cockpit.js';
import {MotorcycleSeat} from '../src/motorcycle-seat.js';
import {Dash,clock} from '../src/motorcycle-dash.js';
import {display} from '../src/motorcycle-front.js';
import {eye,grips,gripRadius,size,rubber,plastic,mirror,visor} from '../src/motorcycle-shape.js';

const V=(...p)=>new T.Vector3(...p),RAD=Math.PI/180,machine=32;
const light={u:{haze:{value:.0006}}},seat=new MotorcycleCockpit(light),{solid,glass,arms,uniforms:u}=seat;
const {position,normal,uv,rig}=solid.geometry.attributes,ids=[...Array(position.count).keys()];
const P=i=>V().fromBufferAttribute(position,i),N=i=>V().fromBufferAttribute(normal,i);
const tile=i=>rig.getX(i),follows=i=>rig.getY(i)/255,squeezed=i=>rig.getZ(i)/255,twisted=i=>rig.getW(i)/255;
const fabric={finger:9,sleeve:10,cuff:11,back:15,thumb:16,strap:17};
const of=(...tiles)=>ids.filter(i=>tiles.includes(tile(i)));
const gloves=of(fabric.finger,fabric.back,fabric.thumb,fabric.strap);

// Cost: two draws, the clear screen last, and fewer triangles than the bicycle's view.
const triangles=[solid,glass].map(m=>m.geometry.index.count/3),bytes=[solid,glass].flatMap(m=>
  [m.geometry.index,...Object.values(m.geometry.attributes)]).reduce((a,b)=>a+b.array.byteLength,0);
assert(triangles[0]+triangles[1]<17000,'triangles '+triangles);assert(bytes<800000,'bytes '+bytes);
const drawn=[];seat.scene.traverse(o=>{if(o.isMesh)drawn.push(o)});
assert.deepEqual(drawn,[solid,glass]);
assert(glass.material.transparent&&!glass.material.depthWrite&&glass.renderOrder>solid.renderOrder);
for(const mesh of drawn){
  const {index,attributes}=mesh.geometry,a=V(),b=V(),c=V(),n=V(),out=V();
  for(const {array} of Object.values(attributes))assert(array.every(Number.isFinite));
  for(let i=0;i<attributes.normal.count;i++)assert(Math.abs(n.fromBufferAttribute(attributes.normal,i).length()-1)<1e-4);
  for(let i=0;i<index.count;i+=3){
    const [p,q,r]=[0,1,2].map(k=>index.getX(i+k));
    a.fromBufferAttribute(attributes.position,p);b.fromBufferAttribute(attributes.position,q).sub(a);c.fromBufferAttribute(attributes.position,r).sub(a);
    out.set(0,0,0);for(const k of [p,q,r])out.add(n.fromBufferAttribute(attributes.normal,k));
    if(b.cross(c).lengthSq()>1e-24)assert(b.dot(out)>0,'a triangle faces inward')
  }
}

// The vertex shader's movement: throttle, brake lever, then the bars.
const moved=i=>{
  const p=P(i);
  for(const [m,k] of [[u.throttle,twisted(i)],[u.brake,squeezed(i)],[u.bars,follows(i)]])p.lerp(p.clone().applyMatrix4(m.value),k);
  return p
};
const contact={};
for(const s of [1,-1]){
  const side=i=>-s*P(i).x>0,hand=gloves.filter(side);
  const line=new T.Line3(...grips.map(([x,y,z])=>V(-s*x,y,z))),axis=line.delta(V()).normalize();
  // Fingers and thumb close round the grip and never sink into it.
  const close=hand.map(i=>[i,line.closestPointToPoint(P(i),true,V()).distanceTo(P(i))]);
  const least=Math.min(...close.map(v=>v[1]));
  assert(least>gripRadius-.0006&&least<gripRadius+.001,'glove and grip '+least);
  const touching=close.filter(([i,r])=>[fabric.finger,fabric.thumb].includes(tile(i))&&r<gripRadius+.004).map(([i])=>i);
  const up=V(0,1,0).addScaledVector(axis,-axis.y).normalize(),fore=V().crossVectors(up,axis).normalize();
  const round=touching.map(i=>P(i).sub(line.start)).map(d=>Math.atan2(d.dot(up),d.dot(fore))).sort((a,b)=>a-b);
  const open=Math.max(...round.map((a,i)=>(round[i+1]??round[0]+2*Math.PI)-a))/RAD;
  assert(open<200,'the hand is open by '+open);
  // All of the glove and the grip turn with the bars, the shoulder stays put.
  assert(hand.every(i=>follows(i)===1)&&of(machine+rubber).filter(side).some(i=>follows(i)===1));
  const shoulder=of(fabric.sleeve).filter(i=>side(i)&&P(i).z<-.31);
  assert(shoulder.length>40&&shoulder.every(i=>follows(i)<.02));
  // The index finger rests on the lever at any squeeze of the brake.
  const path=new T.CatmullRomCurve3([[.166,1.003,.383],[.2,.997,.383],[.26,.985,.365],[.325,.9735,.337]].map(([x,y,z])=>V(-s*x,y,z))).getPoints(60);
  const gap=(list,brake)=>{
    const bent=path.map(p=>brake?p.clone().applyMatrix4(u.brake.value):p);let best=1;
    for(const i of list){
      const p=moved(i);
      for(let k=1;k<bent.length;k++)best=Math.min(best,new T.Line3(bent[k-1],bent[k]).closestPointToPoint(p,true,V()).distanceTo(p)-.0072+.0012*k/60)
    }
    return best*1000
  };
  const first=path[30].z-.02,index=hand.filter(i=>tile(i)===fabric.finger&&P(i).z>first),rest=hand.filter(i=>tile(i)===fabric.finger&&P(i).z<=first&&!squeezed(i));
  for(const brake of s>0?[0,.3,.6,1]:[0]){
    seat.hands(0,brake,0);
    const on=gap(index,s>0),others=gap(rest,s>0);
    assert(on>-.5&&on<1.5,`index finger ${on} mm from the ${s>0?'brake':'clutch'} lever`);
    assert(others>1,`brake lever ${others} mm from the other fingers`);
    contact[(s>0?'brake ':'clutch ')+brake]=+on.toFixed(2)
  }
  seat.hands(0,0,0)
}
// Pulling the brake brings the lever toward the grip. Rolling the throttle
// drops the wrist. Positive steering turns the bars to the left.
{
  const tip=ids.filter(i=>squeezed(i)===1&&tile(i)>=machine).sort((a,b)=>P(a).x-P(b).x)[0],wrist=of(fabric.strap).filter(i=>P(i).x<0)[0];
  const [a,b]=[tip,wrist].map(moved);
  seat.hands(0,1,0);assert(moved(tip).z<a.z-.015&&moved(tip).distanceTo(a)<.05);
  seat.hands(0,0,1);assert(moved(wrist).y<b.y-.005);
  seat.hands(.3,0,0);assert(V(...bar(-1,[0,0,0])).applyMatrix4(u.bars.value).z<bar(-1,[0,0,0])[2]-.05);
  // A sleeve does not stretch or fold when the bars turn all the way.
  const edges=[],{index}=solid.geometry;
  for(let i=0;i<index.count;i+=3)if(tile(index.getX(i))===fabric.sleeve)for(const k of [0,1,2])edges.push([index.getX(i+k),index.getX(i+(k+1)%3)]);
  const long=edges.map(([i,j])=>P(i).distanceTo(P(j)));
  for(const steer of [-.5,-.25,.25,.5]){
    seat.hands(steer,0,0);
    edges.forEach(([i,j],k)=>{if(long[k]>.012){const f=moved(i).distanceTo(moved(j))/long[k];assert(f>.45&&f<1.8,`sleeve stretched to ${f} at ${steer}`)}})
  }
  seat.hands(0,0,0)
}

// What is in the picture. The camera below is the game's own on a motorcycle.
let draws=0;
const renderer={autoClear:true,clearDepth(){},render(){draws++}},world=new T.PerspectiveCamera();
const rider={state:{mode:'moto',yaw:0,pitch:-4,x:0,z:0,foot:0},speed:0,turn:0,distance:0,bob:0,ride:{lean:0,look:0,values:{speed:0,throttle:0,brake:0,limit:25}}};
const view=(w,h,{speed=0,lean=0,look=0,pitch=-4,turn=0,reduced=false}={})=>{
  world.aspect=w/h;world.fov=(world.aspect<.9?82:world.aspect>2.1?64:69)+Math.max(0,speed-4)*.45;
  world.position.set(0,eye.y,0);world.rotation.set(pitch*RAD,-look*RAD,0,'YXZ');world.updateMatrixWorld(true);world.updateProjectionMatrix();
  Object.assign(rider,{speed,turn});rider.state.pitch=pitch;Object.assign(rider.ride,{lean,look});rider.ride.values.speed=speed;
  seat.raising=1;seat.lastYaw=null;
  seat.render(renderer,world,rider,0,false,reduced);
  seat.scene.updateMatrixWorld(true);seat.cam.updateMatrixWorld(true)
};
const project=p=>p.applyMatrix4(solid.matrixWorld).project(seat.cam);
const depth=p=>-p.applyMatrix4(solid.matrixWorld).applyMatrix4(seat.cam.matrixWorldInverse).z;
const inside=p=>depth(p.clone())>seat.cam.near&&(p=project(p),Math.abs(p.x)<1&&Math.abs(p.y)<1);
const dash=of(machine+visor),glassy=of(machine+mirror),hood=ids.filter(i=>tile(i)===machine+plastic&&P(i).y>1&&Math.abs(P(i).x)<.13&&P(i).z>.52);
assert.equal(dash.length,4);assert(hood.length>20);
const share=list=>list.filter(i=>inside(P(i))).length/list.length;
const lineAt=d=>V(0,0,-d).project(world).y;
const sizes=[[320,912],[375,812],[393,852],[540,720],[768,1024],[800,800],[1024,768],[1280,720],[812,375],[2200,850],[3440,1440]];
const seen={};
for(const [w,h] of sizes){
  const upright=w<h,part=[];
  for(const speed of [0,5,11.2,20.1])for(const lean of speed?[-35,0,35]:[0]){
    view(w,h,{speed,lean});
    const at=w+'x'+h+' at '+speed+' m/s, lean '+lean;
    assert.equal(share(dash),1,'dash outside the picture, '+at);
    const hands=share(gloves);part.push(hands);
    assert(hands>(upright?.8:speed?.6:.4),`only ${hands} of the hands in the picture, `+at);
    assert(share(glassy)>=(w<350?.6:1),'mirrors outside the picture, '+at);
    // The road ahead stays free: a stop line 5.5 m away when standing.
    const top=Math.max(...hood.map(i=>project(P(i)).y)),clear=speed>9?8:speed?7:5.5;
    if(lean)continue;
    assert(lineAt(clear)>top,`a line ${clear} m ahead is hidden, `+at);
    // Both mirrors look back down the street, with the horizon across them.
    for(const s of [1,-1]){
      const rays=glassy.filter(i=>s*P(i).x>0).map(i=>P(i).applyMatrix4(solid.matrixWorld).reflect(
        V(s*(u.aim.value.x+.2*(uv.getX(i)-.5)),u.aim.value.y+.1*(uv.getY(i)-.5),-1).normalize().transformDirection(solid.matrixWorld)).normalize());
      assert(rays.every(r=>r.z>.8)&&rays.some(r=>r.y>.03)&&rays.some(r=>r.y<-.06),'no street in the mirrors, '+at)
    }
  }
  seen[w+'x'+h]=Math.round(100*Math.min(...part))
}
// The dash is large enough to read: a digit of the speed, in points.
{
  view(1280,720,{speed:11.2});
  const tall=Math.abs(project(P(dash[0])).y-project(P(dash[2])).y)*360*.42;
  assert(tall>18,'digits are '+tall+' px tall')
}
// The chosen character's own sleeves, once the characters have loaded.
{
  const drawn=()=>{const list=[];seat.scene.traverse(o=>{if(o.isMesh&&o.visible)list.push(o)});return list};
  seat.wear('m07');assert(!arms.id&&drawn().length===2&&u.dressed.value.length()===0,'the jacket stays until then');
  const packed=gunzipSync(readFileSync(new URL('../public/world/visitors.gz',import.meta.url)));
  light.visitors=decodeVisitors(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength));
  // From the wearer's axes to the machine's.
  arms.mesh.updateMatrix();
  const at=i=>skinned({mesh:arms.mesh,visitor:arms.visitor},i).clone().applyMatrix4(arms.mesh.matrix);
  const bone=(j,length)=>{const m=arms.visitor.pose[j].clone().multiply(arms.visitor.bind[j].clone().invert()).premultiply(arms.mesh.matrix);return [V(0,0,0),V(0,length,0)].map(p=>p.applyMatrix4(m))};
  // How the shader draws the knitted cuffs out over a sleeve, measured up the arm.
  let wide=0,closed=0;
  for(const {id} of CHARACTERS){
    seat.wear(id);
    assert.deepEqual(drawn(),[solid,glass,arms.mesh]);assert.equal(arms.id,id);
    assert(!arms.visitor.shader.transparent&&triangles[0]+triangles[1]+arms.mesh.geometry.index.count/3<17000);
    seat.hands(0,0,0);
    if(!closed){
      const {value:d}=u.dressed,wrist=V(...bar(1,[0,-14,88])),up=d.clone().normalize();
      assert(Math.abs(d.length()-.025)<1e-6&&up.distanceTo(bone(7,.279)[0].sub(wrist).normalize())<1e-6);
      for(const i of of(fabric.cuff))if(P(i).x<0){
        const p=P(i),along=p.addScaledVector(d,1-T.MathUtils.smoothstep(p.z,.176,.209)).sub(wrist).dot(up),r=p.addScaledVector(up,-along).length();
        closed=Math.max(closed,along);if(r>.035)wide=Math.max(wide,along)
      }
      assert(wide>.045&&closed>.06,`the cuffs end at ${wide} and ${closed}`)
    }
    // Where the sleeves are cut open, matched by place because seams split points.
    const {index,attributes:{position:p}}=arms.mesh.geometry,open=new Map(),key=k=>[0,1,2].map(j=>Math.round(p.getComponent(k,j)*1e5)).join();
    for(let i=0;i<index.count;i++){
      const a=index.getX(i),b=index.getX(i%3<2?i+1:i-2);
      if(!open.delete(key(b)+'|'+key(a)))open.set(key(a)+'|'+key(b),a)
    }
    for(const steer of [-.5,-.2,0,.2,.5])for(const throttle of [0,1]){
      seat.hands(steer,0,throttle);
      for(const s of [1,-1]){
        const [top,joint]=bone(s>0?6:11,.31),[bend,end]=bone(s>0?7:12,.279);
        assert(joint.distanceTo(bend)<1e-6,'the elbow comes apart');
        for(const f of [top.distanceTo(joint)/.31,bend.distanceTo(end)/.279])assert(f>.85&&f<1.25,`an arm stretched to ${f} at ${steer}`);
        // The cuff turns with the glove and hides where the sleeve is cut.
        const wrist=V(...bar(s,[0,-14,88]));if(s>0)wrist.applyMatrix4(u.throttle.value);wrist.applyMatrix4(u.bars.value);
        const axis=bend.clone().sub(wrist).normalize();
        const ends=[...open.values()].map(at).filter(p=>s*p.x<0).map(p=>p.sub(wrist)).map(p=>[p.dot(axis),p]).filter(([along])=>along<.15);
        assert(ends.length>5);
        for(const [along,p] of ends)assert(along>.01&&p.addScaledVector(axis,-along).length()<.03*Math.min(1,(closed-along)/(closed-wide)),`${id}: the sleeve is cut ${along} m up the arm at ${steer}, throttle ${throttle}`)
      }
    }
  }
  seat.hands(0,0,0);
  // Lit where the rider is, without the haze of the distance.
  rider.state.yaw=90;world.position.set(300,eye.y,-200);
  seat.raising=1;seat.render(renderer,world,rider,0,false,false);
  assert(V(0,0,0).applyMatrix4(arms.place).distanceTo(world.position)<1e-6&&V(0,0,-1).transformDirection(arms.place).distanceTo(V(1,0,0))<1e-6);
  assert.equal(arms.visitor.shader.uniforms.haze.value,0);assert.equal(light.u.haze.value,.0006);
  rider.state.yaw=0
}
// Looking about never shows where a sleeve or the tank ends. Over the
// shoulder there is only the street.
{
  const ends=ids.filter(i=>tile(i)===fabric.sleeve&&P(i).z<-.3||tile(i)>=machine&&P(i).z<-.175);
  assert(ends.length>100);
  // Nobody has more fabric at the shoulders than f04.
  seat.wear('f04');
  const {position:p}=arms.mesh.geometry.attributes,all=[...Array(p.count).keys()],{joints}=light.visitors.get('f04');
  const high=all.filter(i=>{
    const q=V().fromBufferAttribute(p,i),[top,bend]=['UpperArm','Forearm'].map(k=>V(...joints[(q.x<0?'R ':'L ')+k]));
    return q.sub(bend).dot(top.sub(bend).normalize())>.24
  });
  assert(high.length>60);
  const shown=i=>{
    const q=skinned({mesh:arms.mesh,visitor:arms.visitor},i).clone().applyMatrix4(arms.mesh.matrixWorld);
    return -q.clone().applyMatrix4(seat.cam.matrixWorldInverse).z>seat.cam.near&&(q.project(seat.cam),Math.abs(q.x)<1&&Math.abs(q.y)<1)
  };
  for(const [w,h] of sizes)for(const speed of [0,11])for(const lean of [-35,0,35])for(const pitch of [-60,-4,40])for(const look of [0,15,30,45,50,55,60,75,90,120,150]){
    view(w,h,{speed,lean,look,pitch});
    const bad=ends.find(i=>inside(P(i))),where=` at ${w}x${h}, look ${look}, pitch ${pitch}, lean ${lean}`;
    assert(bad===undefined,'a cut end shows'+where);assert(!high.some(shown),'a shoulder shows'+where);
    if(look>=90)assert(!ids.some(i=>i%7===0&&inside(P(i)))&&!all.some(shown),'something is in the way'+where)
  }
}
// Reduce motion: no lean, no shake, no dive, still hands.
{
  const pose=()=>{seat.scene.updateMatrixWorld(true);return [...solid.matrixWorld.elements,...u.throttle.value.elements,seat.cam.fov,...[6,7,11,12].flatMap(j=>arms.visitor.pose[j].elements)]};
  const ride=(reduced,n)=>{
    seat.raising=1;seat.lastYaw=null;const list=[];
    for(let i=0;i<n;i++){
      Object.assign(rider,{speed:8+Math.sin(i),distance:i*.2,bob:1});seat.engine.load=i%2;rider.ride.lean=20*Math.sin(i/5);rider.ride.look=0;rider.state.pitch=-4;
      seat.render(renderer,world,rider,1/60,false,reduced);list.push(pose())
    }
    return list
  };
  const calm=ride(true,30);
  for(const p of calm)p.forEach((v,i)=>assert(Math.abs(v-calm[0][i])<1e-6,'something moves with Reduce motion on'));
  const lively=ride(false,30);assert(lively.some((p,i)=>i&&Math.abs(p[0]-lively[0][0])>.001));
  const still=(rider.speed=0,rider.ride.lean=0,ride(false,1),[0,1,2].map(()=>{seat.render(renderer,world,rider,1/60,false,false);return pose()[13]}));
  assert(new Set(still).size>1&&Math.max(...still)-Math.min(...still)<.0015,'the engine should shake the machine a little')
}
// Leaning right lowers the right end of the bars. Steering follows the bend.
{
  view(1280,720,{speed:11,lean:25});
  const [right,left]=[1,-1].map(s=>V(...bar(s,[0,0,0])).applyMatrix4(solid.matrixWorld).y);
  assert(right<left-.05);
  seat.lastYaw=null;
  for(let i=0;i<60;i++){rider.speed=5;rider.state.yaw=i*.6;seat.render(renderer,world,rider,1/60,false,false)}
  assert(seat.steer<-.05,'the bars should turn right in a right turn');rider.state.yaw=0
}
// Not drawn in photo mode or on foot. The renderer is left as it was found.
{
  draws=0;seat.raising=1;
  seat.render(renderer,world,rider,1/60,true,false);assert.equal(draws,0);
  seat.raising=1;rider.state.mode='walk';
  for(let i=0;i<60;i++)seat.render(renderer,world,rider,1/60,false,false);
  assert(draws>3&&draws<40&&seat.raising<.01,'fades out in '+draws);
  rider.state.mode='moto';assert(renderer.autoClear);
  // A game without the riding module's values still gets a picture.
  seat.raising=1;seat.render(renderer,world,{state:{mode:'moto',yaw:10}},1/60,false,false)
}

// The dash says how fast, in which gear, how fast is allowed and what time it is.
assert.deepEqual([[0,5],[9,41],[12,0],[13,7],[23,59]].map(([h,m])=>clock(new Date(2026,9,3,h,m))),['12:05','9:41','12:00','1:07','11:59']);
{
  const words=[],lines=[];
  const ink=new Proxy({},{get:(o,k)=>k==='fillText'?(t=>words.push(String(t))):k==='stroke'?()=>lines.push(o.strokeStyle):o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
  globalThis.document={createElement:()=>({getContext:()=>ink})};
  const dash=new Dash();delete globalThis.document;
  assert(dash.show({mph:24,gear:3,limit:25,time:'9:41'}));
  for(const t of ['24','mph','3','LIMIT','25','9:41','10','12'])assert(words.includes(t),'the dash does not show '+t);
  assert(!dash.show({mph:24,gear:3,limit:25,time:'9:41'}),'nothing changed, nothing to draw');
  const amber=lines.length;lines.length=0;
  dash.show({mph:31,gear:4,limit:25,time:'9:41'});assert.equal(lines.length,amber);assert(lines.includes('#f0a63a'),'amber when over the limit');
  words.length=0;dash.show({mph:0,gear:0,limit:0,time:'9:41'});assert(words.includes('N')&&!words.includes('LIMIT'));
  dash.dispose()
}
assert(display.w>.06&&2*display.w<size.width/4);

// Nothing is built before the first ride. Then the shaders are prepared while
// the game goes on, and the view is there at once after a jump.
{
  let ready,compiled=0;draws=0;
  const later={...renderer,compileAsync:scene=>{compiled+=+!!scene.getObjectByName('Own arms');return new Promise(r=>ready=r)}},moto=new MotorcycleSeat(light,null);
  moto.wear('f09');
  rider.state.mode='bike';rider.speed=5;moto.render(later,world,rider,1/60,false,false);
  assert(!moto.view&&!compiled);
  rider.state.mode='moto';moto.raising=1;moto.render(later,world,rider,1/60,false,false);moto.render(later,world,rider,1/60,false,false);
  assert(moto.view&&compiled===1&&draws===0);
  ready();await 0;await 0;moto.render(later,world,rider,1/60,false,false);
  assert.equal(draws,1);assert.equal(moto.raising,1);
  assert.equal(moto.view.arms.id,'f09');moto.wear('m16');assert.equal(moto.view.arms.id,'m16');
  assert(moto.engine.rpm>1000);moto.horn();
  // Everything it made is given back.
  const kept=new Set(),{view}=moto;
  for(const o of [view.solid.geometry,view.solid.material,view.glass.geometry,view.glass.material,view.uniforms.swatch.value,view.dash.texture,view.arms.visitor.shader]){kept.add(o);o.addEventListener('dispose',()=>kept.delete(o))}
  moto.dispose();assert.equal(kept.size,0);moto.dispose()
}
console.log('Motorcycle seat:',JSON.stringify({triangles,kilobytes:Math.round(bytes/1024),contact,handsInPicture:seen}))
