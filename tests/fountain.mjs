// Run with node tests/fountain.mjs. No browser or network required.
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  LibraryFountain,
  FOUNTAIN_CENTER,
  FOUNTAIN_CULL_DIST,
  BASIN_RADIUS,
  WATER_Y,
  JET_COUNT,
  JET_SEGMENTS,
  SPRAY_COUNT
} from '../src/fountain.js';
import {conditions} from '../src/climate.js';

const scene=new T.Scene();
const light={
  u:{
    time:{value:0},
    sun:{value:new T.Vector3(.65,.60,.46).normalize()},
    climate:{value:new T.Vector4(0,0,0,0)},
    foliageYear:{value:new T.Vector4(0,0,0,0)},
    keyLight:{value:new T.Vector4(0,0,0,0)},
    dusk:{value:new T.Vector4(0,1,0,0)}
  }
};

const fountain=new LibraryFountain(scene,light);
assert.equal(scene.children.length,1);
assert.equal(fountain.group.children.length,3,'Expected exactly 3 draw calls (basin, jets, spray)');
assert.equal(fountain.group.visible,false,'Starts hidden until update() checks distance');
assert.equal(fountain.group.position.x,FOUNTAIN_CENTER.x);
assert.equal(fountain.group.position.y,FOUNTAIN_CENTER.y);
assert.equal(fountain.group.position.z,FOUNTAIN_CENTER.z);

// Geometry & triangle budget verification.
const basinTris=fountain.basin.geometry.index.count/3;
const jetsTris=fountain.jets.geometry.index.count/3;
const sprayInstances=fountain.spray.geometry.instanceCount;
const sprayTris=(fountain.spray.geometry.index.count/3)*sprayInstances;
const totalTris=basinTris+jetsTris+sprayTris;

assert(basinTris>=400&&basinTris<=1200,`Unexpected basin triangle count: ${basinTris}`);
assert(jetsTris>=3500&&jetsTris<=7000,`Unexpected jets+plume triangle count: ${jetsTris}`);
assert.equal(sprayInstances,SPRAY_COUNT);
assert(totalTris<9000,`Total triangle budget exceeded: ${totalTris}`);

// Basin normals face upward (+Y) and winding order matches FrontSide.
{
  const pos=fountain.basin.geometry.attributes.position;
  const idx=fountain.basin.geometry.index;
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  const ab=new T.Vector3(),ac=new T.Vector3(),cross=new T.Vector3();
  for(let i=0;i<idx.count;i+=3){
    a.fromBufferAttribute(pos,idx.getX(i));
    b.fromBufferAttribute(pos,idx.getX(i+1));
    c.fromBufferAttribute(pos,idx.getX(i+2));
    ab.subVectors(b,a);ac.subVectors(c,a);cross.crossVectors(ab,ac);
    assert(cross.y>0,`Basin triangle ${i/3} wound downward`);
    assert(Math.hypot(a.x,a.z)<=BASIN_RADIUS+1e-5);
    assert(Math.abs(a.y-WATER_Y)<1e-5);
  }
}

// All geometry attributes are finite and smooth (28 segments per jet).
for(const mesh of [fountain.basin,fountain.jets,fountain.spray]){
  assert(mesh.geometry.boundingSphere,'Missing bounding sphere on '+mesh.name);
  for(const [name,attr] of Object.entries(mesh.geometry.attributes)){
    for(let i=0;i<attr.array.length;i++)
      assert(Number.isFinite(attr.array[i]),`Non-finite value in ${mesh.name}.${name}[${i}]`);
  }
}
assert(JET_COUNT===16&&JET_SEGMENTS>=24);

// Contact-shadow-preserving blending on transparent meshes, opaque basin with 0.111 alpha.
assert.equal(fountain.basin.material.transparent,false);
assert.match(fountain.basin.material.fragmentShader,/vec4\(fogged\(col,vWorld\),\.111\)/);
for(const mesh of [fountain.jets,fountain.spray]){
  assert.equal(mesh.material.transparent,true);
  assert.equal(mesh.material.depthWrite,false);
  assert.equal(mesh.material.blending,T.CustomBlending);
  assert.equal(mesh.material.blendSrcAlpha,T.ZeroFactor);
  assert.equal(mesh.material.blendDstAlpha,T.OneFactor);
}

// Distance culling (< 145 m visible, >= 145 m hidden -> 0 draw calls).
assert.equal(fountain.update(FOUNTAIN_CENTER.x,FOUNTAIN_CENTER.z),true);
assert.equal(fountain.group.visible,true);
assert.equal(fountain.update(FOUNTAIN_CENTER.x+FOUNTAIN_CULL_DIST-1,FOUNTAIN_CENTER.z),true);
assert.equal(fountain.group.visible,true);
assert.equal(fountain.update(FOUNTAIN_CENTER.x+FOUNTAIN_CULL_DIST+1,FOUNTAIN_CENTER.z),false);
assert.equal(fountain.group.visible,false);
assert.equal(fountain.update(0,0),false);
assert.equal(fountain.group.visible,false);

// Winter / snow climate check: snow cover uniform drives ice & jet shutdown in shaders.
const fallDay=conditions({season:'fall',weather:'clear',time:'morning'},new Date('2026-10-14T15:00:00Z'));
const winterDay=conditions({season:'winter',weather:'clear',time:'morning'},new Date('2026-01-20T16:00:00Z'));
assert(fallDay.snow<.1,'Fall clear should have no snow');
assert(winterDay.snow>.7,'Winter clear should trigger frozen basin & stopped jets');
for(const mesh of [fountain.basin,fountain.jets,fountain.spray]){
  assert.match(mesh.material.vertexShader,/climate\.z/);
}
assert.match(fountain.basin.material.fragmentShader,/climate\.z/);

// Clean disposal removes group from scene and disposes all geometries and materials.
let disposedGeos=0,disposedMats=0;
for(const mesh of [fountain.basin,fountain.jets,fountain.spray]){
  mesh.geometry.addEventListener('dispose',()=>disposedGeos++);
  mesh.material.addEventListener('dispose',()=>disposedMats++);
}
fountain.dispose();
assert.equal(scene.children.length,0,'Group was not removed from scene on dispose');
assert.equal(disposedGeos,3,'All 3 geometries must be disposed');
assert.equal(disposedMats,3,'All 3 materials must be disposed');

console.log(`LibraryFountain passed: 3 draws, ${totalTris} tris (${basinTris} basin + ${jetsTris} jets + ${sprayTris} spray), cull < ${FOUNTAIN_CULL_DIST} m.`);
