// Run with node tests/bakke.mjs. Every open room of the Bakke can be reached on
// foot, both ways on every stair, seats are within reach, people keep off walls
// and machines, the gates matter, and links, door, directory and light fit.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {Campus} from '../src/geo.js';
import {Terrace} from '../src/terrace.js';
import {Street} from '../src/street.js';
import {DirectoryIndex,TEACHING,resolveDestination} from '../src/destinations.js';
import {LEVELS,arrivals,bakke,door,floor} from '../src/bakke-place.js';
import {furnish,plan} from '../src/bakke-room.js';
import {posts,ways} from '../src/bakke-plan.js';
import {courtWell} from '../src/bakke-shape.js';
import {gear} from '../src/bakke-gear.js';
import {elevatorStops,findSite,validateInterior} from '../src/indoor-sites.js';
import {stepHeight} from '../src/indoor-level.js';
import {assemble} from '../src/venue-build.js';
import {decodeLight} from '../src/venue-light.js';
import {seatSide} from '../src/venue-visit.js';
import {besideChair,freeChairs} from '../src/indoor-chair.js';
import {onPlan} from '../src/venue-people.js';
import {counters,movers,people,seats,staff,tables} from '../src/bakke-people.js';

const model=assemble({plan,furnish}),{walk}=model,site=findSite(7);
const room=validateInterior({...site,...walk.visit()}),step=.45;
assert.deepEqual(plan.levels.map(l=>l.y),LEVELS);
// Walk everywhere from the front door on a grid.
function explore(shut=()=>false){
  const [u0,v0]=walk.inside(room.spawn.x,room.spawn.z),spots=[],seen=new Set(['0 0 2']),queue=[[0,0,room.spawn.y]],areas={};
  const to=(u,v,y)=>{const p=walk.point(u,v);return shut(u,v)?null:stepHeight(room,p.x,p.z,.224,y)};
  while(queue.length){
    const [i,j,y]=queue.pop(),p=walk.point(u0+i*step,v0+j*step),name=room.areaAt(p.x,p.z,y);
    spots.push({x:p.x,z:p.z,foot:y});(areas[name]??=new Set).add(Math.round((y-floor)/LEVELS[1]));
    for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
      // Stairs take shorter steps than floors.
      const go=n=>{let h=y;for(let k=1;k<=n&&h!==null;k++)h=to(u0+(i+a*k/n)*step,v0+(j+b*k/n)*step,h);return h};
      const next=go(2)??go(4);
      const key=(i+a)+' '+(j+b)+' '+Math.round(next);
      if(next!==null&&!seen.has(key)){seen.add(key);queue.push([i+a,j+b,next])}
    }
  }
  return {areas,spots}
}
const {areas,spots}=explore();
const free=['Entrance','Lobby','Shake Smart','Ice rink lobby','Sub-Zero Ice Center','Courts 1 and 2'];
const members={Atrium:0,'Strength floor':0,Powerlifting:0,'West hall':0,'East hall':0,'Cove Pool':0,'Courts 3 and 4':0,'Floor 2 gallery':1,
  'Fitness floor':2,Turf:2,Halo:2,'Mt. Mendota climbing wall':2,'Courts 5 to 8':2,'Track and lake view':3,Orbit:3,'Running track':3};
for(const name of free)assert(areas[name]?.has(0),'no way to '+name);
for(const [name,level] of Object.entries(members))assert(areas[name]?.has(level),'no way to '+name);
// With the gates shut only the public side is left. A dead end beside the
// welcome desk counts as atrium.
const gate=Object.keys(explore((u,v)=>v<-19&&v>-20.4&&u>posts[0]-.1&&u<posts.at(-1)+.1).areas);
assert.deepEqual(gate.filter(name=>name in members&&name!=='Atrium'),[],'a way around the gates');
for(const name of free)assert(gate.includes(name),name+' needs no ticket');

// Nobody falls: each step stands on the floor or stair it reports.
for(const p of spots)assert(Math.abs(room.floorAt(p.x,p.z,p.foot)-p.foot)<.3&&p.foot>floor-.05,'a hole at '+walk.inside(p.x,p.z));
// Each flight of both stairs, up and down in small steps.
for(const s of plan.stairs)for(const {a,b,y0,y1} of s.runs){
  const d=Math.hypot(b[0]-a[0],b[1]-a[1]),at=k=>[a[0]+(b[0]-a[0])*k/d,a[1]+(b[1]-a[1])*k/d];
  for(const [from,to,y,end] of [[-.25,d+.25,y0,y1],[d+.25,-.25,y1,y0]]){
    let h=floor+y;const n=Math.ceil(Math.abs(to-from)/.05);
    for(let i=0;i<=n&&h!==null;i++){const [u,v]=at(from+(to-from)*i/n),p=walk.point(u,v);h=stepHeight(room,p.x,p.z,.224,h)}
    assert(h!==null&&Math.abs(h-floor-end)<.05,'stairs at '+a+' from '+y+' to '+end+': '+h)
  }
}

// Every seat is free and somebody on foot can sit down on it.
Object.assign(room,{seats:seats(walk),tables:[],counters:[],staff:staff(walk),beside:seatSide(walk)});
const chairs=freeChairs(room);
assert.equal(chairs.length,room.seats.length,'a seat stands in something');assert(chairs.length>90,chairs.length+' seats');
for(const chair of chairs)assert(spots.some(p=>Math.hypot(p.x-chair.x,p.z-chair.z)<1.5&&besideChair(room,p,chair)),'no way to the seat at '+walk.inside(chair.x,chair.z).map(n=>n.toFixed(1)));
for(const [a,b] of tables){const [p,q]=[room.seats[a],room.seats[b]];assert(p&&q&&p!==q&&Math.hypot(p.x-q.x,p.z-q.z)<2)}
// People in motion keep off walls and furniture, and have a floor below.
const bare=assemble({plan:{...plan,solids:plan.solids.filter(s=>!s.r)},furnish(){}}).walk,company=onPlan(walk,movers(walk));
for(const act of ['walk','jog','skate','swim','treadmill','bike','row','lift','bench','shoot','climb','talk','sit'])assert(people.some(p=>p.act===act),act);
for(const {act,path,loop,level=0,width=.9,lanes=1} of people)if(path&&act!=='swim')for(let i=0;i<path.length-(loop?0:1);i++){
  const a=path[i],b=path[(i+1)%path.length],d=Math.hypot(b[0]-a[0],b[1]-a[1]);
  for(let t=0;t<=d;t+=.25)for(const side of loop?Array.from({length:lanes},(_,j)=>(j-(lanes-1)/2)*width):[-width/2,width/2]){
    const {x,z}=bare.point(a[0]+(b[0]-a[0])*t/d-(b[1]-a[1])/d*side,a[1]+(b[1]-a[1])*t/d+(b[0]-a[0])/d*side);
    const y=a[2]==null?bare.levels[level].y:bare.floor+a[2]+(b[2]-a[2])*t/d,h=bare.floorAt(x,z,y+.15);
    assert(Math.abs(h-y)<.35&&!bare.blocked(x,z,.18,h),`${act} at height ${(y-floor).toFixed(1)} runs into something at ${bare.inside(x,z).map(n=>n.toFixed(1))}`)
  }
}
// On a stair the path itself has the height, on the campus scale.
for(const m of company)if(m.path?.[0].length>2)for(const p of m.path)assert(p[2]>=floor&&p[2]<floor+LEVELS[3]+.1);
assert(people.reduce((n,p)=>n+(p.count??1),0)>130);assert.equal(staff(walk).length,counters.length);

// Hoops hang from the roof over the court, with their braces clear of the track.
const edge=courtWell.map(p=>p[1]),hung=gear.filter(o=>o.type==='hoop'&&o.level===2);assert.equal(hung.length,2);
for(const {items,top,reach} of hung)for(const [,v,yaw] of items){const end=v+(yaw?-reach:reach);assert(top>9&&end>Math.min(...edge)+.3&&end<Math.max(...edge)-.3,'a hoop brace on the track')}

for(const w of ways)assert(w.cuts>0,'a passage without a wall at '+w.u+' '+w.v);
for(const p of [room.spawn,...room.exits,...arrivals])assert(!room.blocked(p.x,p.z,.3,p.y),'blocked at '+(p.id||'the door'));
const named=Object.fromEntries(arrivals.map(p=>[p.id,room.areaAt(p.x,p.z,p.y)]));
for(const [id,name] of [['rink','Sub-Zero Ice Center'],['court-1','Courts 1 and 2'],['court-3','Courts 3 and 4'],['pool','Cove Pool'],
  ['gallery','Floor 2 gallery'],['halo','Halo'],['orbit','Orbit'],['turf','Turf'],['court-5','Courts 5 to 8'],['climbing','Mt. Mendota climbing wall']])
  assert.equal(named['bakke-'+id],name);
// One elevator stops at all four floors.
const lift=room.elevators.filter((e,i,all)=>all.findIndex(o=>o.y===e.y)===i);
assert.equal(lift.length,4);
for(const e of lift)assert.equal(elevatorStops(room,{...e,foot:e.y}).length,3);
for(const e of room.elevators)assert(!room.blocked(e.arrive.x,e.arrive.z,.3,e.arrive.y));

// The front door on the campus map: room to stand, and the building ahead.
const load=name=>gunzipSync(readFileSync(new URL('../public/world/'+name+'.gz',import.meta.url))),h=load('height');
const world=new Campus(JSON.parse(load('campus')),new Int16Array(h.buffer,h.byteOffset,h.byteLength/2)),light={solid:new T.ShaderMaterial(),u:{}};
new Terrace(new T.Scene(),world,light);new Street(new T.Scene(),world,light);
assert(!world.collide(door.x,door.z,.415));assert(Math.abs(world.floor(door.x,door.z)-floor)<.1);
assert(world.collide(door.x,door.z-2,.4),'no building ahead');
assert.equal(resolveDestination('bakke'),bakke);
// The card on the map says the door is open. Closed buildings bring their own 'Exterior stop'.
assert.equal(bakke.note,'The front door is open');
assert.doesNotMatch(readFileSync(new URL('../src/atlas.js',import.meta.url),'utf8'),/Exterior stop/);
assert.match(TEACHING[0].note,/Exterior stop$/);
const directory=new DirectoryIndex();
for(const query of ['bakke','ice rink','climbing','Shake Smart','Cove Pool','1976 Observatory Drive'])
  assert.equal(directory.search(query)[0]?.place.id,'bakke',query);
// Both gyms answer to these.
for(const query of ['gym','running track'])
  assert.deepEqual(directory.search(query).slice(0,2).map(hit=>hit.place.id).sort(),['bakke','nick'],query);

const file=readFileSync(new URL('../public/inside/bakke.bin',import.meta.url));
// The file is what a visitor waits for. What one sees at once has its own limit.
assert(file.length<7e5&&model.vertices<43e4,'keep it light: '+model.vertices);
const size=zones=>model.parts.filter(p=>zones.includes(p.zone)).reduce((n,p)=>n+p.idx.length/3,0);
assert(size(['lobby','hall','strength','second','third','fourth','stair','drum','outside'])<26e4,'the atrium shows too much');
decodeLight(model,gunzipSync(file));
console.log('Bakke passed · '+Object.keys(areas).length+' areas · '+chairs.length+' seats · '+people.reduce((n,p)=>n+(p.count??1),0)+' people · '+model.vertices+' vertices')
