// Run with node tests/nick-inside.mjs. The Nick from the street door to the
// track: every open room on foot, stairs, seats, people, the elevator, links,
// map, light and badminton.
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {INDOORS,clearWalk,elevatorStops,entrance,findSite,nearestDoor,stepOut,validateInterior} from '../src/indoor-sites.js';
import {stepHeight} from '../src/indoor-level.js';
import {IndoorMap} from '../src/indoor-map.js';
import {arrivals,court7,floor,heights,inside,street} from '../src/nick-site.js';
import {company,furnish,plan} from '../src/nick-room.js';
import {people} from '../src/nick-gear.js';
import {besideChair,freeChairs} from '../src/indoor-chair.js';
import {assemble} from '../src/venue-build.js';
import {decodeLight} from '../src/venue-light.js';
import {seatSide} from '../src/venue-visit.js';
import {Player} from '../src/player.js';
import {Campus} from '../src/geo.js';

const site=INDOORS.find(s=>s.slug==='nick'),model=assemble({plan,furnish}),{walk}=model;
const room=validateInterior({...site,...walk.visit()});
assert.equal(site.id,6);assert(INDOORS.every(s=>s===site||s.id!==6));
assert.deepEqual(walk.levels.map(l=>l.y),heights.map(y=>floor+y));

// Walk through the building in steps of .1 m. Nothing but stairs and ramps
// joins the floors, so this finds a closed door as well as a missing step.
const GRID=.4,seen=new Map(),queue=[],areas=new Map();
const key=(i,j,y)=>i+' '+j+' '+Math.round(y*2);
function visit(i,j,y){
  for(const d of [-1,0,1])if(seen.has(i+' '+j+' '+(Math.round(y*2)+d)))return;
  const q=[i,j,y];seen.set(key(i,j,y),q);queue.push(q)
}
const ground=(x,z)=>[room.spawn.x+x*GRID,room.spawn.z+z*GRID];
visit(0,0,room.spawn.y);
for(let n=0;n<queue.length;n++){
  const [i,j,y]=queue[n],[x,z]=ground(i,j);
  const area=room.areaAt(x,z,y);areas.set(area,(areas.get(area)||0)+GRID*GRID);
  const [u,v]=walk.inside(x,z);
  assert(u>-4&&u<122&&v>-1&&v<62,'left the building at '+[u,v,y]);
  for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
    let h=y;
    for(let k=1;k<=4&&h!==null;k++)h=stepHeight(room,x+a*.1*k,z+b*.1*k,.224,h);
    if(h!==null)visit(i+a,j+b,h)
  }
}
if(process.env.SHOW)console.log([...areas].map(([n,m])=>n+' '+Math.round(m)).join('\n'));
const reached=p=>queue.some(([i,j,y])=>{const [x,z]=ground(i,j);return Math.hypot(x-p.x,z-p.z)<.6&&Math.abs(y-p.y)<.3});
for(const p of [...arrivals.map(a=>({name:a.id,...a})),...room.elevators.map(e=>({name:e.label,...e.arrive})),{name:'Court 7',...court7}]){
  assert(!room.blocked(p.x,p.z,.3,p.y),p.name+' is blocked');
  assert(Math.abs(room.floorAt(p.x,p.z,p.y)-p.y)<.01,p.name+' is not on the floor');
  assert(reached(p),'no way on foot to '+p.name)
}
// Free floor between the equipment.
for(const [name,least] of Object.entries({Lobby:120,'Level 1 fitness':350,'Power House':250,'Revolution Studio':40,'Courts 1 and 2':700,'Pool stands':100,
  'Level 2 fitness':400,'Momentum Studio':80,'Level 3 fitness':600,Turf:80,'Courts 3 to 6':1500,'Courts 7 and 8':700,'Spark Studio':80,'Balance Studio':80,
  'Level 4 track':800,'Racquetball, west':50,'Racquetball, east':50,'Elevation Studio':80,'Sprint ramp':15}))assert(areas.get(name)>least,name+': '+Math.round(areas.get(name)||0)+' m²');

// Nothing under the building: every step keeps to the floors and stairs.
const lowest=Math.min(...walk.levels.map(l=>l.y));
for(const [i,j,y] of queue)assert(y>=lowest-.01&&Math.abs(room.floorAt(...ground(i,j),y)-y)<.3,'a hole in the floor at '+[...walk.inside(...ground(i,j)),y,room.floorAt(...ground(i,j),y)]);
// Each flight of stairs and the sprint ramp, down and up again.
const climb=(from,to,least)=>{
  const at=([u,v,y])=>({...walk.point(u,v),y:floor+y}),a=at(from),b=at(to);
  for(const [p,q] of [[a,b],[b,a]]){
    const n=Math.ceil(Math.hypot(q.x-p.x,q.z-p.z)/.05);let y=p.y;
    for(let i=1;i<=n&&y!==null;i++)y=stepHeight(room,p.x+(q.x-p.x)*i/n,p.z+(q.z-p.z)*i/n,.224,y);
    assert(y!==null&&Math.abs(y-q.y)<.05,`stairs at ${from} to ${to}: ${y}`)
  }
  assert(Math.abs(a.y-b.y)>least)
};
const [LL,,L2,L3,L4]=heights;
for(const [low,high,up,down,turn] of [[LL,0,15.8,19.3,-1.238],[0,L2,17,17,2.832],[L2,L3,17,17,L2+2.832],[L3,L4,17,17,L3+2.832]]){
  climb([32.94,up,low],[32.94,22.9,turn],1);climb([35.73,22.9,turn],[35.73,down,high],1)
}
climb([11.9,5.2,L3],[37.2,3.1,L4],4);

// A visitor can sit down on every free seat, and everyone in view has room.
const guests=company(walk);Object.assign(room,guests,{beside:seatSide(walk)});
const free=freeChairs(room),spots=queue.map(([i,j,y])=>{const [x,z]=ground(i,j);return {x,z,foot:y}});
assert.equal(free.length,guests.seats.length,'a seat stands in something');assert(free.length>90,free.length+' seats');
for(const chair of free)assert(spots.some(p=>Math.hypot(p.x-chair.x,p.z-chair.z)<1.5&&besideChair(room,p,chair)),'no way to the seat at '+walk.inside(chair.x,chair.z).map(n=>n.toFixed(1)));
assert(guests.movers.length>120&&guests.staff.length===3);
for(const act of ['swim','jog','walk','sit','talk','punch','rally','bike','lift','bench','row'])assert(people.some(p=>p.act===act),act);
// Walkers and runners keep off furniture: everything solid but themselves.
const bare=assemble({plan:{...plan,solids:plan.solids.filter(s=>!s.r)},furnish(){}}).walk;
for(const {act,path,loop,level=0,width=.9,lanes=1} of people)if(path&&act!=='swim')for(let i=0;i<path.length-(loop?0:1);i++){
  const a=path[i],b=path[(i+1)%path.length],d=Math.hypot(b[0]-a[0],b[1]-a[1]);
  for(let t=0;t<=d;t+=.25)for(const side of loop?Array.from({length:lanes},(_,j)=>(j-(lanes-1)/2)*width):[-width/2,width/2]){
    const {x,z}=bare.point(a[0]+(b[0]-a[0])*t/d-(b[1]-a[1])/d*side,a[1]+(b[1]-a[1])*t/d+(b[0]-a[0])/d*side),y=bare.levels[level].y;
    assert(!bare.blocked(x,z,.2,bare.floorAt(x,z,y+.1)),`${act} on level ${level} runs into something at ${bare.inside(x,z).map(n=>n.toFixed(1))}`)
  }
}

// The street lies lower than Level 1, and so does the lobby at its doors.
const s={mode:'walk'},player=new Player({},s,{step(){}},()=>{});
assert(player.enter(room,room.spawn));assert.equal(s.foot,floor+street);

// The doors: in from West Dayton Street and back out to the same place.
const door=site.entries[0];
assert.equal(entrance({x:door.x,z:door.z,mode:'walk'}).site.id,6);
assert(!entrance({x:94,z:683.3,mode:'walk'}),'badminton alone at its stop on the map');
assert.equal(nearestDoor(room.exits,room.spawn,4),0);
const out=stepOut(site,0);assert(Math.hypot(out.x-door.x,out.z-door.z)<3);
// From each pair of doors up to the glass, which stands in a recess. The way in
// stays on offer, and the ground is as high as the lobby behind it.
const world=name=>gunzipSync(readFileSync(new URL(`../public/world/${name}.gz`,import.meta.url))),rise=world('height');
const campus=new Campus(JSON.parse(world('campus')),new Int16Array(rise.buffer,rise.byteOffset,rise.byteLength/2),new Uint8Array(world('backdrop')));
assert.equal(site.entries.length,2);
site.entries.forEach((door,i)=>{
  const a=door.yaw*Math.PI/180;let d=0;
  for(;d<3;d+=.05){
    const p={x:door.x+d*Math.sin(a),z:door.z-d*Math.cos(a),mode:'walk'};p.foot=campus.floor(p.x,p.z);
    if(campus.collide(p.x,p.z,.4))break;
    assert.equal(entrance(p)?.i,i,`no way in ${d.toFixed(2)} m past door ${i}`);assert(Math.abs(p.foot-floor-street)<.25)
  }
  assert(d>.9&&d<1.7,'door '+i+' stands '+d.toFixed(2)+' m from the wall');
  assert.equal(nearestDoor(room.exits,walk.pose([2.2,6][i],6.2,0,0,1,street)),i)
});
// The wall beside the lobby windows has a face on either side.
const faces=new Set;
for(const {xyz:X,idx:I} of model.parts)for(let i=0;i<I.length;i+=3){
  const [a,b,c]=[0,1,2].map(k=>[0,1,2].map(j=>X[3*I[i+k]+j]));
  if([a,b,c].every(p=>Math.abs(p[0]-37.7)<.15&&p[1]>-.1&&p[1]<4&&p[2]>4.7&&p[2]<7.2))faces.add(Math.sign((b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1])))
}
assert(faces.has(1)&&faces.has(-1),'one sees through the wall at the lobby windows');
assert.equal(findSite('nick','track').arrival.id,'track');assert.equal(findSite('nick').slug,'nick');
assert.equal(site.play.id,'badminton');assert.equal(room.areaAt(court7.x,court7.z,court7.y),'Courts 7 and 8');
// The edge of a hall has the name of its courts too.
for(const [u,v] of [[60,25.6],[119.5,41],[101,56]]){const p=walk.pose(u,v,0,0,3);assert.equal(room.areaAt(p.x,p.z,p.y),'Courts 3 to 6')}
// The elevator stops at all five floors.
for(const e of room.elevators)assert(elevatorStops(room,{...e,foot:e.y}).length===4,e.label);
const map=new IndoorMap(room);
assert.deepEqual(heights.map(y=>map.levels[map.level(floor+y)].mark??map.levels[map.level(floor+y)].name).length,5);
assert(!clearWalk(room,walk.pose(60,12,0,0,1),walk.pose(60,20,0,0,1)),'glass between fitness and pool');

// The baked light belongs to this plan and stays small.
const file=new URL('../public/inside/nick.bin',import.meta.url);
assert(statSync(file).size<700e3);assert(model.vertices<450e3,model.vertices+' vertices');
// What a view may draw at most: the largest halls one can see together.
const size=zones=>model.parts.filter(p=>zones.includes(p.zone)).reduce((n,p)=>n+p.idx.length/3,0);
assert(size(['lobby','hall','fitness','cardio','pool','stair','courts1','elevation','power'])<330e3);
decodeLight(model,gunzipSync(readFileSync(file)));
console.log('The Nick passed ·',Math.round([...areas.values()].reduce((a,b)=>a+b)),'m² on foot ·',free.length,'seats ·',people.reduce((n,p)=>n+(p.count??1),0),'people ·',model.vertices,'vertices')
