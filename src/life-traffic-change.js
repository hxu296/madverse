import {CAR,beside,bodyCircles,gapTo,overlaps} from './car-shape.js';
import {clamp} from './geo.js';
import {signalPhase} from './road-controls.js';

// Drivers behind a car that does not move go around it, one after another,
// on whichever side has room. Where there is a second lane they change to it.
const BESIDE={inner:'through',through:'inner'};
const PATIENCE=8,NEXT_ONE=2.5,RETRY=.25,STUCK=2,STILL=.5,LINE_AHEAD=30;
/** Extra metres that traffic leaves behind a car, to steer out later. */
export const STEERING_ROOM=3.2;
const CLOSE=7,FIRST_IN_LINE=9,IN_THE_WAY=2.6;
const BACK_UP=.8,ROOM_BEHIND=.6,HOLD=.6;
const CLEAR_AHEAD=9,CLEAR_BEHIND=4,SECONDS_BEHIND=1.6,LANE_LEFT=40;
export const CHANGE_SPEED=4.2;
const LOOK_AHEAD=4,MOST_TURN=.58,APART=.15,CLOSEST=.05,ROOM_BESIDE=.3,IN_LANE=.07,STRAIGHT=.03;
const TRIAL_STEP=.2,TRIAL_LENGTH=55,NEARBY=45,CURB=.1;

// Metres to the left of the middle of a lane.
function leftOf(lane,p){
  const at=lane.at(lane.project(p.x,p.z));
  return (p.x-at.x)*at.dz-(p.z-at.z)*at.dx
}
/** Steers a car like a real one, by its front wheels: past the car in its
 * way, then to the middle of its lane. False if it would touch a car. */
export function steerIn(v,distance){
  const {lane,around}=v,back=CAR.wheelbase*.5,rear=beside(v,0,-back);
  const on=lane.at(lane.project(rear.x,rear.z)+LOOK_AHEAD);
  const aim=beside(on,v.s<around.until?around.aside:0,0);
  const x=aim.x-rear.x,z=aim.z-rear.z;
  const turn=clamp(Math.atan(2*CAR.wheelbase*(z*v.dx-x*v.dz)/(x*x+z*z)),-MOST_TURN,MOST_TURN);
  const a=distance*Math.tan(turn)/CAR.wheelbase,c=Math.cos(a),s=Math.sin(a);
  const dx=v.dx*c-v.dz*s,dz=v.dz*c+v.dx*s;
  const next={...rear,dx,dz,half:v.half,width:v.width};
  next.x+=dx*(distance+back);next.z+=dz*(distance+back);
  const apart=around.apart;
  for(const car of around.cars)if(overlaps(next,car,apart)){
    const away=p=>Math.hypot(p.x-car.x,p.z-car.z);
    if(!overlaps(v,car,apart)||overlaps(next,car)&&!overlaps(v,car)||away(next)<away(v))return false
  }
  v.x=next.x;v.z=next.z;v.dx=dx;v.dz=dz;v.steer=turn;
  v.s=lane.project(v.x,v.z);v.distance+=distance;
  const middle=lane.at(v.s);
  if(v.s>=around.until&&Math.hypot(middle.x-v.x,middle.z-v.z)<IN_LANE&&Math.abs(middle.dx*dz-middle.dz*dx)<STRAIGHT){
    v.around=null;v.steer=0
  }
  return true
}
export function moveTo(v,lane){
  v.lane.units.splice(v.lane.units.indexOf(v),1);
  lane.units.push(v);v.lane=lane
}

export class LaneChanges{
  waits=new Map();
  constructor(flow,world){
    this.flow=flow;this.world=world;
    for(const lane of flow.lanes){
      const street=flow.lanes.filter(l=>l!==lane&&l.name===lane.name);
      lane.street=street;lane.beside=street.find(l=>l.track===BESIDE[lane.track])
    }
  }
  reset(){this.waits.clear()}
  // Cars between two lanes, for the drivers in the lanes they cross.
  between(){
    return this.flow.units.filter(v=>v.around).flatMap(v=>bodyCircles(v).map(c=>
      ({...c,vx:v.dx*v.speed,vz:v.dz*v.speed,car:v})))
  }
  update(time,dt,people){
    const cars=new Set(people.map(p=>p.car).filter(Boolean));
    for(const car of this.waits.keys())if(!cars.has(car))this.waits.delete(car);
    for(const car of cars){
      let wait=this.waits.get(car);
      if(!wait)this.waits.set(car,wait={seconds:0,turn:null,next:0});
      const {turn}=wait;
      if(turn){
        if(turn.around&&this.flow.units.includes(turn)){
          // The car it goes around has moved into its way: look again.
          turn.stopped=turn.touching?turn.stopped+dt:0;
          if(turn.stopped<STUCK)continue;
          if(time<wait.next)this.backUp(turn,time,dt,people);
          else{wait.next=time+RETRY;this.start(turn,car,cars,people)}
          continue
        }
        wait.turn=null;wait.passed=true;wait.seconds=PATIENCE-NEXT_ONE
      }
      if(Math.abs(car.speed)>STILL){wait.seconds=0;wait.passed=false;continue}
      const line=this.behind(car);
      if(!line.length)continue;
      // Once someone has gone around, the rest are quicker at the next green.
      if(this.red(line[0].lane,car,time)){wait.seconds=wait.passed?PATIENCE-NEXT_ONE:0;continue}
      if(car.excused||(wait.seconds+=dt)<PATIENCE)continue;
      if(time>=wait.next){
        wait.next=time+RETRY;
        wait.turn=line.find(v=>this.start(v,car,cars,people))??null
      }
      if(!wait.turn)for(const v of line){
        v.hold=time+HOLD;
        if(this.gap(v,car)<CLOSE)this.backUp(v,time,dt,people)
      }
    }
  }
  // The first driver in each lane that this car blocks, nearest first.
  behind(car){
    return this.flow.lanes.map(lane=>{
      const s=lane.project(car.x,car.z);
      if(s<0||s>lane.length||Math.abs(leftOf(lane,car))>IN_THE_WAY)return null;
      const v=lane.units.filter(u=>u.s-u.half<s+car.half).sort((a,b)=>b.s-a.s)[0];
      return v&&!v.bus&&!v.held&&!v.around&&v.speed<=STILL&&this.gap(v,car)<FIRST_IN_LINE?v:null
    }).filter(Boolean).sort((a,b)=>this.gap(a,car)-this.gap(b,car))
  }
  gap(v,car){return v.lane.project(car.x,car.z)-car.half-v.s-v.half}
  red(lane,car,time){
    const front=lane.project(car.x,car.z)+car.half;
    return lane.stops.some(o=>o.s>front-1&&o.s-front<LINE_AHEAD)&&signalPhase(time,lane.axis)!=='green'
  }
  // Roll back a little for more room. Everyone behind does the same.
  backUp(v,time,dt,people){
    const step=BACK_UP*dt,line=[v];
    for(const u of v.lane.units.filter(u=>u.s<v.s).sort((a,b)=>b.s-a.s)){
      const last=line.at(-1);
      if(last.s-last.half-ROOM_BEHIND-step>u.s+u.half)break;
      if(u.speed>STILL||u.bus||u.held||u.around)return;
      line.push(u)
    }
    const back=line.map(u=>({...u,...beside(u,0,-step)}));
    if(people.some(p=>back.some((b,i)=>p.car!==line[i]&&gapTo(b,p)<p.radius+APART&&gapTo(b,p)<=gapTo(line[i],p))))return;
    line.forEach((u,i)=>{
      u.hold=time+HOLD;
      u.x=back[i].x;u.z=back[i].z;u.distance-=step;u.s=u.lane.project(u.x,u.z);
      if(!u.around)u.lane.at(u.s,u)
    })
  }
  // Nobody close ahead in this lane, or coming up from behind.
  clear(v,lane){
    const s=lane.project(v.x,v.z);
    return lane.length-s>LANE_LEFT&&lane.units.every(u=>u===v||
      Math.abs(u.s-s)-u.half-v.half>=(u.s>s?CLEAR_AHEAD:CLEAR_BEHIND+SECONDS_BEHIND*u.speed))
  }
  // Both sides of the car, in the second lane first.
  start(v,car,cars,people){
    const near=[...cars].filter(c=>Math.hypot(c.x-v.x,c.z-v.z)<NEARBY);
    for(const lane of [v.lane.beside,v.lane]){
      if(!lane||lane!==v.lane&&!this.clear(v,lane))continue;
      const s=lane.project(car.x,car.z),at=lane.at(s),middle=leftOf(lane,car);
      const cos=Math.abs(at.dx*car.dx+at.dz*car.dz),sin=Math.abs(at.dx*car.dz-at.dz*car.dx);
      const room=car.half*sin+car.width*cos+v.width+ROOM_BESIDE;
      const until=s+car.half*cos+car.width*sin+v.half+ROOM_BESIDE;
      const sides=[1,-1].map(side=>side*middle<=-room?0:middle+side*room).sort((a,b)=>Math.abs(a)-Math.abs(b));
      for(const aside of sides){
        const around={car,cars:near,aside,until,apart:APART};
        if(!this.fits(v,lane,around,people))continue;
        if(lane!==v.lane)moveTo(v,lane);
        v.s=lane.project(v.x,v.z);v.around={...around,apart:CLOSEST};v.stopped=v.hold=0;v.touching=false;
        return true
      }
    }
    return false
  }
  // Drive the whole way around on a copy first: on the road, clear of
  // everyone, and with a gap in every other lane it reaches into.
  fits(v,lane,around,people){
    const trial={...v,lane,around,s:lane.project(v.x,v.z)},others=lane.street.filter(l=>l!==v.lane);
    const walkers=people.filter(p=>!p.car&&Math.hypot(p.x-v.x,p.z-v.z)<NEARBY),reached=new Set();
    for(let d=0;d<TRIAL_LENGTH&&trial.around;d+=TRIAL_STEP){
      if(!steerIn(trial,TRIAL_STEP))return false;
      for(const side of [-1,1])for(const end of [-1,1]){
        const p=beside(trial,side*(trial.width+CURB),end*trial.half);
        if(!this.world.roadway(p.x,p.z)||this.world.collide(p.x,p.z,CURB))return false
      }
      if(walkers.some(p=>gapTo(trial,p)<p.radius+APART))return false;
      for(const l of others)if(Math.abs(leftOf(l,trial))<trial.width+(l.track==='bus'?1.27:CAR.width)+APART)reached.add(l)
    }
    return !trial.around&&[...reached].every(l=>l.sign===lane.sign&&(l===lane||this.clear(v,l)))
  }
}
