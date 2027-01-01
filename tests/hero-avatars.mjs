import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as T from 'three';
import {parseHeroGLB,heroKeyForCharacter,selectHeroAsset,HERO_LOD_ENTER,HERO_LOD_EXIT} from '../src/hero-avatars.js';
import {Visitor} from '../src/life-visitor.js';
import {writeVisitor,visitorWGSL} from '../src/native-visitors.js';

const HERO_FILES=['hero-f','hero-m'];
const heroes=new Map();

for(const id of HERO_FILES){
  const raw=readFileSync(new URL(`../public/art/hero-avatars/${id}.glb`,import.meta.url));
  const parsed=parseHeroGLB(raw);
  assert.equal(parsed.id,id);
  assert.equal(parsed.hero,true);
  assert.equal(parsed.opacity,true);
  assert(parsed.albedoSlice.bytes.byteLength>100000,'albedo WebP missing');
  assert(parsed.surfaceSlice.bytes.byteLength>50000,'surface WebP missing');
  assert.equal(Buffer.from(parsed.albedoSlice.bytes.subarray(8,12)).toString('ascii'),'WEBP');
  assert.equal(Buffer.from(parsed.surfaceSlice.bytes.subarray(8,12)).toString('ascii'),'WEBP');

  const {joints,geometry}=parsed;
  assert(joints['R Thigh'][0]<0&&joints['L Thigh'][0]>0,'handedness');
  assert(joints.Head[1]>1.35&&joints.Head[1]<1.85,'head height');
  for(const side of ['L','R'])for(const bone of ['Thigh','Calf','Foot','Toe0','UpperArm','Forearm','Hand','Finger1','Finger2','Finger4']){
    assert(joints[`${side} ${bone}`]?.every(Number.isFinite),`missing joint ${side} ${bone}`);
  }

  const {position:p,normal:n,uv,region,jointIds:j,weights:w,mimic:m}=geometry.attributes;
  assert(p.count>12000&&p.count<65535,'hero vertex budget');
  assert(geometry.index.count/3>22000,'hero triangle fidelity');
  assert(geometry.index.array.every(idx=>idx<p.count),'valid index range');

  const regions=new Set();
  const usedJoints=new Set();
  let minY=Infinity,maxY=-Infinity,corneaVerts=0,clothSheenVerts=0,shoeVerts=0,skinVerts=0;
  for(let i=0;i<p.count;i++){
    const sum=w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i);
    assert(Math.abs(sum-1)<1e-3,`skin weights must sum to 1 (got ${sum})`);
    for(let k=0;k<4;k++)if(w.getComponent(i,k)>0)usedJoints.add(j.getComponent(i,k));
    const nLen=Math.hypot(n.getX(i),n.getY(i),n.getZ(i));
    assert(Math.abs(nLen-1)<.02,`normal length ${nLen}`);
    const y=p.getY(i);
    minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    const r=region.getX(i);
    regions.add(r);
    if(r===1&&m.getZ(i)>.99&&m.getW(i)>.99)corneaVerts++;
    if(r===0&&m.getY(i)>.4)clothSheenVerts++;
    if(r===0&&m.getZ(i)>.9)shoeVerts++;
    if(r===0&&m.getW(i)>.3&&m.getW(i)<.5)skinVerts++;
  }
  assert.equal(usedJoints.size,15,'all 15 rig channels used');
  assert.equal(regions.size,3,'body, head, and hair regions present');
  assert(Math.abs(minY)<.005,`feet grounded at y=0 (got ${minY})`);
  assert(maxY>1.58&&maxY<1.95,`realistic student height (${maxY})`);
  assert(corneaVerts>=400,`sculpted high-poly eyeballs (${corneaVerts})`);
  assert(clothSheenVerts>2000,`cloth sheen vertices (${clothSheenVerts})`);
  assert(shoeVerts>1000,`footwear vertices (${shoeVerts})`);
  assert(skinVerts>1000,`exposed hand skin vertices (${skinVerts})`);

  // Verify Visitor rig & material creation + writeVisitor hero flag (2)
  const mockActor={
    style:id==='hero-f'?3:7,
    character:id==='hero-f'?'f09':'m11',
    scale:1,
    idle:true,
    u:{
      alpha:{value:1},
      expression:{value:new T.Vector2(0,.2)},
      focus:{value:new T.Vector4(0,0,0,0)},
      motion:{value:new T.Vector4(0,0,0,0)}
    }
  };
  const visitor=new Visitor({...parsed,map:new T.Texture(),detail:new T.Texture()},mockActor);
  assert.equal(visitor.shader.defines.HERO_VISITOR,1,'HERO_VISITOR shader define set');
  const fakeRenderer={bones:0,skin:new Float32Array(1024)};
  const data=new Float32Array(64);
  assert.equal(writeVisitor(fakeRenderer,data,0,visitor.shader),true);
  assert.equal(data[26],2,'writeVisitor marks hero mode=2 in extra.z');
  visitor.shader.dispose();
  heroes.set(id,parsed);
  console.log(`OK ${id}: ${p.count} verts, ${geometry.index.count/3} tris, ${(raw.byteLength/1024).toFixed(0)} KB, height=${maxY.toFixed(3)}m`);
}

// Verify Two-Tier LOD routing & hysteresis around 18 m
const light={heroVisitors:heroes};
assert.equal(heroKeyForCharacter('f09'),'hero-f');
assert.equal(heroKeyForCharacter('f14'),'hero-f');
assert.equal(heroKeyForCharacter('m11'),'hero-m');
assert.equal(heroKeyForCharacter('m04'),'hero-m');
assert.equal(selectHeroAsset(light,'f09',HERO_LOD_ENTER-.5,false)?.id,'hero-f');
assert.equal(selectHeroAsset(light,'m11',HERO_LOD_ENTER-.5,false)?.id,'hero-m');
assert.equal(selectHeroAsset(light,'f09',18.0,false),null,'does not promote inside hysteresis band');
assert.equal(selectHeroAsset(light,'f09',18.0,true)?.id,'hero-f','holds hero inside hysteresis band');
assert.equal(selectHeroAsset(light,'f09',HERO_LOD_EXIT+.5,true),null,'demotes to Rocketbox beyond 18.6 m');
assert.equal(selectHeroAsset({},'f09',2.0,false),null,'graceful fallback when hero tier unloaded');

// Verify Cinema WGSL shader exports all 4 shading lobes
for(const token of ['visitorCinemaShade','visitorCharlieD','visitorGGX','sssTerminator','causticN','lobeTRT']){
  assert(visitorWGSL.includes(token),`Missing WGSL cinema token: ${token}`);
}
console.log('All hero avatar geometry, rig, LOD hysteresis, and Cinema shader checks passed.');
