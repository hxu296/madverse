// The motorcycle from outside and its rider: true sizes, cheap far away, and
// every contact where it belongs, measured on the meshes the game draws.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {position,parts} from './visitor-skin.mjs';
import {decodeVisitors} from '../src/visitor-library.js';
import {People,animateStudent} from '../src/people.js';
import {CHARACTERS} from '../src/characters.js';
import {Motorcycles} from '../src/motorcycle.js';
import {Helmet,seatRider} from '../src/motorcycle-rider.js';
import {MotorcyclePilot} from '../src/motorcycle-pilot.js';
import {boxes} from '../src/motorcycle-shadow.js';
import {WRIST} from '../src/drone-controller.js';
import {joints,machine,glazing,helmet,shield} from '../src/motorcycle-body.js';
import {handlebars} from '../src/motorcycle-front.js';
import {Shape,size,wheels,grips,gripRadius,pegs,pegRadius,eye} from '../src/motorcycle-shape.js';

const V=T.Vector3,near=(a,b,by,what)=>assert(Math.abs(a-b)<=by,`${what}: ${a}, not ${b}`);
const body=gunzipSync(readFileSync(new URL('../public/world/visitors.gz',import.meta.url)));
const visitors=decodeVisitors(body.buffer.slice(body.byteOffset,body.byteOffset+body.byteLength));
const light={solid:new T.ShaderMaterial(),u:{},sun:new V(.654,.602,.458),visitors};

// ---- Meshes
const triangles={};
for(const [name,make] of Object.entries({machine,glazing,helmet,shield}))for(const level of [0,1,2]){
  const g=make(level),{position:p,normal:n,tint,tile,joint}=g.attributes,ix=g.index;
  (triangles[name]??=[])[level]=ix.count/3;
  assert(tint.array instanceof Uint8Array&&tile.array instanceof Uint8Array&&joint.array instanceof Uint8Array);
  const a=new V(),b=new V(),c=new V(),m=new V();
  for(let i=0;i<p.count;i++){
    assert(Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)));
    near(m.fromBufferAttribute(n,i).length(),1,.002,name+' normal')
  }
  let back=0;
  for(let i=0;i<ix.count;i+=3){
    const [q,r,s]=[0,1,2].map(k=>ix.getX(i+k));
    a.fromBufferAttribute(p,q);b.fromBufferAttribute(p,r).sub(a);c.fromBufferAttribute(p,s).sub(a);b.cross(c);
    m.fromBufferAttribute(n,q).add(c.fromBufferAttribute(n,r)).add(c.fromBufferAttribute(n,s));
    if(b.lengthSq()>1e-14&&b.dot(m)<0)back++
  }
  assert.equal(back,0,name+' has faces that look inward at level '+level)
}
const rider=triangles.helmet[2]+triangles.shield[2];
assert(triangles.machine[2]<17500&&triangles.machine[1]<5400&&triangles.machine[0]<2500,JSON.stringify(triangles));
assert(rider<700);

// ---- Size, with the wheels on the road
const shop=new Motorcycles(light),bike=shop.create();
bike.detail(2);
// Lowest and outermost points after the same moves as in the vertex shader.
function extent(only,level=2){
  bike.detail(level);bike.root.updateMatrixWorld(true);
  const box=new T.Box3(),q=new V();
  for(const mesh of [bike.solid,bike.glass]){
    const {position:p,joint}=mesh.geometry.attributes;
    for(let i=0;i<p.count;i++){
      const j=joint.getX(i);
      if(only!==undefined&&j!==only)continue;
      box.expandByPoint(q.fromBufferAttribute(p,i).applyMatrix4(bike.moves[j]).applyMatrix4(mesh.matrixWorld))
    }
  }
  return box
}
const all=extent();
near(all.max.z-all.min.z,size.length,.04,'length');
near(all.max.y,size.height,.005,'height');
const bars=new Shape();handlebars(bars,2);
near(2*Math.max(...bars.pos.filter((_,i)=>i%3===0)),size.width,.012,'width over the bar ends');
near(wheels.front.z-wheels.rear.z,size.wheelbase,.001,'wheelbase');
for(const level of [0,1,2])for(const j of [joints.front,joints.rear])near(extent(j,level).min.y,0,level?.005:.012,'tire on the road');

// ---- Moving parts
const at=(p,j)=>new V(...p).applyMatrix4(bike.moves[j]);
for(const [name,j] of [['front',joints.front],['rear',joints.rear]]){
  const hub=wheels[name],foot=[0,0,hub.z];
  bike.pose(hub.r*2*Math.PI);
  assert(at(foot,j).distanceTo(new V(...foot))<1e-6,'one turn per circumference');
  bike.pose(.001);
  near(at(foot,j).z-hub.z,-.001,1e-5,name+' tire rolls without slipping')
}
bike.pose();

// ---- The rider, as every character a friend can be
const people=new People(new T.Scene(),{walls:[],street:{near:()=>[]},collide:()=>false,floor:()=>0},light);
const flat={floor:()=>0};
function ride({id,style},options){
  const agent={style,character:id,seed:style*101,scale:1,idle:true,ride:false,recumbent:false,paddling:true,seated:false,coffee:false,speed:1,lane:0};
  const actor=people.outfit(agent,2);actor.manner.paired=false;
  const path={line:[{x:0,z:0,s:0},{x:0,z:0,s:10000}],length:10000};
  animateStudent(actor,{x:0,z:0,y:0,d:3,dx:0,dz:1,travel:30,grade:0,fade:1,ride:false,agent,steer:0,path},flat,1);
  seatRider(actor,{...options,time:1});
  const grasp=actor.visitor.shader.uniforms.grasp.value;grasp.x=grasp.y=.962;
  actor.visitor.update(actor,0);
  return actor
}
const span=(p,a,b)=>{const d=b.clone().sub(a);return p.distanceTo(d.multiplyScalar(T.MathUtils.clamp(p.clone().sub(a).dot(d)/d.lengthSq(),0,1)).add(a))};
const low=machine(1),hull=[];
for(let i=0;i<low.index.count;i+=3){
  const ids=[0,1,2].map(k=>low.index.getX(i+k));
  if(!low.attributes.joint.getX(ids[0]))hull.push(ids.map(k=>new V().fromBufferAttribute(low.attributes.position,k)))
}
// Half the width of the bodywork at a height and place along the bike.
function breadth(y,z){
  const ray=new T.Ray(new V(2,y,z),new V(-1,0,0)),hit=new V();let x=0;
  for(const t of hull)if(ray.intersectTriangle(...t,false,hit))x=Math.max(x,hit.x);
  return x
}
const report={};
for(const character of CHARACTERS){
  const actor=ride(character),{matrices:m,source}=actor,name=source.id;
  for(const bone of ['larm','lfore','rarm','rfore','lthigh','lshin','rthigh','rshin'])
    near(new V().setFromMatrixColumn(m[bone],1).length(),1,.002,name+' stretches '+bone);
  for(const [hand,s] of [[13,-1],[14,1]]){
    const [a,b]=grips.map(([x,y,z])=>new V(s*x,y,z));
    const gaps=parts(actor,hand).map(i=>span(position(actor,i).clone(),a,b)-gripRadius).sort((p,q)=>p-q);
    const touch=gaps.filter(d=>Math.abs(d)<.006).length/gaps.length;
    assert(touch>.2,name+' lets go of a grip');
    assert(gaps[gaps.length>>1]<.011,name+' holds a grip loosely')
  }
  let sole=1;
  for(const [foot,s] of [[5,-1],[10,1]]){
    const [a,b]=pegs.map(([x,y,z])=>new V(s*x,y,z));
    const gap=Math.min(...parts(actor,foot).map(i=>span(position(actor,i).clone(),a,b)-pegRadius));
    near(gap,0,.012,name+' foot on its peg');sole=Math.min(sole,gap);
    const knee=new V().setFromMatrixPosition(m[(s<0?'l':'r')+'shin']);
    assert(Math.abs(knee.x)>breadth(knee.y,knee.z)+.03,name+' knee is inside the bodywork')
  }
  for(const i of parts(actor,4,5,9,10)){
    const p=position(actor,i);
    assert(Math.abs(p.x)>breadth(p.y,p.z)-.012,name+' leg cuts into the bodywork')
  }
  const {REye,LEye,Head}=source.joints,eyes=new V();
  for(const e of [REye,LEye])eyes.add(new V(e[0]-Head[0],e[1]-Head[1],e[2]-Head[2]).applyMatrix4(m.head)).multiplyScalar(e===LEye?.5:1);
  near(eyes.y,eye.y,.022,name+' eye height is the camera height');
  near(eyes.z,eye.z,.05,name+' eyes are where the camera is');
  report[source.id]={eyes:+eyes.y.toFixed(3),peg:+(sole*1000).toFixed(1)}
}
// At a stop the left foot reaches the road.
const waiting=ride(CHARACTERS[2],{resting:1});
near(Math.min(...parts(waiting,10).map(i=>position(waiting,i).y)),0,.012,'left foot on the road');

// ---- Helmet: every head fits inside, whatever the hair or hat
const hat=new Helmet(bike);
assert(hat.shell.parent===bike.root&&hat.shield.material.transparent&&!hat.shell.material.transparent);
{
  const {index,attributes}=hat.shell.geometry,middle=new V(0,.08,.015),ray=new T.Ray(middle),hit=new V();
  const shell=Array.from({length:index.count/3},(_,i)=>[0,1,2].map(k=>new V().fromBufferAttribute(attributes.position,index.getX(3*i+k))));
  for(const character of CHARACTERS){
    const actor=ride(character),{geometry,joints:bones}=actor.source,before=geometry.attributes.position.array.slice();
    hat.wear(actor);
    assert(bike.moves[joints.head].equals(actor.matrices.head));
    const back=actor.matrices.head.clone().invert();
    for(const i of parts(actor,2)){
      const p=position(actor,i).clone().applyMatrix4(back).sub(middle),r=p.length();
      ray.direction.copy(p).divideScalar(r);
      for(const t of shell)if(ray.intersectTriangle(...t,false,hit))assert(r<hit.distanceTo(middle)-.002,`${character.id} pokes out of the helmet by ${1000*(r-hit.distanceTo(middle))} mm`)
    }
    // Only hair and hats give way. The face and everything below stay the same.
    const worn=actor.mesh.geometry.attributes.position,eyes=new V(...bones.REye);let moved=0;
    for(let i=0;i<worn.count;i++){
      const same=[0,1,2].every(k=>worn.array[3*i+k]===before[3*i+k]);if(same)continue;
      moved++;assert(geometry.attributes.jointIds.getX(i)===2&&new V().fromArray(before,3*i).distanceTo(eyes)>.05,character.id+' face moved')
    }
    assert(moved<worn.count*.2);
    assert.deepEqual(geometry.attributes.position.array,before,'the shared figure was changed');
    // Far away the same points are used, and a second rider shares them.
    const again=ride(character);hat.wear(again);assert.equal(again.mesh.geometry,actor.mesh.geometry);
    again.mesh.geometry=actor.source.distant;hat.wear(again);hat.wear(again);
    assert(again.mesh.geometry.attributes.position===worn&&again.mesh.geometry.index===actor.source.distant.index)
  }
}

// ---- Visitors on their motorcycle, seen from their own drone
{
  const scene=new T.Scene(),drone={flying:false,x:13.2,y:2.6,z:-10.5},state={x:12,z:-7,foot:0,yaw:30,mode:'walk'},world={floor:()=>0};
  const game={scene,light,life:{people},world,state,drone,player:{eye:eye.y,distance:0},character:CHARACTERS[2].id};
  const pilot=new MotorcyclePilot(game),look=(n=1,q=1)=>{let top;while(n--)top=pilot.update({position:new V(drone.x,drone.y,drone.z)},1,.05,q);return top};
  look();state.mode='moto';look();state.mode='walk';drone.flying=true;look();
  assert.equal(scene.children.length,0,'nothing is built before it is seen');
  state.mode='moto';
  const top=look(90).clone(),{actor,bike:own,controller,shadow}=pilot,{matrices:m,mesh}=actor,everything=[mesh,own.root,controller.mesh,shadow.mesh];
  assert(everything.every(o=>o.visible)&&own.level===2);
  own.root.updateMatrixWorld(true);
  const place=p=>p.clone().applyMatrix4(own.root.matrixWorld);
  assert(place(new V(0,0,1)).distanceTo(new V(12.5,0,-7-Math.cos(Math.PI/6)))<1e-6,'faces where its rider was going');
  for(const side of [-1,1]){
    const wrist=new V(0,.279,0).applyMatrix4(m[(side<0?'l':'r')+'fore']).applyMatrix4(mesh.matrix),[out,up,back]=WRIST;
    near(wrist.distanceTo(new V(side*out,up,back).applyQuaternion(controller.mesh.quaternion).add(controller.mesh.position)),0,.004,'a hand on the controller')
  }
  near(Math.min(...parts(actor,10).map(i=>position(actor,i).y)),0,.012,'the left foot on the road');
  assert(new V(0,1,0).transformDirection(m.body).y>.99,'sits up straight');
  const skull=m.head.clone().premultiply(mesh.matrix),gaze=new V(0,0,1).transformDirection(skull),target=new V(drone.x,drone.y,drone.z).sub(new V().setFromMatrixPosition(skull)).normalize();
  assert(gaze.angleTo(target)<.06&&own.moves[joints.head].equals(m.head),'looks at the drone');
  const {position:shell}=pilot.helmet.shell.geometry.attributes,q=new V();let highest=0;
  for(let i=0;i<shell.count;i++)highest=Math.max(highest,q.fromBufferAttribute(shell,i).applyMatrix4(skull).y);
  assert(top.y>highest&&top.y<highest+.04&&Math.hypot(top.x-skull.elements[12],top.z-skull.elements[14])<.12,'a chat bubble starts above the helmet');
  // The boxes of the shadow match the silhouette, for both suns and all round.
  const solid=[];
  // A point on every 20 square centimetres of a surface.
  function spread({index,attributes:{position:{count}}},at){
    const q=Array.from({length:count},(_,i)=>at(i));let area=0;
    for(let i=0;i<index.count;i+=3){
      const [a,b,c]=[0,1,2].map(k=>q[index.getX(i+k)]),u=b.clone().sub(a),v=c.clone().sub(a);
      for(area+=new V().crossVectors(u,v).length()/2;area>.002;area-=.002){
        let s=solid.length*.754877%1,t=solid.length*.56984%1;if(s+t>1){s=1-s;t=1-t}
        solid.push(a.clone().addScaledVector(u,s).addScaledVector(v,t))
      }
    }
  }
  spread(mesh.geometry,i=>position(actor,i).clone());
  const {position:p,joint}=own.solid.geometry.attributes;
  spread(own.solid.geometry,i=>new V().fromBufferAttribute(p,i).applyMatrix4(own.moves[joint.getX(i)]));
  const mix=T.MathUtils.lerp,steps=Array.from({length:21},(_,i)=>i/20),hit=[],waste=[];
  for(const sun of [[.654,.602,.458],[-.864,.276,.421]])for(let turn=0;turn<360;turn+=45){
    light.sun.set(...sun).normalize();state.yaw=turn;look();own.root.updateMatrixWorld(true);
    const {ray,local}=shadow,where=sun+' '+turn,far=place(new V(.2,1.5,-.3)),fall=far.addScaledVector(light.sun,-far.y/light.sun.y);
    assert(place(new V(.2+1.5*ray.x,0,-.3+1.5*ray.y)).distanceTo(fall)<1e-6,'falls away from the sun '+where);
    const flat=solid.map(q=>[q.x+q.y*ray.x,q.z+q.y*ray.y]);
    const dark=([x,z],by)=>boxes.some(([a,b,c,d,e,f,w,l])=>steps.some(t=>Math.abs(x-mix(a+b*ray.x,d+e*ray.x,t))<w+by&&Math.abs(z-mix(c+b*ray.y,f+e*ray.y,t))<l+by))||
      Object.values(wheels).some(h=>steps.some(t=>Math.abs(x-2*h.y*t*ray.x)<h.w+by&&Math.abs(z-h.z-2*h.y*t*ray.y)<2*h.y*Math.sqrt(t-t*t)+by));
    // All but the mirrors, the bars and the tip of the tail.
    const share=flat.filter(q=>dark(q,.05)).length/flat.length;hit.push(share);
    let full=0,empty=0;
    for(let x=-6;x<6;x+=.1)for(let z=-6;z<6;z+=.1)if(dark([x,z],0)){full++;if(!flat.some(q=>Math.hypot(q[0]-x,q[1]-z)<.04+.025*ray.length()))empty++}
    waste.push(empty/full);
    const side=[],along=[];for(let k=0;k<local.count;k++){side.push(local.getX(k));along.push(local.getY(k))}
    assert(flat.every(([x,z])=>x>Math.min(...side)+.05&&x<Math.max(...side)-.05&&z>Math.min(...along)+.05&&z<Math.max(...along)-.05),'the shadow is cut off '+where);
    const k=17;q.fromBufferAttribute(shadow.position,k);
    assert(place(new V(local.getX(k),.021,local.getY(k))).distanceTo(q)<1e-5,'the shadow lies beside the motorcycle '+where)
  }
  const mean=list=>list.reduce((a,b)=>a+b)/list.length;
  assert(mean(hit)>.983&&Math.min(...hit)>.965,'the shadow misses parts '+mean(hit));
  assert(mean(waste)<.01&&Math.max(...waste)<.03,'the shadow is too wide '+mean(waste));
  // On a hill both tires stay on the road.
  world.floor=(x,z)=>.09*(x-12)-.05*(z+7);state.yaw=60;look();own.root.updateMatrixWorld(true);
  for(const {y,z} of Object.values(wheels)){const c=place(new V(0,y,z));near(c.y-world.floor(c.x,c.z),y,.006,'a tire on the hill')}
  // Out of sight on landing, on another ride, too close and far away. Nothing is built twice.
  const gone=()=>{assert.equal(look(),null);assert(everything.every(o=>!o.visible))},back=()=>{assert(look());assert(everything.every(o=>o.visible))};
  drone.flying=false;gone();drone.flying=true;back();state.mode='bike';gone();state.mode='moto';back();
  const {y}=drone;drone.y=400;gone();drone.y=y;back();drone.x=12;drone.z=-7;drone.y=eye.y+.1;gone();
  drone.y=40;back();assert(own.level===0&&actor.detail===0);drone.y=9;look(1,0);assert(own.level===1);assert.equal(pilot.bike,own);
  let dropped=0;actor.shader.addEventListener('dispose',()=>dropped++);
  game.character=CHARACTERS[7].id;look();
  assert(dropped===1&&!mesh.parent&&pilot.actor.source.id===CHARACTERS[7].id&&pilot.actor.mesh.visible&&pilot.bike===own,'another character sits down')
}
// Two bikes share geometry. Each has its own pose.
const other=shop.create();other.detail(2);bike.detail(2);
assert.equal(other.solid.geometry,bike.solid.geometry);assert.notEqual(other.solid.material,bike.solid.material);
let freed=0;for(const m of bike.finish)m.addEventListener('dispose',()=>freed++);
new T.Scene().add(bike.root);bike.dispose();assert.equal(freed,2);assert.equal(bike.root.parent,null);
for(const mesh of [bike.solid,hat.shell])mesh.geometry.addEventListener('dispose',()=>freed++);
shop.dispose();assert.equal(freed,4);
console.log('Motorcycle:',JSON.stringify({triangles,rider:report}));
