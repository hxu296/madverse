import {Object3D,Vector3} from 'three';
import {CHARACTERS} from './characters.js';
import {RAD} from './geo.js';
import {onGrade} from './life-traffic.js';
import {Company} from './room-avatars.js';

// Metres in the bus: x to its left, z ahead, the cushion and the feet above
// the road. The seats over the wheels stand on a step.
const DRIVER={x:.575,z:4.5,cushion:.952,feet:.36,wheel:{side:.19,up:1.268,ahead:4.918}};
const SEATS=[
  {x:-.8,z:-4.06,cushion:1.2245,feet:.77},{x:.8,z:-3.21,cushion:1.2245,feet:.77},
  {x:-.8,z:.42,cushion:.845,feet:.36},{x:.8,z:1.21,cushion:.845,feet:.36},
  {x:.8,z:2.88,cushion:1.117,feet:.65}
];
const PEOPLE=[DRIVER,...SEATS],BUSES=2,SOLID=.6;

/** The driver and passengers of each bus close enough to look into. */
export class BusRiders{
  chairs=new Map();frame=new Object3D();point=new Vector3();
  constructor(game){this.game=game}
  // Everyone aboard is someone else, and never the player's own double.
  who(bus,i){
    const cast=CHARACTERS.filter(c=>c.id!==this.game.character);
    return cast[(bus*PEOPLE.length+i)%cast.length].id
  }
  update(camera,time,dt,q){
    const {traffic}=this.game.life,buses=traffic.group.visible?traffic.flow?.units.filter(v=>v.bus)??[]:[];
    const shown=buses.filter(v=>v.detail&&v.mesh?.visible&&v.ride.z>SOLID);
    if(!shown.length&&!this.company?.records.size)return;
    this.company??=new Company(this.game,PEOPLE.length*BUSES);
    const {company,frame,point}=this,eye=camera.position;
    company.begin();
    buses.forEach((bus,n)=>{
      const seen=shown.includes(bus);
      if(seen){onGrade(this.game.world,bus,frame);frame.updateMatrix()}
      PEOPLE.forEach((seat,i)=>{
        const id='bus-'+n+'-'+i;
        if(!seen){company.hide(id);return}
        const {x,y,z}=point.set(seat.x,seat.feet,seat.z).applyMatrix4(frame.matrix);
        let chair=this.chairs.get(id);
        if(!chair)this.chairs.set(id,chair={wheel:seat.wheel&&
          {side:seat.wheel.side,up:seat.wheel.up-seat.feet,ahead:seat.wheel.ahead-seat.z}});
        const yaw=(Math.atan2(bus.dx,-bus.dz)/RAD+360)%360;
        Object.assign(chair,{x,z,foot:y,y:y+seat.cushion-seat.feet,yaw});
        company.draw({id,name:i?'Passenger':'Bus driver',seat:0},{x,y,z,yaw,mode:'walk',character:this.who(n,i),
          forward:0,side:0,paused:false,interior:0,perched:true,chair},Infinity,time,dt,
          Math.hypot(x-eye.x,y+1-eye.y,z-eye.z),q)
      })
    });
    company.end()
  }
}
