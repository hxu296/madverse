// node tests/street-mcdonalds.mjs — McDonald's at Regent and Mills. Checks the
// doors, signs, heights, paving and detail levels. No browser required.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Campus} from '../src/geo.js';
import {Batch} from '../src/mesh.js';
import {Street} from '../src/street.js';
import {building} from '../src/architecture.js';
import {streetSpecs} from '../src/street-specs.js';
import {mcdonalds} from '../src/street-mcdonalds.js';
import {mcdonaldsId,pylon} from '../src/street-mcdonalds-site.js';
import {LETTERS} from '../src/landmark-surfaces.js';

const load=name=>gunzipSync(readFileSync(new URL('../public/world/'+name+'.gz',import.meta.url)));
const h=load('height');
const world=new Campus(JSON.parse(load('campus')),new Int16Array(h.buffer,h.byteOffset,h.length/2));
const [px,pz]=pylon;
assert.equal(world.collide(px,pz,.1),null,'the sign needs a free spot');
assert(!world.roadway(px,pz),'the sign stands in a road');
new Street(new T.Scene(),world,{u:{}});
assert.equal(world.collide(px,pz,.1),'furniture','the sign post is solid');

const b=world.buildings.find(b=>b[0]===mcdonaldsId);
assert.equal(b?.[1],"McDonald's");
assert.equal(streetSpecs.get(mcdonaldsId),mcdonalds.get(mcdonaldsId),'not registered');
const counts=[];
for(const lod of [0,1,2]){
  const m=new Batch();m.doors=[];
  building(m,b,world,lod);
  counts.push(m.idx.length/3);
  assert(m.pos.every(Number.isFinite)&&m.ns.every(Number.isFinite));
  let top=-Infinity;
  for(let i=0;i<m.pos.length;i+=3){
    const [x,y,z]=m.pos.slice(i,i+3);
    if(Math.hypot(x-px,z-pz)<1.6)continue;
    top=Math.max(top,y);
    // The canopy may reach over the walk, but not into the parking lot.
    assert(x>-383&&x<-360.3&&z>987&&z<1009.2,'leaves the lot at '+[x,z])
  }
  // The rooftop units are left out of the far model.
  assert(Math.abs(top-b[3]-(lod<2?6.1:5.42))<.02,'height '+(top-b[3]));
  assert.deepEqual(m.doors.map(d=>d.name).sort(),['',"McDonald's"]);
  for(const d of m.doors){
    const [X,Z]=d.name?[0,1]:[1,0];
    assert(d.facing[0]*X+d.facing[1]*Z>.95,'door on the wrong wall');
    for(let s=.5;s<4;s+=.25){
      const x=d.x+X*s,z=d.z+Z*s;
      assert.equal(world.collide(x,z,.3),null,'blocked door at '+[x,z]);
      assert(!world.onLawn(x,z),'grass at the door '+[x,z])
    }
    assert(Math.abs(world.floor(d.x+X,d.z+Z)-d.y)<.15,'door off the ground')
  }
  const letters=(X,Z)=>{
    let n=0;
    for(let i=0;i<m.tile.length;i++)if(m.tile[i]===LETTERS&&X*m.ns[3*i]+Z*m.ns[3*i+2]>.95)n++;
    return n/4
  };
  const pole=lod<2?'MCDONALDSMCRIBISBACK'.length:0;
  assert.equal(letters(1,0),pole);assert.equal(letters(-1,0),pole);
  assert.equal(letters(0,-1),lod<2?'DRIVETHRU'.length:0)
}
assert(counts[0]<1800&&counts[1]<counts[0]&&counts[2]<counts[1]&&counts[2]<240,'triangles '+counts);
console.log("McDonald's",counts.join(' / '),'triangles');
