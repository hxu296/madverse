import {stepHeight} from './indoor-level.js';
import {pose} from './room-wire.js';
import {occupiedChair} from './indoor-chair.js';

// Receive timestamps use this browser's monotonic clock. Interpolate a small
// distance behind the newest sample. Brief prediction covers late packets,
// but a lost connection must not send anyone coasting across the lake.
const yawDelta=(a,b)=>(b-a+540)%360-180;
const mix=(a,b,f)=>a+(b-a)*f;
// Resolve a remote walk on the same continuous stair plane as the
// local player. Do not extrapolate over a handrail or through a floor.
function follow(room,from,s){
  if(!room?.upper||s.interior!==room.id||s.mode!=='walk')return s;
  const dx=s.x-from.x,dz=s.z-from.z;
  if(Math.abs(dx)+Math.abs(dz)<.001)return s;
  const n=Math.ceil(Math.hypot(dx,dz)/.12);
  let y=from.y;
  for(let i=1;i<=n;i++){
    const next=stepHeight(room,from.x+dx*i/n,from.z+dz*i/n,.19,y);
    if(next===null)return {...from};
    y=next
  }
  s.y=y;
  return s
}
// A message holds no speed above 35 m/s. A motorcycle goes up to 90, on land. One message can be late
// and the next on time, so allow for .3 s more than there was between them.
const most=35,carFast=65,fastest=95;
const racing=(a,b)=>b.mode==='bike'&&!b.interior&&Math.max(a.forward,b.forward)>21;
const drivingCar=(a,b,car)=>!b.interior&&(car||b.mode==='walk'&&Math.max(a.forward,b.forward)>21);
export class FriendMotion{
  samples=[];
  delay=undefined;
  readAt=undefined;
  corr=null;
  wasLate=false;
  sampleAt(t,room,ex=0,ez=0){
    const last=this.samples.at(-1);
    if(!last)return null;
    let prev=this.samples[0];
    if(t<=prev.at){
      const s={...prev};
      s.x+=ex;s.z+=ez;
      return {pose:ex||ez?follow(room,prev,s):s,late:false,chairJump:false}
    }
    for(let i=1;i<this.samples.length;i++){
      const next=this.samples[i];
      if(t<=next.at){
        const f=(t-prev.at)/(next.at-prev.at||1);
        // Sit and stand move directly between a safe aisle and the seat.
        // Sliding a standing guest through the chair back looks like a fall.
        if(room&&room.id===next.interior&&occupiedChair(room,prev)!==occupiedChair(room,next))
          return {pose:{...(f<.5?prev:next)},late:false,chairJump:true};
        const s={...next};
        for(const key of ['x','z','y','forward','side'])s[key]=mix(prev[key],next[key],f);
        s.x+=ex;s.z+=ez;
        s.yaw=(prev.yaw+f*yawDelta(prev.yaw,next.yaw)+360)%360;
        for(const name of ['sail','fishing']){
          if(!prev[name]||!next[name])continue;
          const extra=s[name]={};
          for(const key in next[name])extra[key]=mix(prev[name][key],next[name][key],f)
        }
        return {pose:follow(room,prev,s),late:false,chairJump:false}
      }
      prev=next
    }
    const s={...last};
    // Ease into a stop as the last verified position becomes old. A
    // single missing update must not snap a fast rider backwards by 6 m.
    const late=t-last.at,cap=last.fast?105:228;
    const fade=Math.min(1,Math.max(0,(late-1.15*cap)/(last.fast?440:860)));
    const strength=1-fade*fade*(3-2*fade);
    const dt=Math.min(cap,late)*.001,a=s.yaw*Math.PI/180;
    s.forward*=strength;s.side*=strength;
    const u=Math.sin(a),v=Math.cos(a);
    s.x+=(s.forward*u+s.side*v)*dt+ex;
    s.z+=(-s.forward*v+s.side*u)*dt+ez;
    return {pose:follow(room,last,s),late:true,chairJump:false}
  }
  corrAt(t){
    const c=this.corr;
    if(!c||t>=c.t1)return [0,0];
    const w=Math.max(0,Math.min(1,(c.t1-t)/(c.t1-c.t0)));
    return [c.x*w,c.z*w]
  }
  receive(sample,now,fast,age=0,car=false){
    const a=this.samples.at(-1),b=pose(sample);
    if(a&&a.seq>=b.seq)return;
    b.fast=fast;b.at=now;
    if(age>1400||b.paused){b.forward=b.side=0}
    const way=a?Math.hypot(b.x-a.x,b.z-a.z):0,ms=a?Math.max(0,now-a.at):0;
    const race=a&&racing(a,b),drive=a&&drivingCar(a,b,car);
    const maxWay=race?4+.001*fastest*(ms+300):
      drive?Math.min(48,2+.001*carFast*(ms+150)):
      Math.min(26,1.2+.001*most*ms);
    let reset=false;
    if(a&&(a.mode!==b.mode||a.interior!==b.interior||now-a.at>2100||
      b.interior&&Math.abs(b.y-a.y)>.15+.65*way||
      way>maxWay)){
      this.samples.length=0;
      this.delay=undefined;
      this.readAt=undefined;
      this.corr=null;
      this.wasLate=false;
      reset=true
    }else if((race||drive)&&b.forward>most-.1){
      // Messages come unevenly. Several of them tell the speed better than two.
      const c=this.samples.at(-6)??this.samples[0];
      const top=race?fastest:carFast;
      b.forward=Math.min(top,Math.max(most,Math.hypot(b.x-c.x,b.z-c.z)/Math.max(50,now-c.at)*1000))
    }
    const track=!reset&&this.wasLate&&this.readAt!==undefined&&this.delay!==undefined&&this.samples.length>0;
    const t0=track?this.readAt-this.delay:0;
    let beforeX=0,beforeZ=0;
    if(track){
      const [ex,ez]=this.corrAt(t0);
      const before=this.sampleAt(t0);
      if(before){beforeX=before.pose.x+ex;beforeZ=before.pose.z+ez}
    }
    this.samples.push(b);
    if(this.samples.length>14)this.samples.shift();
    if(track&&b.at>t0){
      const after=this.sampleAt(t0);
      if(after){
        const dx=beforeX-after.pose.x,dz=beforeZ-after.pose.z;
        this.corr=Math.hypot(dx,dz)>1e-4?{x:dx,z:dz,t0,t1:b.at}:null
      }
    }
  }
  read(now,room){
    const last=this.samples.at(-1);
    if(!last)return null;
    const target=last.fast?112:310;
    if(this.delay===undefined){
      this.delay=target;
      this.readAt=now
    }else{
      const dt=Math.max(0,now-this.readAt);
      if(this.delay<target)this.delay=Math.min(target,this.delay+dt*.45);
      else if(this.delay>target)this.delay=Math.max(target,this.delay-dt*.15);
      this.readAt=now
    }
    const t=now-this.delay;
    if(this.corr&&t>=this.corr.t1)this.corr=null;
    const [ex,ez]=this.corrAt(t);
    const res=this.sampleAt(t,room,ex,ez);
    this.wasLate=res.late;
    if(res.chairJump)this.corr=null;
    return res.pose
  }
}
