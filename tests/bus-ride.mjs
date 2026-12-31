// Getting on, riding and getting off the University Avenue bus.
import {BusRiders} from '../src/bus-riders.js';
import {CHARACTERS} from '../src/characters.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {Campus} from '../src/geo.js';
import {Player} from '../src/player.js';
import {BusRide} from '../src/bus-ride.js';
import {Cars} from '../src/cars.js';
import {SolidTraffic} from '../src/solid-traffic.js';
import {gapTo} from '../src/car-shape.js';
import {Traffic} from '../src/life-traffic.js';
import {standUp} from '../src/indoor-chair.js';

const load=name=>gunzipSync(readFileSync('public/world/'+name+'.gz'));
const world=new Campus(JSON.parse(load('campus')),new Int16Array(load('height').buffer));
const FRAME=1/30;
const state={x:0,z:0,yaw:0,pitch:0,foot:0,speed:0,mode:'walk'};
const player=new Player(world,state,{step(){}},()=>{});
const traffic=new Traffic(new T.Scene(),world,{u:{}},{uniforms:{}});
traffic.begin=function(time){this.flow=new this.Flow(world,time)};
traffic.Flow=(await import('../src/life-traffic-flow.js')).TrafficFlow;
traffic.group.visible=true;
const active=new Map(),said=[];
const game={world,state,player,settings:{reduce:false},thirdPerson:{active:false},life:{traffic,people:{active}}};
const ride=game.bus=new BusRide(game,text=>said.push(text));
const solid=new SolidTraffic(game);
let time=12;
const tick=()=>{
  time+=FRAME;player.tick(FRAME);ride.advance(time,FRAME);
  if(!traffic.moved)traffic.step(time,FRAME,active,state);
  traffic.moved=false
};
const until=(done,seconds,what)=>{
  for(let t=0;t<seconds;t+=FRAME){tick();if(done())return}
  assert.fail('waited too long: '+what)
};
tick();
const buses=ride.buses,lane=buses[0].lane;
assert.equal(buses.length,2);assert.equal(lane.berths.length,3);
const at=(stop,left=-2.9,ahead=4.76)=>{
  const p=lane.at(lane.berths[stop].s);
  return {x:p.x+p.dz*left+p.dx*ahead,z:p.z-p.dx*left+p.dz*ahead,yaw:90,pitch:0}
};
const inside=()=>{
  const [side,,ahead]=ride.local(ride.bus,state);
  return Math.abs(side)<1.2&&Math.abs(ahead)<6
};

// Waiting at the first stop. The bus comes, and only then can anyone get on.
player.relocate({...at(0),x:at(0).x+60});until(()=>!buses.some(b=>Math.abs(b.s-lane.berths[0].s)<30),60,'an empty stop');
player.relocate(at(0));
assert.match(ride.arrival(),/^Bus stop · North Park Street · /);
assert.equal(ride.arrival(),'','told once');
assert.equal(ride.find(),null);assert.equal(ride.board(),false);
until(()=>ride.find(),400,'a bus at the first stop');
const bus=ride.find();
assert(bus.speed<.1&&Math.abs(bus.s-lane.berths[0].s)<.05);
state.mode='bike';assert.equal(ride.find(),null,'on foot only');state.mode='walk';
// The driver waits for someone at the door, then goes.
let held=0;
until(()=>{held+=FRAME;return !ride.find()},40,'the bus leaves without them');
assert(held>10&&held<22,'held the doors for '+held);

until(()=>ride.find(),400,'the next bus');
assert(ride.board());
const mine=ride.bus,start=mine.s;
assert.equal(ride.label,'','nothing to press while walking in');
until(()=>ride.seated,12,'a seat');
assert(Math.abs(mine.s-start)<.05,'nobody drives off while someone walks in');
assert(inside());
assert(Math.abs(player.eye-state.foot-1.216)<1e-6,'at eye level in the seat');

// Riding: always in the seat, facing along, and never out of the window.
said.length=0;
let before=null;
until(()=>{
  const [side,,ahead]=ride.local(mine,state);
  assert(Math.abs(side- -.82)<.06&&Math.abs(ahead-2.88)<.06,'stays in the seat');
  if(before)assert(Math.hypot(state.x-before.x,state.z-before.z)<.5,'no jumps');
  before={x:state.x,z:state.z};
  return mine.speed>6
},90,'full speed');
const forward=Math.sin(state.yaw*Math.PI/180)*mine.dx-Math.cos(state.yaw*Math.PI/180)*mine.dz;
assert(forward>.99,'looks ahead');
assert.deepEqual(said,['Next stop · North Mills Street']);
assert.equal(ride.label,'Request stop · North Mills Street');
player.keys=new Set(['KeyW','KeyD']);
for(let i=0;i<30;i++)tick();
player.keys.clear();
assert(ride.seated&&inside(),'walking keys do not leave the bus');
assert.equal(standUp(player),false);assert.equal(player.jump(),false);
assert(!traffic.users.some(p=>p.x===state.x&&p.z===state.z),'not in the way of their own bus');

// Ask for the stop, change your mind, ask again.
// Between two stops there is no way out, whatever they press.
ride.alight();assert(!ride.path&&ride.riding,'no way out between stops');
ride.press();assert(ride.riding&&!ride.path);assert.equal(ride.label,'Stopping at North Mills Street');
ride.press();assert(!ride.requested);ride.press();
until(()=>!ride.riding,240,'the second stop');
const curb=at(1);
assert(Math.hypot(state.x-curb.x,state.z-curb.z)<1.5,'out at North Mills Street');
assert(!player.chair&&!world.roadway(state.x,state.z)&&!world.collide(state.x,state.z,.2));
assert(Math.abs(state.foot-world.floor(state.x,state.z))<.01);
assert(!mine.hold&&!traffic.aboard);
// The camera behind them stays out of the bus.
assert(ride.blocks({x:mine.x,y:state.foot+2,z:mine.z},.2));
assert(!ride.blocks({x:mine.x,y:state.foot+6,z:mine.z},.2));
assert(!ride.blocks({x:state.x,y:state.foot+1.7,z:state.z},.2));

// Without asking, the last stop is the end of the ride.
until(()=>ride.find(),400,'another bus');
ride.board();
until(()=>!ride.riding,300,'the last stop');
const end=at(2);
assert(Math.hypot(state.x-end.x,state.z-end.z)<1.5,'out at North Orchard Street');
assert(said.includes('Last stop · North Orchard Street'));
assert.equal(ride.find(),null,'nobody gets on at the end');
ride.visited=-1;player.relocate({...end,x:lane.berths[2].x,z:lane.berths[2].z});
assert.match(ride.arrival(),/no boarding/);

// Buses and cars are solid on foot and on both bikes, from every side.
for(const v of [buses[0],traffic.flow.units.find(u=>!u.bus&&u.s>150&&u.lane.length-u.s>200)])
  for(const mode of ['walk','bike','recumbent'])for(const [left,ahead] of [[1,0],[-1,0],[0,1],[0,-1],[1,.6],[-1,-.6]]){
    const side=left*(v.width+1.6),along=left?ahead*v.half:ahead*(v.half+1.6);
    Object.assign(state,{mode,x:v.x+v.dz*side+v.dx*along,z:v.z-v.dx*side+v.dz*along});
    state.foot=world.floor(state.x,state.z);
    const aim=left?[v.x+v.dx*along,v.z+v.dz*along]:[v.x,v.z];
    state.yaw=Math.atan2(aim[0]-state.x,state.z-aim[1])*180/Math.PI;
    let nearest=Infinity;
    for(let i=0;i<90;i++){player.keys=new Set(['KeyW','ShiftLeft']);player.tick(1/60);nearest=Math.min(nearest,gapTo(v,state))}
    player.stop();
    assert(nearest>.15,`${mode} went into a ${v.bus?'bus':'car'} from ${left},${ahead}: ${nearest}`);
    // Pushed against it, they can still turn around and walk off.
    state.yaw+=180;player.keys=new Set(['KeyW']);for(let i=0;i<60;i++)player.tick(1/60);player.stop();
    assert(gapTo(v,state)>.6,mode+' is stuck to it')
  }
// One that rolls into someone moves them aside.
Object.assign(state,{mode:'walk',x:buses[0].x+buses[0].dz*1.1,z:buses[0].z-buses[0].dx*1.1});
for(let i=0;i<30;i++)solid.makeWay(1/60);
assert(gapTo(buses[0],state)>.2,'pushed clear');

// Travelling away from the seat frees it. So does going home mid-ride.
player.relocate(at(0));
until(()=>ride.find(),400,'one more bus');
ride.board();until(()=>ride.seated,12,'a seat again');
player.relocate({x:0,z:0,yaw:0,pitch:0});tick();
assert(!ride.riding&&!traffic.aboard&&Math.hypot(state.x,state.z)<12);
player.relocate(at(0));until(()=>ride.find(),400,'and another');
ride.board();until(()=>ride.riding&&ride.bus.speed>5,60,'moving');
ride.leave();
assert(!ride.riding&&!player.chair&&!world.collide(state.x,state.z,.2));
assert(lane.berths.some((_,i)=>Math.hypot(state.x-at(i).x,state.z-at(i).z)<1.5),'a ride cut short still ends at a stop');
// A blocked bus must not strand its passenger. An ordinary wait is not a block.
{
  const board=()=>{
    player.relocate(at(0));until(()=>ride.find(),400,'a bus to get stuck in');
    ride.board();until(()=>ride.seated,12,'a seat')
  };
  let longest=0;
  for(let i=0;i<3;i++){
    board();until(()=>{longest=Math.max(longest,ride.idle);return !ride.riding},300,'a whole ride')
  }
  assert(longest<36,'an ordinary wait looks blocked: '+longest);
  const stall=(stop,block)=>{
    board();
    until(()=>ride.bus.berth===stop&&ride.bus.speed>4&&lane.berths[stop].s-ride.bus.s<60,200,'between stops');
    const v=ride.bus,others=traffic.others,car={half:2.23,width:.954,speed:0,vx:0,vz:0};
    const p=lane.at(v.s+16);Object.assign(car,{x:p.x,z:p.z,dx:p.dx,dz:p.dz});
    // Someone's car, left across the bus lane.
    if(block)traffic.others=()=>[{x:car.x,z:car.z,vx:0,vz:0,radius:1,car}];
    ride.press();assert(ride.requested);
    for(let t=0;t<44;t+=FRAME)tick();
    assert(ride.riding&&!ride.stuck,'a short wait is not stuck');
    until(()=>ride.stuck,30,'a blocked bus');
    return {v,free(){traffic.others=others}}
  };
  const lands=()=>{
    assert(!ride.riding&&!player.chair&&!traffic.aboard&&state.speed===0);
    assert(!world.roadway(state.x,state.z)&&!world.collide(state.x,state.z,.34)&&buses.every(b=>gapTo(b,state)>.34),'on a clear curb');
    assert(Math.abs(state.foot-world.floor(state.x,state.z))<.01);
    const x=state.x,z=state.z;
    player.keys=new Set(['KeyW']);for(let i=0;i<30;i++)tick();player.keys.clear();
    assert(Math.hypot(state.x-x,state.z-z)>.3,'can walk on')
  };
  said.length=0;
  let {v,free}=stall(1,true);
  assert.equal(ride.label,'Get off · North Mills Street');
  assert(said.some(s=>s.startsWith('The bus is stuck')));
  ride.press();
  assert(Math.hypot(state.x-at(1).x,state.z-at(1).z)<1.5,'out at the official stop');
  lands();free();
  // Someone's car stands on that curb: another place at the stop, still clear.
  ({v,free}=stall(1,true));
  const parked={...at(1),dx:v.dx,dz:v.dz,half:2.23,width:.954};
  game.cars={moving:()=>[...traffic.flow.units,parked]};
  ride.press();assert(gapTo(parked,state)>.34);delete game.cars;lands();free();
  // The road clears again: back to asking for the stop, and out there.
  ({v,free}=stall(1,true));free();
  until(()=>!ride.stuck,30,'the bus moves on');
  assert.equal(ride.label,'Stopping at North Mills Street');
  until(()=>!ride.riding,90,'the stop after all');lands()
}
// Cars share the street with the bus. Neither takes over the other's part.
{
  Object.assign(game,{scene:new T.Scene(),character:'f09'});
  game.life.street={parkedCars:()=>[]};
  const cars=game.cars=new Cars(game),v=ride.buses[0];
  assert.equal(player.traffic(v.x,v.z,.2),'traffic','a bus is still solid');
  cars.current={x:0,z:0,dx:1,dz:0,speed:0,half:2.2,width:.95};
  ride.advance(time,FRAME);assert(traffic.aboard,'a driver is not a walker');
  cars.current=null;assert(!traffic.aboard);
  const left={x:v.x+60,z:v.z,dx:1,dz:0,half:2.2,width:.95};
  cars.list.push(left);
  assert(solid.vehicles.includes(left)&&solid.vehicles.includes(v),'cars and buses in one list')
}
// Nobody aboard is the player's double, whoever they play as.
for(const {id} of CHARACTERS){
  const riders=new BusRiders({character:id});
  for(const bus of [0,1])for(let i=0;i<6;i++)assert.notEqual(riders.who(bus,i),id)
}
console.log('Bus: boarding, riding, stops, last stop and leaving passed')
