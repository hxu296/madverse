import {Object3D,Vector3} from 'three';
import {clamp,dist,mix,RAD,wrap} from './geo.js';
import {onGrade} from './life-traffic.js';
import {gapTo} from './car-shape.js';

// Metres in the bus: x to its left, y up, z ahead. The doors are on the right.
const DOOR=[-1.6,0,4.76],CURB=[-2.9,0,4.76],FLOOR=.338;
const AISLE=[[-.72,FLOOR,4.55],[0,FLOOR,4.05],[0,FLOOR,2.9]];
// The front seat on the curb side has a clear view ahead.
const SEAT=[-.82,FLOOR,2.88],CUSHION=1.117,LEGS=.45,SEATED_EYE=.766,EYES_AHEAD=.17,STANDING_EYE=1.71;
const ROOF=3.4,REACH=2.6,PACE=1.7,TURN=3.4,SETTLE=.45,VIEW=-5;
// The driver holds the doors for someone close by, but not forever.
const WAITING=6,LONGEST_WAIT=15,OPEN=.9;
const STOP_RADIUS=8,AVERAGE_SPEED=4.3,LOST=40;
// Longer than any red light. A bus that has not moved by then is blocked.
const STUCK=45,CREEP=3;
// Places to stand at a stop, in metres along the curb, and the room they need.
const ALONG_CURB=[0,-4,-8,-12,4],ELBOW_ROOM=.34;
const STREETS=['North Park Street','North Mills Street','North Orchard Street'];

/** The bus along University Avenue: get on at a stop, ride, get off at one.
 * A rider is a visitor in a chair that moves. */
export class BusRide{
  bus=null;requested=false;near=null;
  frame=new Object3D();point=new Vector3();
  constructor(game,notice=()=>{}){
    this.game=game;this.notice=notice;
    game.life.traffic.riders.push(()=>this.riding)
  }
  get riding(){return !!this.bus}
  get flow(){const {traffic}=this.game.life;return traffic.group.visible?traffic.flow:null}
  get stuck(){return this.idle>=STUCK}
  get buses(){return this.flow?.units.filter(v=>v.bus)??[]}
  // The stop where a bus stands with its doors open.
  at(bus){return bus.dwell>0?bus.berth-1:-1}
  last(bus){return bus.lane.berths.length-1}
  name(stop){return STREETS[stop]}
  world(bus,[x,y,z]){
    onGrade(this.game.world,bus,this.frame);
    this.frame.updateMatrix();
    return this.point.set(x,y,z).applyMatrix4(this.frame.matrix)
  }
  local(bus,{x,z}){
    const u=x-bus.x,v=z-bus.z;
    return [u*bus.dz-v*bus.dx,0,u*bus.dx+v*bus.dz]
  }
  /** Whether a point is in or right beside a bus. */
  blocks({x,y,z},r){
    return !this.bus&&this.buses.some(bus=>{
      const [side,,ahead]=this.local(bus,{x,z});
      return Math.abs(side)<bus.width+r&&Math.abs(ahead)<bus.half+r&&y<this.game.world.altitude(bus.x,bus.z)+ROOF
    })
  }
  toDoor(bus){
    const p=this.world(bus,DOOR),{x,z}=this.game.state;
    return dist(p.x,p.z,x,z)
  }
  /** A bus the visitor can get on now. */
  find(){
    const {state,player}=this.game;
    if(this.bus||state.mode!=='walk'||player.chair||player.raised||player.inside)return null;
    return this.buses.find(bus=>{
      const stop=this.at(bus);
      return stop>=0&&stop<this.last(bus)&&bus.dwell>OPEN&&this.toDoor(bus)<REACH
    })??null
  }
  board(){
    const bus=this.find();
    if(!bus)return false;
    const {player,state}=this.game,{x,z,foot}=state;
    player.stop();
    this.bus=bus;this.requested=false;this.told=bus.berth-1;this.idle=0;
    this.seat={x,z,y:foot+LEGS,yaw:state.yaw};
    player.chair=this.chair={at:this.seat,returnTo:{x,z,foot},moving:true};
    this.walk([this.local(bus,state),DOOR,...AISLE,SEAT],'in');
    return true
  }
  /** Gets off now with the doors open or the bus stuck, or asks for the next
   * stop. */
  press(){
    if(this.path)return;
    if(this.stuck){
      const {name}=this.wayOut();
      this.leave();this.notice('The driver let you off · '+name,3200);return
    }
    if(this.at(this.bus)>=0&&this.at(this.bus)!==this.boarded)return this.alight();
    this.requested=!this.requested;
    this.notice(this.requested?'Stop requested · '+this.name(this.bus.berth):'Staying on the bus',2200)
  }
  alight(){
    // Only an official stop has a way out.
    if(this.at(this.bus)<0)return;
    this.walk([SEAT,...AISLE.toReversed(),DOOR,CURB],'out')
  }
  walk(points,way){
    let length=0;
    const path=points.map((p,i)=>({p,d:length+=i?Math.hypot(p[0]-points[i-1][0],p[2]-points[i-1][2]):0}));
    this.path={path,length,way,d:this.game.settings.reduce?length:0}
  }
  // What the button offers, or an empty text.
  get label(){
    if(!this.bus)return this.near?'Get on the bus':'';
    if(this.path)return '';
    if(this.at(this.bus)>=0&&this.at(this.bus)!==this.boarded)return 'Get off';
    if(this.stuck)return 'Get off · '+this.wayOut().name;
    return (this.requested?'Stopping at ':'Request stop · ')+this.name(this.bus.berth)
  }
  /** Before the camera is placed: the bus moves first, then its rider. */
  advance(time,dt){
    const {game,bus}=this,{life,player,state}=game;
    for(const v of this.buses)v.hold=false;
    if(!bus){this.wait(dt);return}
    // Travelling elsewhere empties the seat.
    if(player.chair!==this.chair){this.end();return}
    bus.hold=!!this.path;
    const {x,z,dx,dz}=bus;
    life.traffic.step(time,dt,life.people.active,state);
    life.traffic.moved=true;
    if(dist(x,z,bus.x,bus.z)>LOST){
      Object.assign(bus,{x,z,dx,dz});this.leave();return
    }
    const turn=wrap(Math.atan2(bus.dx,-bus.dz)-Math.atan2(dx,-dz))/RAD;
    state.yaw=(state.yaw+turn+360)%360;
    this.seat.yaw=(Math.atan2(bus.dx,-bus.dz)/RAD+360)%360;
    state.speed=bus.speed;
    this.watch(dt);
    // The glass is tinted for the street. From a seat it would be night.
    this.tint(game.thirdPerson.active);
    if(this.path)this.step(dt);
    else{
      this.sit(SEAT,1);
      if(this.turning)this.turning=this.face(this.seat.yaw*RAD,dt)>.02&&!game.player.keys.size;
      const stop=this.at(bus);
      if(stop>=0&&stop!==this.boarded&&(this.requested||stop===this.last(bus))){
        if(stop===this.last(bus))this.notice('Last stop · '+this.name(stop),3000);
        this.alight()
      }else if(stop<0&&this.told!==bus.berth){
        this.told=bus.berth;this.boarded=-1;
        this.notice('Next stop · '+this.name(bus.berth),3000)
      }
    }
  }
  // Counts how long the bus has stood in the street, away from a stop.
  watch(dt){
    const {bus}=this,{x,z}=bus;
    if(this.path||this.at(bus)>=0||!this.rested||dist(x,z,this.rested.x,this.rested.z)>CREEP){
      this.rested={x,z};this.idle=0;return
    }
    const before=this.stuck;
    this.idle+=dt;
    if(this.stuck&&!before)this.notice('The bus is stuck · You can get off at '+this.wayOut().name,5200)
  }
  step(dt){
    const {state}=this.game,{path,length,way}=this.path;
    const d=this.path.d=Math.min(length,this.path.d+PACE*dt);
    const i=Math.max(1,path.findIndex(o=>o.d>=d)),a=path[i-1],b=path[i];
    const t=b.d>a.d?(d-a.d)/(b.d-a.d):1,p=a.p.map((v,k)=>mix(v,b.p[k],t));
    // Sit down or get up over the last or first stretch by the seat.
    const near=way==='in'?length-d:d,seated=1-clamp(near/SETTLE);
    this.sit(p,seated,way==='in'&&!a.p[1]&&!b.p[1]||way==='out'&&!b.p[1]&&!a.p[1]);
    const {dx,dz}=this.bus,u=b.p[0]-a.p[0],v=b.p[2]-a.p[2];
    // Look forward from the seat, and along the sidewalk once outside.
    const ahead=(way==='in'?near<SETTLE*2:b.p===CURB)?this.seat.yaw*RAD:Math.atan2(u*dz+v*dx,u*dx-v*dz);
    this.face(ahead,dt);
    state.pitch=mix(state.pitch,VIEW,1-Math.exp(-3*dt));
    if(d<length)return;
    this.path=null;
    if(way==='out')return this.leave();
    this.boarded=this.at(this.bus);this.turning=true;
    if(this.game.settings.reduce)state.yaw=this.seat.yaw;
    this.sit(SEAT,1)
  }
  tint(on){
    const glass=this.bus.mesh?.material[1];
    if(glass)glass.visible=on
  }
  // Turns toward a heading and returns what is left of the turn.
  face(heading,dt){
    const {state}=this.game,by=wrap(heading-state.yaw*RAD);
    state.yaw=(state.yaw+clamp(by,-TURN*dt,TURN*dt)/RAD+360)%360;
    return Math.abs(by)
  }
  // Puts the visitor at a point in the bus. `down` is 0 standing, 1 seated.
  sit(p,down,outside=false){
    const {state,player,world}=this.game,{x,y,z}=this.world(this.bus,p);
    const ground=outside?world.floor(x,z):Math.max(y,world.floor(x,z));
    const lift=(CUSHION-LEGS-FLOOR)*down;
    Object.assign(state,{x,z,foot:ground+lift});
    this.seated=down===1;
    Object.assign(this.seat,{x,z,foot:ground+lift,y:ground+lift+LEGS});
    this.chair.lead=EYES_AHEAD*down;
    player.base=state.foot;
    player.eye=mix(ground+STANDING_EYE,ground+lift+LEGS+SEATED_EYE,down)
  }
  /** The nearest stop with a clear place on its curb. */
  wayOut(){
    const {bus,game:{world,cars}}=this,{lane}=bus,[side,,ahead]=CURB;
    const away=i=>Math.abs(lane.berths[i].s-bus.s),vehicles=cars?.moving()??this.flow?.units??[];
    const spots=lane.berths.map((_,i)=>i).sort((a,b)=>away(a)-away(b)).flatMap(stop=>{
      const p=lane.at(lane.berths[stop].s);
      return ALONG_CURB.map(d=>({name:this.name(stop),x:p.x+p.dz*side+p.dx*(ahead+d),z:p.z-p.dx*side+p.dz*(ahead+d)}))
    });
    return spots.find(p=>!world.roadway(p.x,p.z)&&!world.collide(p.x,p.z,ELBOW_ROOM)&&vehicles.every(v=>gapTo(v,p)>ELBOW_ROOM))??spots[0]
  }
  /** Out at the stop where the bus stands, or the nearest one if the ride is
   * cut short. Never between two stops. */
  leave(){
    const {bus,game}=this;
    if(!bus)return;
    const {x,z}=this.wayOut(),{yaw,pitch}=game.state;
    this.end();
    game.player.relocate({x,z,yaw,pitch});
    game.state.speed=0
  }
  end(){
    const {player,settings}=this.game;
    if(player.chair===this.chair)player.chair=null;
    if(this.bus){this.bus.hold=false;this.tint(true)}
    this.bus=this.path=this.chair=this.seat=this.rested=null;this.idle=0;
    this.requested=this.seated=false;this.boarded=-1
  }
  wait(dt){
    const {state,player}=this.game,near=state.mode==='walk'&&!player.inside&&this.buses.find(bus=>
      this.at(bus)>=0&&this.at(bus)<this.last(bus)&&this.toDoor(bus)<WAITING);
    this.held=near?(this.held||0)+dt:0;
    if(near)near.hold=this.held<LONGEST_WAIT
  }
  /** A line for someone who has just walked up to a stop, once per visit. */
  arrival(){
    const {state}=this.game,lane=this.buses[0]?.lane;
    const stop=!this.bus&&state.mode==='walk'&&lane?lane.berths.findIndex(b=>dist(b.x,b.z,state.x,state.z)<STOP_RADIUS):-1;
    if(stop===this.visited)return '';
    this.visited=stop;
    if(stop<0||this.find())return '';
    const name='Bus stop · '+this.name(stop);
    if(stop===lane.berths.length-1)return name+' · last stop, no boarding';
    const s=lane.berths[stop].s;
    const away=Math.min(...this.buses.map(b=>(b.s>s+1?lane.length-b.s+s:s-b.s)/AVERAGE_SPEED));
    return name+(away<45?' · bus arriving soon':' · next bus in about '+Math.max(1,Math.round(away/60))+' min')
  }
}
