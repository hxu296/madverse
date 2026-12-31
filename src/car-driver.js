import {beside,runsInto,seatOf} from './car-shape.js';
import {CHARACTERS} from './characters.js';
import {clamp,mix,RAD,wrap} from './geo.js';
import {Company} from './room-avatars.js';

const MOST=3,MOST_SEATED=8,OUT=1.1,GREET=1.9,DOOR=1.45,PACE=1.6,TURN=4;
const FAREST_CURB=22,OFF_ROAD=1.1,BODY=.3,GAP=.35,PATIENCE=3;
const LEAVES=1.5,NEAREST=.7,SEEN=90,FORGET=70,LINGER=9;

const yawOf=({dx,dz})=>(Math.atan2(dx,-dz)/RAD+360)%360;
// The nearest clear spot beside the road, so nobody is left among the cars.
function curbFrom(world,from,occupied){
  let best=null;
  for(let i=0;i<24;i++){
    const a=i*15*RAD,dx=Math.sin(a),dz=-Math.cos(a);
    for(let d=1;d<(best?.d??FAREST_CURB);d+=.4){
      const x=from.x+dx*d,z=from.z+dz*d;
      if(world.collide(x,z,BODY)||d>1&&occupied({x,z}))break;
      if(world.roadway(x+dx*OFF_ROAD,z+dz*OFF_ROAD)||world.roadway(x,z))continue;
      best={x:x+dx*OFF_ROAD*.6,z:z+dz*OFF_ROAD*.6,d};break
    }
  }
  return best
}
/** The people at the wheel nearby. Whoever loses their car to the player gets
 * out, walks to the curb and watches it go. Nobody is hurt. */
export class CarDrivers{
  list=[];serial=0;seated=new Map();
  constructor(game,cars){this.game=game;this.cars=cars}
  // One car always has the same driver, at the wheel and on the street.
  // Never the player's own double.
  who({seed}){
    const cast=CHARACTERS.filter(c=>c.id!==this.game.character);
    return cast[seed%cast.length].id
  }
  /** Returns the seconds until the seat is free. */
  getOut(car){
    if(this.list.length>=MOST)this.forget(this.list[0]);
    const yaw=yawOf(car),door=beside(car,DOOR,seatOf(car).ahead);
    this.list.push({id:'driver-'+this.serial++,age:0,car,yaw,x:door.x,z:door.z,speed:0,still:0,
      character:this.who(car),curb:this.curb(door),waited:0});
    return OUT
  }
  curb(from){return curbFrom(this.game.world,from,p=>this.cars.occupied(p,GAP))}
  /** Where the driver of a car speaks from, at the wheel or beside it. */
  mouth(car){
    const d=this.list.find(d=>d.car===car),seat=seatOf(car);
    const {x,z}=d??beside(car,seat.left,seat.ahead);
    return {x,z,y:this.game.world.floor(x,z)+(d?1.95:1.7)}
  }
  // One wave for the player at the door, and one when the car drives off.
  // The avatar plays the gesture from the seconds since it started.
  waving(d){
    if(d.age<OUT+GREET)return d.age-OUT;
    if(!d.still)return Infinity;
    if(d.bye===undefined&&d.car===this.cars.current&&Math.abs(d.car.speed)>LEAVES)d.bye=d.age;
    return d.bye===undefined?Infinity:d.age-d.bye
  }
  forget(driver){
    this.company?.remove(driver.id);
    this.list.splice(this.list.indexOf(driver),1)
  }
  clear(){for(const d of [...this.list])this.forget(d)}
  move(d,dt){
    d.age+=dt;
    if(d.age<OUT){
      const seat=seatOf(d.car),t=clamp(d.age/OUT);
      Object.assign(d,beside(d.car,mix(seat.left+.35,DOOR,t*t*(3-2*t)),seat.ahead));
      return
    }
    if(d.age<OUT+GREET){
      const {x,z}=this.game.state;
      const turn=wrap(Math.atan2(x-d.x,d.z-z)-d.yaw*RAD);
      d.yaw=(d.yaw+clamp(turn,-TURN*dt,TURN*dt)/RAD+360)%360;
      return
    }
    const goal=d.curb,left=goal?Math.hypot(goal.x-d.x,goal.z-d.z):0;
    const arrived=left<.15;
    d.speed=arrived?0:Math.min(PACE,d.speed+3*dt,left/Math.max(dt,.02));
    d.still=arrived?d.still+dt:0;
    const at=arrived?d.car:goal,want=Math.atan2(at.x-d.x,d.z-at.z);
    const turn=wrap(want-d.yaw*RAD);
    d.yaw=(d.yaw+clamp(turn,-TURN*dt,TURN*dt)/RAD+360)%360;
    if(arrived)return;
    // Turn first, then walk, so nobody slides sideways.
    d.speed*=Math.max(0,Math.cos(turn));
    const next={x:d.x+Math.sin(want)*d.speed*dt,z:d.z-Math.cos(want)*d.speed*dt};
    if(this.cars.moving().some(v=>runsInto(v,next,d,GAP))){
      // Let a car pass, or look for another way around one that stays.
      d.speed=0;d.waited+=dt;
      if(d.waited>PATIENCE){d.waited=0;d.curb=this.curb(d)??d.curb}
      return
    }
    Object.assign(d,next);d.waited=0
  }
  // The nearest cars whose cabin is drawn. Farther windows are opaque.
  atWheel({position:{x,z}}){
    const {flow}=this.cars,units=flow?.units??[];
    return units.filter(v=>!v.bus&&v.detail&&v.mesh?.visible&&v.ride.z>.6)
      .map(car=>({car,away:Math.hypot(car.x-x,car.z-z)}))
      .sort((a,b)=>a.away-b.away).slice(0,MOST_SEATED)
  }
  drive(atWheel,camera,time,dt,q){
    const {company,seated}=this,shown=new Set();
    for(const {car,away} of atWheel){
      let id=seated.get(car);
      if(!id)seated.set(car,id='wheel-'+this.serial++);
      shown.add(car);
      const seat=seatOf(car),{x,z}=beside(car,seat.left,seat.ahead);
      company.draw({id,name:'Driver',seat:0},{x,z,y:this.game.world.floor(x,z),yaw:yawOf(car),mode:'car',car,
        character:this.who(car),forward:car.speed,side:0,paused:false,interior:0},Infinity,time,dt,away,q)
    }
    const {x,z}=camera.position,units=this.cars.flow?.units??[];
    for(const [car,id] of seated)if(!shown.has(car)){
      if(units.includes(car)&&Math.hypot(car.x-x,car.z-z)<FORGET)company.hide(id);
      else{company.remove(id);seated.delete(car)}
    }
  }
  update(camera,time,dt,q){
    const atWheel=this.atWheel(camera);
    if(!this.list.length&&!atWheel.length&&!this.seated.size)return;
    const {game}=this,{x,y,z}=camera.position;
    this.company??=new Company(game,MOST+MOST_SEATED);
    this.company.begin();
    for(const d of [...this.list]){
      this.move(d,dt);
      const foot=game.world.floor(d.x,d.z),away=Math.hypot(d.x-x,foot+1.5-y,d.z-z);
      if(away>FORGET&&d.still>LINGER){this.forget(d);continue}
      if(away<NEAREST||away>SEEN){this.company.hide(d.id);continue}
      this.company.draw({id:d.id,name:'Driver',seat:0},{x:d.x,z:d.z,y:foot,yaw:d.yaw,mode:'walk',character:d.character,
        forward:d.speed,side:0,paused:false,interior:0},this.waving(d),time,dt,away,q)
    }
    this.drive(atWheel,camera,time,dt,q);
    this.company.end()
  }
}
