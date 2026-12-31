import {CAR,beside,gapTo} from './car-shape.js';
import {signalPhase} from './road-controls.js';

// Seconds before the car right behind honks, before each one after it joins
// in, and between two honks of the same driver.
const PATIENCE=4,JOIN=1.2,AGAIN=[1.4,1.6],OFTEN_LONG=.35;
const STILL=.7,BEHIND=32,SAME_LANE=1.7;
const LINE_AHEAD=30,BLOCKED_AHEAD=6;

/** Everyone stuck behind the player honks once the way ahead is clear, and
 * stops as soon as the light turns red or the player moves. */
export class Horns{
  waited=0;due=new Map();loud=false;
  constructor(cars,honk,quiet){Object.assign(this,{cars,honk,quiet})}
  reset(){
    if(this.loud)this.quiet();
    this.waited=0;this.due.clear();this.loud=false
  }
  // Standing vehicles in the player's lane, nearest first.
  queue(car){
    return (this.cars.flow?.units??[]).map(v=>{
      const u=v.x-car.x,w=v.z-car.z;
      return {v,behind:-(u*car.dx+w*car.dz),aside:Math.abs(w*car.dx-u*car.dz)}
    }).filter(({v,behind,aside})=>v.speed<STILL&&v.dwell<=0&&!v.around&&aside<SAME_LANE&&behind>CAR.half&&behind<BEHIND&&
      v.dx*car.dx+v.dz*car.dz>.7).sort((a,b)=>a.behind-b.behind)
  }
  // A red light, a car or a person ahead is a good reason to wait.
  excused(car,lane,time){
    const front=lane.project(car.x,car.z)+car.half;
    const line=lane.stops.find(o=>o.s>front-1&&o.s-front<LINE_AHEAD);
    if(line&&signalPhase(time,lane.axis)!=='green')return true;
    for(let d=1;d<=BLOCKED_AHEAD;d++){
      const p=beside(car,0,car.half+d);
      if(this.cars.moving().some(v=>gapTo(v,p)<.6))return true
    }
    return this.cars.roomAhead(car,false)<BLOCKED_AHEAD
  }
  update(time,dt){
    const car=this.cars.current;
    if(!car||Math.abs(car.speed)>STILL){
      if(car)car.excused=false;
      return this.reset()
    }
    const queue=this.queue(car);
    // Drivers going around the player also need to know that it has a reason.
    car.excused=queue.length>0&&this.excused(car,queue[0].v.lane,time);
    if(car.excused)return this.reset();
    this.waited+=dt;
    queue.forEach(({v,behind},i)=>{
      if(!this.due.has(v))this.due.set(v,this.waited+PATIENCE+i*JOIN);
      if(this.waited<this.due.get(v))return;
      this.due.set(v,this.waited+AGAIN[0]+Math.random()*AGAIN[1]);
      this.honk({bus:v.bus,seed:v.seed,distance:behind,long:this.loud&&Math.random()<OFTEN_LONG,first:!this.loud});
      this.loud=true
    })
  }
}
