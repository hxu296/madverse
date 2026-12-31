import {RAD,clamp,dist,mix,wrap} from './geo.js';
import {bridgeBlocked,bridgeFloor} from './park-bridge.js';
import {eye} from './motorcycle-shape.js';
import {bodyRadius,mph,streets} from './streets.js';
import {travelSpeed} from './travel-speeds.js';

// How the motorcycle rides: throttle, brakes, lean, the view from the seat and what is in its way.
// Player hands over to it as it does to sailing.js, and still owns the position, keys and speed.
export const seat=eye.y;
// It turns by leaning, in degrees. Below walking pace the rider paddles it round, also backward and
// from a stop.
export const leanNormal=30,leanMost=40;
export function turnRate(speed,lean=leanNormal){
  const v=Math.abs(speed);
  return (v<1.4?.5:Math.min(v/2.8,9.81*Math.tan(lean*RAD)/v))/RAD
}
const notices={
  street:'The motorcycle stays on public streets',
  boundary:'You’ve reached the edge of the campus tour',
  car:'',person:'' // plain to see
};
const obstacle='The way is blocked · Steer around or turn back';
const nobody={cars:[],people:[]};
const nose=1.05,tail=.95;       // from the rider to the ends of the motorcycle
const walkBack=.6,cornering=6.7;
const soft=5,hard=8.4,engine=2.2;
// From the sides of a car to the motorcycle, .8 m wide and round at both ends. Five circles cover it.
function room(car,x,z,u,w){
  if(Math.abs(car.x-x)>12||Math.abs(car.z-z)>12)return 9;
  let least=9;
  for(let e=.4-tail;e<nose-.39;e+=.3){
    const a=x+u*e-car.x,b=z+w*e-car.z;
    const f=Math.abs(a*car.dx+b*car.dz)-car.half,o=Math.abs(b*car.dx-a*car.dz)-car.width;
    least=Math.min(least,(f>0&&o>0?Math.hypot(f,o):Math.max(f,o))-.4)
  }
  return least
}
const reach=(ahead,side)=>Math.hypot(ahead-clamp(ahead,-tail,nose),side);
// How far a motorcycle at this spot keeps from a car or a person. Below 0 it is too close.
const spare=(it,x,z,u,w)=>it.half?room(it,x,z,u,w)-.05:reach((it.x-x)*u+(it.z-z)*w,(it.z-z)*u-(it.x-x)*w)-.62;
// Friends see a bicycle, at the motorcycle's true place, heading and speed.
export const forFriends=input=>input.state.mode==='moto'?{...input,state:{...input.state,mode:'bike'}}:input;

// The Hot Dog Mobile, 5.7 m long, where it stands or drives. A friend at its wheel tells its speed.
export const truck=({x,z,y,yaw})=>{
  const dx=Math.sin(yaw*RAD),dz=-Math.cos(yaw*RAD);
  return {x:x-dx*.24,z:z-dz*.24,y,dx,dz,half:2.86,width:1,speed:0}
};

export class Ride{
  // around() lists the cars, people and friends nearby. The game sets it once its traffic exists.
  // news is true until ride-panel.js has named the street, or said that none is near. beer stays true
  // for the rest of the visit.
  constructor(player){this.player=player;this.around=()=>nobody;this.beer=this.news=false;this.spot=null;this.limit=0;this.reset()}
  get net(){return streets(this.player.world)}
  reset(){
    this.look=this.rest=0;this.street=null;this.nearby=nobody;
    this.aim=this.rate=this.held=this.side=this.press=0;this.reverse=this.back=this.scraped=false;
    this.lean=this.throttle=this.brake=0
  }
  // Friends count like everyone else. One who rides is as solid as a narrow car.
  scan(){
    const {cars,people,friends=[]}=this.around(),all={cars:[...cars],people:[...people]};
    for(const {x,z,y,yaw,forward,side,mode} of friends){
      const dx=Math.sin(yaw*RAD),dz=-Math.cos(yaw*RAD);
      if(mode==='walk')all.people.push({x,z,y,vx:dx*forward-dz*side,vz:dz*forward+dx*side});
      else all.cars.push({x,z,y,dx,dz,half:1,width:.35,speed:forward})
    }
    return all
  }
  // Who is about on this level. Nobody on a bridge above or a street below is in the way.
  lookout(){
    const {x,z,foot}=this.player.state,{cars,people}=this.scan();
    const level=({x:a,z:b,y=foot})=>Math.abs(y-foot)<2.5+.05*Math.hypot(a-x,b-z);
    return {cars:cars.filter(level),people:people.filter(level)}
  }
  // Every way onto the motorcycle ends here, in the nearest clear lane. Out of reach, nothing changes.
  mount({x,z,yaw}){
    const p=this.player,s=p.state,spot=this.spot=this.berth(x,z,s.mode==='sail'?p.sail.viewYaw:yaw??s.yaw);
    this.news=true;
    if(!spot)return false;
    p.stop();p.touchDown();
    p.chair=null;this.limit=spot.street.mph;
    Object.assign(s,{mode:'moto',x:spot.x,z:spot.z,yaw:spot.yaw,pitch:-4,speed:0,foot:spot.foot});
    p.eye=spot.foot+seat;p.lastNotice=0;
    return true
  }
  // Back on foot, keep looking the same way.
  leave(){this.player.state.yaw=this.viewYaw;this.news=false;this.reset()}
  tick(dt){
    const p=this.player,s=p.state,w=p.world,{keys}=p;
    const held=(...names)=>names.some(k=>keys.has(k))?1:0;
    const front=held('KeyW','ArrowUp')-held('KeyS','ArrowDown')+p.pad[1];
    const turn=held('ArrowRight','KeyE')-held('ArrowLeft','KeyQ')+(held('KeyD')-held('KeyA')+p.pad[0]);
    this.begin(keys.has('Space')?0:front,turn,held('ShiftLeft','ShiftRight')||p.stickBoost,dt);
    p.base=s.foot;
    let moved=0,blocked=null,ahead=null;
    const fast=Math.max(Math.abs(p.forward),Math.abs(this.aim));
    const steps=Math.max(1,Math.ceil(dt/.018),Math.ceil(fast*dt/.15)),delta=dt/steps;
    // The one place that moves the motorcycle. It keeps the rider and both wheels on a public street.
    const test=(x,z,yaw=s.yaw)=>{
      const reason=w.collide(x,z,bodyRadius)||bridgeBlocked(x,z,bodyRadius,p.base)&&'bridge'||this.refuse(x,z,yaw);
      if(reason){blocked=reason;return false}
      s.x=x;s.z=z;s.yaw=yaw;return true
    };
    for(let n=0;n<steps;n++){
      p.forward=this.speed(p.forward,delta);
      p.turn=mix(p.turn,clamp(turn,-1,1),1-Math.exp(-7*delta));
      const angle=this.turning(p.turn,p.forward,delta);
      if(Math.abs(p.turn)>.0001)this.swing(test,s.yaw+angle);
      s.pitch=clamp(s.pitch+delta*70*(held('PageUp')-held('PageDown')),-76,78);
      const {x,z}=s,u=Math.sin(s.yaw*RAD)*p.forward*delta,v=-Math.cos(s.yaw*RAD)*p.forward*delta;
      if(Math.abs(u)+Math.abs(v)>.00006&&!test(x+u,z+v)){
        ahead=blocked;
        let slid=blocked==='street'&&this.slide(test,x+u,z+v,delta);
        // Slip along whatever else is in the way.
        if(!slid&&blocked!=='street')slid=[.54,-.54,.98,-.98].some(a=>{
          const c=Math.cos(a),t=Math.sin(a);
          return test(x+(u*c-v*t)*c,z+(u*t+v*c)*c)
        });
        if(!slid)p.forward*=.68
      }
      moved+=dist(x,z,s.x,s.z);
      s.foot=p.base=bridgeFloor(s.x,s.z,w.floor(s.x,s.z),s.foot);
      p.eye=mix(p.eye,s.foot+seat,1-Math.exp(-12*delta))
    }
    // Explain it also to a rider who keeps steering into a closed street.
    const notice=ahead&&(notices[ahead]??obstacle);
    if(notice&&(moved<.08*dt||this.press===1)&&performance.now()>p.lastNotice){
      p.notice(notice);p.lastNotice=performance.now()+5700
    }
    p.distance+=moved;
    p.speed=s.speed=dt?Math.min(moved/dt,Math.abs(p.forward)):0; // without a push off the kerb
    p.bob=mix(p.bob,clamp(p.speed*.49),1-Math.exp(-7*dt));
    p.tilt=mix(p.tilt,-this.lean*RAD*.42,1-Math.exp(-8*dt));
    this.settleView(dt);
    return moved
  }
  // From the seat. The motorcycle leans about its own length, whichever way the rider looks.
  view(cam,still,zoom){
    const p=this.player,s=p.state,look=this.look*RAD,lean=still?0:p.tilt;
    const bob=still?0:.003*Math.cos(p.distance*Math.PI/.89*.76)*p.bob;
    cam.position.set(s.x,p.eye+bob,s.z);
    cam.rotation.set(s.pitch*RAD+lean*Math.sin(look),-s.yaw*RAD-look,lean*Math.cos(look),'YXZ');
    const fov=(cam.aspect<.9?77:cam.aspect>2.1?59:64)+5+(still?0:clamp(p.speed-4,0,22)*.45);
    cam.fov=2*Math.atan(Math.tan(fov*RAD/2)/zoom)/RAD;
    cam.near=.065+clamp(zoom-1,0,7)*.024;
    cam.updateProjectionMatrix();cam.updateMatrixWorld(true)
  }
  // Once per frame, from the keys or the touch stick.
  begin(front,turn,boost,dt){
    const p=this.player,s=p.state,v=p.forward,stop=p.keys.has('Space'),back=front<-.2;
    this.street=this.net.find(s.x,s.z,s.yaw,s.foot,this.street)??this.street;
    this.limit=this.street?.mph??25;
    this.nearby=this.lookout();
    // How long the rider has been steering into the edge of the street, up to a second.
    this.press=clamp(this.press+(this.scraped?dt:-dt));this.scraped=false;
    // S brakes. Once the motorcycle stands, a second press walks it back.
    if(!back)this.reverse=false;
    else if(!this.back)this.reverse=Math.abs(v)<.1;
    this.back=back;
    this.held=Math.abs(turn)>.6&&Math.sign(turn)===this.side?this.held+dt:0;
    this.side=Math.sign(turn);
    let aim=0,rate=engine;
    if(stop)rate=hard;
    else if(this.reverse){aim=-walkBack;rate=2}
    else if(back)rate=boost?hard:soft; // a stick pulled past its rim, or Shift
    else if(front>.05){
      // A thumb rarely pushes the stick straight to its rim.
      const pull=Math.min(1,front/.62);
      if(boost)aim=travelSpeed('moto',true);
      else aim=this.street?this.net.cruise(this.street,s.x,s.z,s.yaw):25*mph;
      // Ease off through a held turn. At 25 mph no motorcycle gets round a street corner.
      const corner=!boost&&this.held>.35;
      if(corner)aim=Math.min(aim,cornering);
      aim*=pull;
      rate=aim>v?boost?6.5:4.5:corner?4.5:3
    }
    this.aim=aim;this.rate=rate;
    this.most=leanNormal+(leanMost-leanNormal)*clamp((this.held-.6)*2);
    this.brake=mix(this.brake,stop?1:back&&!this.reverse&&v>.1?boost?1:.6:0,1-Math.exp(-dt*12));
    this.throttle=mix(this.throttle,aim>v+.15?1:aim>0?clamp(v/travelSpeed('moto',true)):0,1-Math.exp(-dt*8))
  }
  speed(v,delta){
    let next=v+clamp(this.aim-v,-this.rate*delta,this.rate*delta);
    // The rider brakes for whatever is ahead, as hard as the tires allow.
    if(next>0){
      const safe=this.clear(v);
      if(next>safe)next=Math.max(safe,v-hard*delta)
    }
    return next
  }
  turning(turn,v,delta){
    const rate=turn*turnRate(v,this.most);
    this.lean=mix(this.lean,Math.atan(v*rate*RAD/9.81)/RAD,1-Math.exp(-delta*14));
    return rate*delta
  }
  // The speed from which the motorcycle can still stop for whatever is ahead. It looks at every meter
  // of road, and goes past someone faster the more room there is. Whoever touches it already is not
  // in its way, like a friend who arrives on the same spot.
  clear(v){
    const {state:{x,z,yaw},distance}=this.player,u=Math.sin(yaw*RAD),w=-Math.cos(yaw*RAD);
    let safe=Infinity;
    const pass=(it,ease,stop,then=()=>it)=>{
      let last=spare(it,x,z,u,w);
      for(let d=1-distance%1,back=0;last>=0&&d<4+v*.4+v*v/12;back=d,d++){
        const gap=spare(then(d),x+u*d,z+w*d,u,w),far=gap<0?d+gap/(last-gap)*(d-back):d;
        safe=Math.min(safe,Math.max(stop(far),gap>0?1.5+ease*gap:0));last=gap
      }
    };
    for(const c of this.nearby.cars)pass(c,24,d=>Math.sqrt(12*Math.max(0,d-1.2-v*.3)));
    // Where a person who crosses will be half a second before and after it gets there.
    for(const p of this.nearby.people)for(const t of [-.5,.5])pass(p,16,d=>Math.sqrt(10*Math.max(0,d-1)),d=>{
      const k=Math.max(0,d/Math.max(v,1.5)+t);
      return {x:p.x+p.vx*k,z:p.z+p.vz*k}
    });
    return safe
  }
  // For people and drivers: place, heading, speed, and the distance of a point from the motorcycle.
  get body(){
    const {state:s,speed,eye:y}=this.player,u=Math.sin(s.yaw*RAD),v=-Math.cos(s.yaw*RAD);
    return {x:s.x,y,z:s.z,u,v,speed,gap:(a,b)=>reach(a*u+b*v,b*u-a*v)}
  }
  // Why the motorcycle can't be at this spot, or null. If it ever stands off the street, any step
  // that leads back is fine. If someone is too close already, any step that is no closer to them is.
  refuse(x,z,yaw){
    const s=this.player.state,off=this.net.outside(x,z,yaw,s.foot);
    if(off>0&&!(off<this.net.outside(s.x,s.z,s.yaw,s.foot)))return 'street';
    const u=Math.sin(yaw*RAD),w=-Math.cos(yaw*RAD),U=Math.sin(s.yaw*RAD),W=-Math.cos(s.yaw*RAD);
    for(const it of [...this.nearby.cars,...this.nearby.people]){
      const gap=spare(it,x,z,u,w);
      if(gap<0&&gap<spare(it,s.x,s.z,U,W)-1e-6)return it.half?'car':'person'
    }
    return null
  }
  // Turn, and push away from the kerb if a wheel meets it. Between a kerb and a wall, shuffle.
  swing(test,yaw){
    const s=this.player.state,{x,z}=s;
    yaw=(yaw%360+360)%360;
    if(test(x,z,yaw))return true;
    for(let n=0;n<(this.player.speed<1?17:1);n++){
      const d=n?n<9?.07:.2:0,a=n*Math.PI/4;
      const p=this.net.settle(x+d*Math.sin(a),z-d*Math.cos(a),yaw,s.foot,.35);
      if(p&&test(p.x,p.z,yaw))return true
    }
    return false
  }
  // Follow the kerb. The front wheel turns along it and the scrape costs speed.
  slide(test,u,v,delta){
    const p=this.player,s=p.state,{x,z}=s,step=Math.hypot(u-x,v-z),sign=Math.sign(p.forward)||1;
    const to=this.net.settle(u,v,s.yaw,s.foot,step+.001);
    if(!to)return false;
    const dx=to.x-x,dz=to.z-z,go=Math.hypot(dx,dz);
    const along=(dx*Math.sin(s.yaw*RAD)-dz*Math.cos(s.yaw*RAD))*sign;
    if(along<step*.05||!test(to.x,to.z))return false;
    const angle=wrap(Math.atan2(dx*sign,-dz*sign)-s.yaw*RAD);
    if(Math.abs(p.turn)>.5&&p.turn*angle<0)this.scraped=true;
    if(p.forward>0&&go>.0001)this.swing(test,s.yaw+angle/RAD*(1-Math.exp(-delta*7)));
    p.forward*=1-clamp(Math.abs(Math.sin(angle))*delta*7,0,.5);
    return true
  }
  // Looking around never steers. The eyes return to the road after a moment of riding.
  lookAround(dx,dy){
    const s=this.player.state;
    this.look=clamp(this.look+dx,-150,150);s.pitch=clamp(s.pitch+dy,-60,60);this.rest=0
  }
  settleView(dt){
    const {state:s,keys,speed}=this.player;
    this.rest=keys.has('PageUp')||keys.has('PageDown')?0:this.rest+dt;
    if(this.rest<1.2||speed<2)return;
    const k=1-Math.exp(-dt*2.4);
    this.look=Math.abs(this.look)<.05?0:mix(this.look,0,k);
    s.pitch=mix(s.pitch,-4,k)
  }
  get viewYaw(){return (this.player.state.yaw+this.look+360)%360}
  // The nearest clear lane, away from people and from cars that are close or on their way there.
  // This is the only rule for getting on, and null means that the motorcycle stays away.
  berth(x,z,yaw){
    const {cars,people}=this.scan();
    return this.net.berth(x,z,yaw,(X,Z,angle)=>people.some(p=>Math.hypot(p.x-X,p.z-Z)<2)||cars.some(c=>{
      const f=(X-c.x)*c.dx+(Z-c.z)*c.dz,o=Math.abs((Z-c.z)*c.dx-(X-c.x)*c.dz);
      return room(c,X,Z,Math.sin(angle*RAD),-Math.cos(angle*RAD))<2||f>0&&f<c.half+3+c.speed*1.8&&o<c.width+1.2
    }))
  }
  // For the sound and the dash: meters per second, 0 to 1, 0 to 1, miles per hour.
  get values(){return {speed:Math.abs(this.player.forward),throttle:this.throttle,brake:this.brake,limit:this.limit}}
}
