// Gears and revs of the motorcycle, for its sound and its dash. The gearbox
// shifts by itself, so there is nothing to learn.
//   engine.update({speed,throttle,brake},dt);  // every frame: m/s, 0..1, 0..1
//   engine.gear is 0 in neutral, engine.rpm, engine.load is 0 shut to 1 wide open
import {TAU,clamp,mix} from './geo.js';
import {wheels} from './motorcycle-shape.js';

// Overall gearing typical of a midweight twin, as crank rpm at 1 m/s.
export const ratios=[15.66,11.02,8.57,7.14,6.2,5.47];
export const perMeter=[0,...ratios.map(r=>r*60/(TAU*wheels.rear.r))];
export const idle=1300,redline=10000;
// Shift up here at an easy pace, later with an open throttle, and back down
// well below, so that a steady speed never hunts between two gears.
const shiftUp=[-1,20,33,47,60,75].map(v=>v/3.6),settle=.4;

export class Engine{
  constructor(){this.reset()}
  reset(){
    this.gear=0;this.rpm=idle;
    this.load=this.pull=this.last=this.rest=this.hold=this.time=0
  }
  update({speed=0,throttle=0,brake=0}={},dt=0){
    dt=Math.min(dt,.1);
    if(!dt)return this;
    const v=Math.abs(speed);
    this.time+=dt;this.hold=Math.max(0,this.hold-dt);
    this.pull=mix(this.pull,clamp((v-this.last)/dt,-9,9),1-Math.exp(-dt*7));this.last=v;
    const late=1+.6*clamp((this.pull-2.5)/3);
    this.rest=v<.3&&throttle<.05?this.rest+dt:0;
    if(this.rest>1.4)this.gear=0;
    else if(!this.gear&&!this.rest)this.shift(1);
    // After a jump to a new speed, find the gear at once.
    const fits=g=>v<(shiftUp[g]??99)*1.8&&v>shiftUp[g-1]*.5;
    if(this.gear&&!fits(this.gear)){
      let g=1;while(g<6&&v>shiftUp[g])g++;
      if(Math.abs(g-this.gear)>1)this.gear=g
    }
    if(this.gear&&!this.hold){
      if(this.gear<6&&v>shiftUp[this.gear]*late)this.shift(this.gear+1);
      else if(this.gear>1&&v<shiftUp[this.gear-1]*.72)this.shift(this.gear-1)
    }
    // Shut for a moment while the box changes gear.
    const open=throttle<.03||brake>.2?0:clamp(.28+.2*throttle+.13*Math.max(0,this.pull));
    this.load=mix(this.load,this.hold>settle-.13?open*.2:open,1-Math.exp(-dt*16));
    // Below walking pace the clutch slips and the revs stay above idle.
    const slip=this.gear===1?this.load*1700*clamp(1-v/6):0;
    const lope=this.gear?0:14*Math.sin(this.time*6.3)+9*Math.sin(this.time*15.1);
    const want=Math.max(idle+slip+lope,v*perMeter[this.gear]);
    this.rpm=mix(this.rpm,Math.min(want,redline),1-Math.exp(-dt*15));
    return this
  }
  shift(gear){this.gear=gear;this.hold=settle}
}
