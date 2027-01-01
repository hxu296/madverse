// Verify Alumni Park Welcome Plaza fountain, limestone planters & steps,
// signage & Wisconsin Idea exhibits, building clearance, walkable corridors,
// winter/reduced-motion spray handling, and WebGPU material classification.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {Campus} from '../src/geo.js';
import {hagenah} from '../src/hagenah-site.js';
import {BLEACHERS} from '../src/landmark-bleachers.js';
import {GARDEN_POND} from '../src/landmark-surfaces.js';
import {lawnEdges} from '../src/lawn-ground.js';
import {createSpray} from '../src/hagenah-water.js';
import {classify} from '../src/native-surface.js';
import {AlumniPark,ALUMNI_SIGN_TILE,ALUMNI_GLOW_TILE} from '../src/alumni-park.js';
import {
  ALUMNI_CENTER,welcomeFountain,welcomeStairs,ALUMNI_PLANTERS,
  ALUMNI_KIOSK,ALUMNI_PYLONS,ALUMNI_LANTERN,ALUMNI_ONE_PLACE,ALUMNI_BENCHES,
  stairWorld
} from '../src/alumni-park-site.js';

const read=id=>gunzipSync(readFileSync(new URL('../public/world/'+id+'.gz',import.meta.url)));
const raw=read('height');
const w=new Campus(JSON.parse(read('campus')),new Int16Array(raw.buffer,raw.byteOffset,raw.length/2));

// 1. Tile IDs must never collide with existing special tiles.
for(const tile of [welcomeFountain.tile,ALUMNI_SIGN_TILE,ALUMNI_GLOW_TILE]){
  assert.notEqual(tile,hagenah.tile);
  assert.notEqual(tile,BLEACHERS);
  assert.notEqual(tile,GARDEN_POND);
}
assert.equal(new Set([welcomeFountain.tile,ALUMNI_SIGN_TILE,ALUMNI_GLOW_TILE]).size,3);

// 2. Welcome Plaza fountain placement, level plaza grade, lawn exclusion & collision.
const {x:fx,z:fz,y:fy,apron,radius}=welcomeFountain;
assert.equal(w.collide(fx,fz,.01),'fountain');
for(let i=0;i<64;i++){
  const a=i*Math.PI/32;
  for(const r of [0,1.2,radius,apron-.02]){
    const X=fx+r*Math.cos(a),Z=fz+r*Math.sin(a);
    assert(Math.abs(w.altitude(X,Z)-fy)<.035,'Uneven plaza under fountain at '+[X,Z]);
    assert.equal(w.onLawn(X,Z),false,'Lawn should not grow inside fountain apron');
    assert(lawnEdges(w,Math.floor(X/4)*4,Math.floor(Z/4)*4,4).space(X,Z)<.09)
  }
}
// Plaza promenade around the fountain remains fully walkable.
for(const [X,Z] of [[fx,fz+apron+.9],[fx,fz-apron-1.2],[fx-apron-1.1,fz],[fx+apron+1.2,fz]]){
  assert.equal(w.collide(X,Z,.32),null,'Plaza blocked near fountain at '+[X,Z]);
}

// 3. Zero overlap with Memorial Union (x <= 68.1) or Red Gym (x >= 103.8).
const mu=w.buildings.find(b=>b[0]===-19355831);
const rg=w.buildings.find(b=>b[0]===37804098);
assert(mu&&rg);
let muMaxX=-Infinity,rgMinX=Infinity;
for(let i=0;i<mu[6][0].length;i+=2)muMaxX=Math.max(muMaxX,mu[6][0][i]);
for(let i=0;i<rg[6][0].length;i+=2)rgMinX=Math.min(rgMinX,rg[6][0][i]);

const scene=new T.Scene();
const light={
  solid:new T.ShaderMaterial(),
  u:{climate:{value:new T.Vector4(0,0,0,0)},foliageYear:{value:new T.Vector4(0,0,0,0)}}
};
const park=new AlumniPark(scene,w,light);
assert.equal(park.root.children.length,2,'Keep Alumni Park to 2 static meshes');

const box=new T.Box3();
for(const mesh of [park.solidMesh,park.signMesh]){
  const g=mesh.geometry;
  const pos=g.attributes.position,ns=g.attributes.normal;
  assert(pos.count>0&&g.index.count>0);
  assert(pos.array.every(Number.isFinite),'Finite positions in '+mesh.name);
  assert(ns.array.every(Number.isFinite),'Finite normals in '+mesh.name);
  assert(g.index.array.every(i=>i>=0&&i<pos.count),'Valid indices in '+mesh.name);
  g.computeBoundingBox();
  box.union(g.boundingBox);
}
assert(box.min.x>muMaxX+1.2,`Alumni Park (${box.min.x.toFixed(2)}) overlaps Memorial Union (${muMaxX.toFixed(2)})`);
assert(box.max.x<rgMinX-9.0,`Alumni Park (${box.max.x.toFixed(2)}) overlaps Red Gym (${rgMinX.toFixed(2)})`);

// Keep geometry budget tight (< 12,000 triangles total across both meshes).
const solidTris=park.solidMesh.geometry.index.count/3;
const signTris=park.signMesh.geometry.index.count/3;
assert(solidTris<10500&&signTris<800,`Triangle budget exceeded: solid=${solidTris}, sign=${signTris}`);

// Verify fountain water tiles (-58) and signage/exhibit tiles (-59, -60) are present.
const solidTiles=new Set(park.solidMesh.geometry.attributes.tile.array);
const signTiles=new Set(park.signMesh.geometry.attributes.tile.array);
assert(solidTiles.has(welcomeFountain.tile),'Missing Welcome Plaza fountain water tile');
assert(signTiles.has(ALUMNI_SIGN_TILE),'Missing Alumni Park signage tile');
assert(signTiles.has(ALUMNI_GLOW_TILE),'Missing Alumni Park illuminated exhibit tile');

// 4. Walkable paths: entrance steps, west accessibility ramp, and Alumni Way spine stay open.
for(let i=0;i<=24;i++){
  const u=welcomeStairs.start+(welcomeStairs.end-welcomeStairs.start)*i/24;
  for(const v of [-.9,0,.9]){
    const [X,Z]=stairWorld(u,v);
    assert.equal(w.collide(X,Z,.32),null,'Entrance steps blocked at '+[u,v]);
    const y=w.floor(X,Z);
    assert(y>=welcomeStairs.low-.08&&y<=welcomeStairs.high+.08,'Unexpected stair floor '+y);
  }
}
// West accessibility ramp stays open from Langdon St past One Alumni Place.
for(const [X,Z] of [[69.5,107.8],[69.5,104.5],[69.5,101.2],[69.6,97.5]]){
  assert.equal(w.collide(X,Z,.32),null,'West ramp blocked at '+[X,Z]);
}
// Alumni Way spine stays clear all the way from stairs to Progress Point.
for(const [X,Z] of [[79.5,99.0],[81.5,91.5],[83.7,83.5],[86.6,72.0],[89.4,62.0],[92.5,50.5]]){
  assert.equal(w.collide(X,Z,.35),null,'Alumni Way blocked at '+[X,Z]);
}
// Raised planters and landmarks have solid collision.
for(const p of ALUMNI_PLANTERS){
  const cx=p.corners.reduce((s,c)=>s+c[0],0)/4;
  const cz=p.corners.reduce((s,c)=>s+c[1],0)/4;
  assert.ok(w.collide(cx,cz,.2),'Planter should collide: '+p.id);
}
for(const p of [ALUMNI_KIOSK,ALUMNI_LANTERN,ALUMNI_ONE_PLACE,...ALUMNI_PYLONS]){
  assert.equal(w.collide(p.x,p.z,.05),'monument','Landmark missing collision');
}
for(const b of ALUMNI_BENCHES)assert.equal(w.collide(b.x,b.z,.05),'bench');

// 5. Distance culling & WebGPU NativeRenderer classification.
assert.equal(park.update(ALUMNI_CENTER.x,ALUMNI_CENTER.z),true);
assert.equal(park.root.visible,true);
assert.equal(park.update(ALUMNI_CENTER.x+300,ALUMNI_CENTER.z),false);
assert.equal(park.root.visible,false);
assert.equal(park.update(fx,fz),true);

const solidClass=classify(park.solidMesh.material,park.solidMesh.geometry,park.solidMesh);
const signClass=classify(park.signMesh.material,park.signMesh.geometry,park.signMesh);
assert.equal(solidClass.kind,0);
assert.equal(solidClass.skip,undefined);
assert.equal(signClass.kind,13);
assert.equal(signClass.skip,undefined);

// 6. Welcome Plaza GPU spray: active in clear weather, frozen on reduced-motion,
//    disabled cleanly in winter / snow, and culled at distance.
const camera=new T.PerspectiveCamera();
const spray=createSpray(scene,light);
const alumniSpray=spray.alumniPoints;
assert.equal(scene.getObjectByName('Alumni Park fountain spray'),alumniSpray);
camera.position.set(fx,4.5,fz+5);
spray.update(camera,6.5,720,false);
assert.equal(alumniSpray.visible,true);
assert.equal(alumniSpray.geometry.drawRange.count,1400);
assert.equal(alumniSpray.material.uniforms.t.value,6.5);
assert.ok(alumniSpray.material.uniforms.plantWind.value.length()>0);

// Reduced motion freezes time and wind cleanly.
spray.update(camera,9.2,720,true);
assert.equal(alumniSpray.visible,true);
assert.equal(alumniSpray.material.uniforms.t.value,0);
assert.equal(alumniSpray.material.uniforms.plantWind.value.length(),0);

// Winter snow / bare-winter season shuts fountain spray off cleanly.
light.u.climate.value.z=.35;
spray.update(camera,10,720,false);
assert.equal(alumniSpray.visible,false,'Spray must turn off in snow');
light.u.climate.value.z=0;
light.u.foliageYear.value.x=.8;
spray.update(camera,10,720,false);
assert.equal(alumniSpray.visible,false,'Spray must turn off in winter');

// Restores in fall/summer and culls beyond range.
light.u.foliageYear.value.x=0;
camera.position.set(fx,4.5,fz+95);
spray.update(camera,11,720,false);
assert.equal(alumniSpray.visible,false,'Spray must cull when distant');

console.log('Alumni Park verified:',{
  solidTris,signTris,
  boundsX:[+box.min.x.toFixed(2),+box.max.x.toFixed(2)],
  boundsZ:[+box.min.z.toFixed(2),+box.max.z.toFixed(2)],
  muMaxX:+muMaxX.toFixed(2),rgMinX:+rgMinX.toFixed(2)
});
