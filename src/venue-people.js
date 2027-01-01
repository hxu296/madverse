// People in motion inside a building. The building gives a plain list, such as
// {act:'jog',path:[[x,z],...],loop:true,level:3,count:8,seed:4}, and the same
// students as outdoors walk, run, lift or skate there. Guests at tables and
// staff stay with IndoorPeople. Where everyone is follows from the time and
// the seed. Only a visitor in the way delays someone, who then catches up.
import {Matrix4,Sphere,Vector3} from 'three';
import {IndoorPeople} from './indoor-people.js';
import {dressForGym} from './life-visitor-material.js';
import {IndoorShadows,indoorVisitor} from './indoor-visitors.js';
import {ground} from './indoor-level.js';
import {ACTS,FIT,perform} from './venue-motion.js';
import {strideLength} from './room-stride.js';
import {Props} from './venue-props.js';
import {clamp,mix,PI,RAD,TAU,random} from './geo.js';

export const CROWD=24;
// Pace in meters a second, the room one person takes on a path, how wide the
// turns are smoothed and how quickly they step aside.
const paths={
  walk:{speed:1.3,gap:2.5,smooth:.35,aside:1,calm:1.1},
  jog:{speed:2.8,gap:3.4,smooth:.8,aside:1.5,calm:1.25},
  skate:{speed:3.1,gap:4,smooth:.9,aside:1.6,calm:1.4},
  swim:{speed:1.05,gap:5,smooth:.25,aside:.3,calm:.6}
};
// Everyday clothes become gym clothes: the tops get one color, the jeans turn
// into dark pants or shorts (dressForGym), and scarves stay at home. A look is
// [character, dye of the top, legs].
const same=[1,0,0,0,1,0,0,0,1],tone=(r,g,b)=>[r,g,b].flatMap(c=>[.9*c,1.65*c,.45*c]);
const black=[.065,.07,.08],navy=[.06,.08,.15],gray=[.19,.2,.22],wine=[.24,.05,.07],white=[.6,.6,.58];
const pale=[.66,.47,.38],fair=[.6,.42,.33],tan=[.5,.34,.25];
const long=(pants,calf)=>({pants,calf}),short=(pants,calf,hem=.56)=>({pants,calf,hem});
const teal=[.1,.6,.3,.5,.3,.2,.55,.2,.25],slate=[.24,.3,.2,.27,.32,.2,.33,.35,.24];
const ink=[.13,.14,.1,.14,.15,.1,.17,.17,.13];
const gym=[['m16',same,short(black,pale)],['f04',tone(.17,.18,.21),short(black,pale,.6)],['m09',same,long(navy,white)],['f04',teal,long(black)],
  ['m20',same,short(gray,fair)],['m06',ink,short(wine,fair)],['f04',tone(.5,.11,.28),long(black)],['m11',tone(.3,.31,.34),long(navy,white)],
  ['m16',teal,long(black,white)],['f04',tone(.12,.33,.6),long(gray)],['m09',tone(.5,.12,.13),short(black,tan)],['f04',tone(.13,.14,.16),long(wine)],
  ['m20',slate,long(black)],['f04',tone(.1,.42,.36),short(navy,pale,.6)],['m16',ink,short(navy,pale)],['m06',same,long(black,white)]];
// Jeans are common on a rink. Some wear warm dark pants.
const ice=[['f05',same],['m17',same,long(black)],['f14',same,long(black)],['m04',same],['f09',same],['m20',same,long(navy,white)],['f07',same],['m07',same],['f05',teal,long(black)],['m06',same],['f04',same,long(black)],['m16',same]];
// A knitted hat passes for a swim cap between the splashes, and a top in the
// color of skin for a bare back.
const water=[['m06',tone(.62,.52,.44),short(black,fair)],['f14',tone(.03,.045,.09),long(black)]];
const sizes={f:[.95,.97,.985],m:[1,1.015,1.03]};

// A closed line with its length measured along it. People walk an open path
// out and back, keeping right. Points of a way over stairs have a height.
export function track(points,loop,{offset=0,smooth=.4}={}){
  const h=.2,high=points[0].length>2;
  const line=[];
  const add=(pts,shut)=>{
    for(let i=0;i<pts.length-(shut?0:1);i++){
      const [a,b]=pts[i],[c,d]=pts[(i+1)%pts.length],n=Math.max(1,Math.round(Math.hypot(c-a,d-b)/h));
      for(let k=0;k<n;k++)line.push([mix(a,c,k/n),mix(b,d,k/n),...high?[mix(pts[i][2],pts[(i+1)%pts.length][2],k/n)]:[]])
    }
    if(!shut)line.push(pts.at(-1))
  };
  add(points,loop);
  const soften=(pts,shut,r)=>{
    for(let n=Math.round(2*(r/h)**2);n>0;n--){
      const old=pts.map(p=>[...p]),m=pts.length;
      for(let i=shut?0:1;i<m-(shut?0:1);i++)for(const k of [0,1])
        pts[i][k]=.5*old[i][k]+.25*(old[(i+m-1)%m][k]+old[(i+1)%m][k])
    }
    return pts
  };
  const shift=(pts,shut,o)=>pts.map((p,i)=>{
    const m=pts.length,a=pts[shut?(i+m-1)%m:Math.max(0,i-1)],b=pts[shut?(i+1)%m:Math.min(m-1,i+1)];
    const u=b[0]-a[0],v=b[1]-a[1],l=Math.hypot(u,v)||1;
    return [p[0]-v/l*o,p[1]+u/l*o,...high?[p[2]]:[]]
  });
  soften(line,loop,smooth);
  let ring;
  if(loop)ring=shift(line,true,offset);
  else{
    const out=shift(line,false,offset),back=shift(line,false,-offset).reverse(),round=(from,to)=>{
      const [a,b]=from,[c,d]=to,x=(a+c)/2,z=(b+d)/2,n=Math.max(4,Math.ceil(PI*offset/h)),s=Math.atan2(b-z,a-x);
      return Array.from({length:n-1},(_,i)=>{const q=s-PI*(i+1)/n;return [x+offset*Math.cos(q),z+offset*Math.sin(q),...high?[from[2]]:[]]})
    };
    ring=[...out,...round(out.at(-1),back[0]),...back,...round(back.at(-1),out[0])]
  }
  soften(ring,true,.42);
  const s=[0];
  for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];s.push(s[i]+Math.hypot(b[0]-a[0],b[1]-a[1]))}
  const n=ring.length,length=s[n];
  const dir=ring.map((_,i)=>{const a=ring[(i+n-1)%n],b=ring[(i+1)%n],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[0]-a[0])/l,(b[1]-a[1])/l]});
  return {length,at(d){
    d=((d%length)+length)%length;
    let i=0,j=n;
    while(j-i>1){const k=(i+j)>>1;if(d<s[k])j=k;else i=k}
    const t=(d-s[i])/(s[i+1]-s[i]||1),a=ring[i],b=ring[(i+1)%n],p=dir[i],q=dir[(i+1)%n];
    const u=mix(p[0],q[0],t),v=mix(p[1],q[1],t),l=Math.hypot(u,v)||1;
    return {x:mix(a[0],b[0],t),z:mix(a[1],b[1],t),dx:u/l,dz:v/l,...high&&{y:mix(a[2],b[2],t)}}
  }}
}

/** A list in the axes of a VenuePlan (u, v, yaw from -v) to campus ones. */
export const onPlan=(plan,list)=>list.map(o=>({...o,
  ...o.path&&{path:o.path.map(p=>{const {x,z}=plan.point(...p);return p.length>2?[x,z,plan.floor+p[2]]:[x,z]})},
  ...o.at&&{at:(({x,z})=>[x,z])(plan.point(...o.at)),yaw:(o.yaw||0)+plan.angle/RAD}}));
/** Circles a visitor cannot walk through: [x, z, radius, floor height]. */
export const standing=(room,list)=>cast(room,list).filter(e=>!e.track).map(e=>[e.x,e.z,e.o.act==='talk'||e.o.act==='shoot'?.28:.45,e.y]);

const level=(room,o,x,z)=>o.y??(o.level==null?ground(room,{x,z}):room.levels?.[o.level]?.y??room.floor);
function cast(room,list){
  // Neighbors in the list never look alike.
  const all=[],from=Math.abs(list[0]?.seed??3);
  list.forEach((o,k)=>{
    const {act,count=1,seed=k*17+3}=o;
    if(!ACTS.includes(act))throw Error('Unknown act '+act);
    const rule=paths[act],rnd=random(seed*7919+11);
    const person=(place,{agent:more,...extra}={})=>{
      const id=all.length,wear=act==='skate'?ice:act==='swim'?water:gym,pick=(id*7+from)%wear.length;
      const [character,dye=same,legs]=o.wear?(typeof o.wear==='string'?[o.wear]:o.wear):wear[pick];
      // Machines are built for one size. Others differ in height.
      const scale=rule||act==='talk'?sizes[character[0]][Math.floor(rnd()*3)]:1;
      const style=Math.floor(rnd()*24),phase=rnd();
      const agent={character,dye,legs,style,seed:seed*101+id*13,scale,idle:true,ride:false,seated:false,coffee:false,
        speed:1,start:phase*9,...more};
      all.push({o:{...o,seed:phase*9+id*.61},rule,agent,id,dx:0,dz:1,grade:0,travel:0,path:still,slide:0,lag:0,shift:0,rate:1,
        body:new Sphere(new Vector3(),1.3),...place,...extra})
    };
    if(rule){
      const lanes=o.lanes??1,wide=o.width??.9,pts=o.path;
      const made=Array.from({length:lanes},(_,j)=>track(pts,o.loop,{smooth:rule.smooth,
        offset:o.loop?(j-(lanes-1)/2)*wide:wide*(.5+j)}));
      const share=made.map((t,j)=>Math.min(Math.ceil((count-j)/lanes),Math.max(1,Math.floor(t.length/rule.gap))));
      made.forEach((t,j)=>{
        const space=t.length/share[j],v=(o.speed??rule.speed)*(lanes>1?.93+.14*j/(lanes-1):1);
        // Everyone in a lane keeps the same pace and drifts a little, so the
        // lane never needs overtaking.
        for(let i=0;i<share[j];i++){
          const begin=(i+.3*(rnd()-.5))*space+j*space*.37,sway=Math.min(.6,.1*space)*(share[j]>1),rate=.1+.08*rnd(),off=rnd()*TAU;
          person({x:0,z:0,y:level(room,o,pts[0][0],pts[0][1])},{track:t,lane:j,speed:v,
            reach:(time,pace)=>begin+pace*time+sway*Math.sin(rate*time+off),
            drift:(time,pace)=>pace+sway*rate*Math.cos(rate*time+off)})
        }
      })
    }else if(act==='talk'){
      const [x,z]=o.at,r=count<2?0:.43+.06*count,y=level(room,o,x,z),spin=(o.yaw||0)*RAD;
      for(let i=0;i<count;i++){
        const a=spin+TAU*i/count,dx=count<2?Math.sin(a):-Math.cos(a),dz=count<2?-Math.cos(a):-Math.sin(a);
        person({x:x+r*Math.cos(a),z:z+r*Math.sin(a),y,dx,dz},{agent:{speaker:i?-1:1,tableX:seed%19}})
      }
    }else{
      const [x,z]=o.at,a=(o.yaw||0)*RAD,y=level(room,o,x,z)+(act==='treadmill'?FIT.treadmill.deck:0);
      person({x,z,y,dx:Math.sin(a),dz:-Math.cos(a)})
    }
  });
  return all
}
const still={};
const spot=new Vector3(),spot2=new Vector3(),rotate=new Matrix4();

export class VenuePeople extends IndoorPeople{
  constructor(room,people,settings){
    super(room,people);
    this.settings=settings;
    this.movers=cast(room,room.movers||[]);
    this.ground={floor:(x,z)=>this.here.track&&this.here.o.act!=='swim'?ground(this.room,{x,z,foot:this.here.y}):this.here.y};
    this.props=new Props(room.scene,CROWD);
    this.feet=new IndoorShadows(room.scene,CROWD+6)
  }
  // Where someone is by the clock, less what a visitor in the way cost them.
  walk(e,time,dt,who,calm){
    const {rule,o}=e,v=calm?Math.min(rule.calm,e.speed):e.speed,act=o.act;
    const full=e.drift(time,v);
    if(e.calm!==calm){e.calm=calm;e.lag=e.slide=0;e.stood=false}
    const a=e.agent.scale;
    let f=1,aim=0;
    const p=e.track.at(e.reach(time,v)-e.lag);
    if(dt>0){
      const look=1.6+1.3*v,from=b=>{const X=b.x-p.x,Z=b.z-p.z;return [X*p.dx+Z*p.dz,Z*p.dx-X*p.dz,b.dx*p.dx+b.dz*p.dz,b.dz*p.dx-b.dx*p.dz]};
      const others=this.movers.filter(b=>b!==e&&b.track&&!b.hidden&&Math.abs(b.y-e.y)<1.2&&(b.o.act==='swim')===(act==='swim')&&Math.hypot(b.x-p.x,b.z-p.z)<look+4).map(b=>[b,...from(b)]);
      const wait=(far,room)=>{f=Math.min(f,clamp((far-room)/(.35+.45*v)))};
      const [far,off]=from(who);
      if(act!=='swim'&&Math.abs(who.y-1.6-e.y)<1.2&&far>-.75&&far<look+3&&Math.abs(off)<2.2){
        // Pass on the outside if there is room, else through the other lane
        // once nobody comes the other way. Keep the side until past them.
        e.side||=off<-.05?1:off>.05?-1:1;
        const going=Math.abs(e.slide)>.15;
        if(far<look&&Math.abs(off)<.86)for(const s of going?[e.side]:[e.side,-e.side]){
          const to=off+s*.86;
          if(this.room.blocked?.(p.x-p.dz*to,p.z+p.dx*to,.24,e.y))continue;
          if(!going&&others.some(([,a,o,way])=>Math.abs(o-to)<.62&&a>-1.2&&a<(way<-.3?look+2.2:1.6)))continue;
          e.side=s;aim=to*clamp((look-far)/(look*.35));break
        }
        if(far>0&&Math.abs(off-e.slide)<.62)wait(far,.72);
        // Leave the lane to someone who is on the way round.
        if(far>0&&others.some(([b,a,o,way])=>way<-.3&&a>0&&Math.abs(b.slide)>.1&&Math.abs(o-e.slide)<.62))wait(far,2.4)
      }
      for(const [b,a,o,way,across] of others){
        if(a<=0||a>look)continue;
        // Everyone in a lane keeps the same distance until somebody waits.
        if(Math.abs(o-e.slide)<.5){
          if(way>.3?b.track!==e.track||b.lag||e.lag:way>-.3&&a<1.5)wait(a,.72)
        }else if(b.id<e.id&&Math.abs(across)>.5){
          // Where two cross, the earlier one in the list goes first.
          const u=b.pace??b.speed,when=(e.slide-o)/(u*across||1e-9),at=a+u*way*when;
          if(when>0&&when<3&&at>.6&&at<look&&Math.abs(at/v-when)<1/v+.8/Math.max(.4,u))wait(at,.85)
        }
      }
      if(!aim&&Math.abs(e.slide)<.02)e.side=0;
      const step=rule.aside*dt,d=aim-e.slide;
      const by=clamp(d*(1-Math.exp(-dt*6)),-step,step);
      e.slide+=by;
      e.bear=mix(e.bear||0,clamp(Math.atan2(by/dt,v),-.5,.5),1-Math.exp(-dt*9));
      e.rate+=clamp(f-e.rate,-dt*4,dt*2.2);
      const cost=full*(1-e.rate)*dt,make=e.rate>.99?Math.min(e.lag,.13*v*dt):0;
      e.lag+=cost-make;
      e.pace=(full*dt-cost+make)/dt;
      // The steps get shorter with the pace.
      e.step=v*Math.min(1,e.pace/v/.9);
      if(e.step<v){const jog=act==='jog'&&!calm?.78:0;e.shift+=e.pace*dt/a*(1/strideLength(Math.max(.5,e.step/a),jog)-1/strideLength(v/a,jog))}
    }else e.step??=v;
    e.run=e.reach(time,v)-e.lag;e.v=v;
    const q=e.track.at(e.run),bear=e.bear||0,c=Math.cos(bear),s=Math.sin(bear);
    e.x=q.x-q.dz*e.slide;e.z=q.z+q.dx*e.slide;
    e.dx=q.dx*c-q.dz*s;e.dz=q.dz*c+q.dx*s;
    if(act!=='swim'&&e.o.y==null)e.y=ground(this.room,{x:e.x,z:e.z,foot:q.y??e.y})
  }
  // A point further along the line, as the walker sees it.
  ahead(e,on){
    const q=e.track.at(e.run+on),x=q.x-q.dz*e.slide-e.x,z=q.z+q.dx*e.slide-e.z,k=e.agent.scale,b=e.bear||0;
    const c=Math.cos(b),s=Math.sin(b),dx=q.dx*c-q.dz*s,dz=q.dz*c+q.dx*s;
    return {x:(x*e.dz-z*e.dx)/k,z:(x*e.dx+z*e.dz)/k,turn:Math.atan2(dx*e.dz-dz*e.dx,dx*e.dx+dz*e.dz)}
  }
  tick(time,dt,camera,quality,customer=camera.position){
    super.tick(time,dt,camera,quality,customer);
    const {room,people,feet}=this,eye=camera.position,calm=!!this.settings?.reduce,near=[];
    const range=quality===0?30:48,foot=eye.y-1.6;
    for(const e of this.movers){
      // Reduce motion leaves half of those who move about.
      e.hidden=calm&&e.track&&e.id%2===1;
      if(e.track&&!e.hidden)this.walk(e,time,Math.min(Math.abs(dt),.1)*(dt>0),customer,calm);
      e.d=Math.hypot(e.x-eye.x,e.y+.9-eye.y,e.z-eye.z);
      const seen=!e.hidden&&e.d<range&&(room.visibleAt?room.visibleAt(e.x,e.z,e.y)!==false:!room.levels||Math.abs(e.y-foot)<2.2);
      if(seen)near.push(e);else{e.fade=null;if(e.actor)e.actor.mesh.visible=false}
    }
    // Those already in view keep their place against someone just as near.
    const rank=e=>e.d-(e.fade>.5?.7:0);
    near.sort((a,b)=>rank(a)-rank(b)||a.id-b.id);
    const spare=Math.max(0,CROWD-this.cast.filter(e=>e.actor?.mesh.visible).length);
    feet.count=0;this.props.clear();
    near.forEach((e,i)=>{
      let a=e.actor;
      const beside=Math.hypot(e.x-eye.x,e.z-eye.z)+Math.max(0,Math.abs(e.y-foot)-1)*4;
      const fade=(e.fade=e.fade==null||!dt?+(i<spare):clamp(e.fade+(i<spare?2.5:-2.5)*Math.abs(dt)))*clamp((range-e.d)*.7)*clamp((beside-.5)*3);
      e.body.center.set(e.x,e.y+.9,e.z);
      e.body.radius=e.o.act==='shoot'?6:e.o.act==='climb'?9:1.5;
      if(fade<=0||feet.count>feet.mesh.instanceMatrix.count-3||!this.view.intersectsSphere(e.body)){if(a)a.mesh.visible=false;return}
      const detail=e.d<(quality===0?6.2:10)+(a?.detail?.95:0)?1:0;
      if(!a){
        a=e.actor=people.outfit(e.agent,detail);
        indoorVisitor(a);
        if(a.legs)dressForGym(a.visitor?.shader,a.source,a.legs);
        a.manner.paired=e.o.act==='talk'&&(e.o.count||1)>1;
        a.mesh.name='Person at the gym';
        room.scene.add(a.mesh);this.props.outfit(a,e.o);
        a.mesh.matrixAutoUpdate=false
      }else if(a.detail!==detail)people.dress(a,detail);
      a.mesh.visible=true;
      a.mesh.position.set(e.x,e.y,e.z);a.mesh.rotation.y=Math.atan2(e.dx,e.dz);
      a.mesh.updateMatrix();
      a.u.alpha.value=fade;
      // Far away a few poses a second are enough for those who stay put.
      if(e.last==null||e.track||e.d<14||Math.abs(time-e.last)>.045){
        this.here=e;
        const o=e.o;
        perform(a,e,this.ground,time,{...o,calm,...e.track&&{run:e.run/a.scale,speed:e.step/a.scale,pace:e.v/a.scale,shift:e.shift,at:on=>this.ahead(e,on*a.scale)}});
        this.props.place(a,e);
        a.visitor?.update(a);
        e.last=time
      }
      if(a.gear&&fade>.5)this.props.show(a);
      if(e.o.act!=='swim')this.ink(e,a)
    });
    feet.flush();this.props.flush()
  }
  // Soft contact under the body and both feet, lighter as a foot lifts.
  ink(e,a){
    const {feet}=this,rise=e.o.act==='skate'?.07:0,way=Math.atan2(e.dx,e.dz),long=e.o.act==='bench'||e.o.act==='stretch';
    for(const [bone,w,l] of [['body',long?1:1.1,long?1.5:.95],['lshoe',.31,.47],['rshoe',.31,.47]]){
      spot.setFromMatrixPosition(a.matrices[bone]);
      if(bone!=='body')spot.z+=.06;
      else if(long)spot.z+=e.o.act==='bench'?-.3:.35;
      const k=bone==='body'?1:clamp(1.25-3.2*(spot.y-.083-rise));
      if(k<=.05)continue;
      spot.applyMatrix4(a.mesh.matrix);
      const y=(e.track?this.room.floorAt?.(spot.x,spot.z,e.y)??e.y:e.y)+.012;
      feet.matrix.makeRotationX(-PI/2).premultiply(rotate.makeRotationY(way)).scale(spot2.set(w*k,l*k,1));
      feet.matrix.setPosition(spot.x,y,spot.z);
      feet.mesh.setMatrixAt(feet.count++,feet.matrix)
    }
  }
  dispose(){
    for(const {actor} of this.movers){
      if(!actor)continue;
      actor.mesh.removeFromParent();actor.visitor?.shader.dispose();actor.shader.dispose()
    }
    this.movers.length=0;this.props.dispose();this.feet.dispose();
    super.dispose()
  }
}

