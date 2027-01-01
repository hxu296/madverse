import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  parseHeroGLB,
  heroKeyForCharacter,
  heroPalette,
  selectHeroAsset,
  HERO_LOD_ENTER,
  HERO_LOD_EXIT
} from '../src/hero-avatars.js';
import {CHARACTERS} from '../src/characters.js';
import {Visitor} from '../src/life-visitor.js';
import {People} from '../src/people.js';
import {Company} from '../src/room-avatars.js';
import {writeVisitor,visitorWGSL} from '../src/native-visitors.js';
import {sourceManifest} from '../scripts/package.mjs';

const HERO_FILES=['hero-f','hero-m','m04'];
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
  assert(p.count>10000&&p.count<65535,'hero vertex budget');
  assert(geometry.index.count/3>22000,'hero triangle fidelity');
  assert(geometry.index.array.every(idx=>idx<p.count),'valid index range');

  const regions=new Set();
  const usedJoints=new Set();
  let minY=Infinity,maxY=-Infinity,faceVerts=0,hairVerts=0,clothSheenVerts=0,shoeVerts=0,skinVerts=0;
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
    if(r===1)faceVerts++;
    if(r===2)hairVerts++;
    if(r===0&&m.getY(i)>.4)clothSheenVerts++;
    if(r===0&&m.getZ(i)>.9)shoeVerts++;
    if(r===0&&m.getW(i)>.3&&m.getW(i)<.5)skinVerts++;
  }
  assert.equal(usedJoints.size,15,'all 15 rig channels used');
  assert.equal(regions.size,3,'body, head, and hair regions present');
  assert(Math.abs(minY)<.005,`feet grounded at y=0 (got ${minY})`);
  assert(maxY>1.58&&maxY<1.95,`realistic student height (${maxY})`);
  assert(faceVerts>=400,`face vertices (${faceVerts})`);
  assert(hairVerts>=400,`hair vertices (${hairVerts})`);
  assert(clothSheenVerts>2000,`cloth sheen vertices (${clothSheenVerts})`);
  assert(shoeVerts>500,`footwear vertices (${shoeVerts})`);
  assert(skinVerts>400,`exposed hand/neck skin vertices (${skinVerts})`);

  // Verify Visitor rig & material creation + writeVisitor hero flag (2) + per-character tint uniforms
  const charId=id==='hero-f'?'f09':'m11';
  const mockActor={
    style:id==='hero-f'?3:7,
    character:charId,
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
  const pal=heroPalette(charId);
  assert.deepEqual(visitor.shader.uniforms.heroUpper.value.toArray().map(v=>+v.toFixed(3)),pal.upper.map(v=>+v.toFixed(3)));
  assert.deepEqual(visitor.shader.uniforms.heroHair.value.toArray().map(v=>+v.toFixed(3)),pal.hair.map(v=>+v.toFixed(3)));
  assert.deepEqual(visitor.shader.uniforms.heroSkin.value.toArray().map(v=>+v.toFixed(3)),pal.skin.map(v=>+v.toFixed(3)));
  const fakeRenderer={bones:0,skin:new Float32Array(1024)};
  const data=new Float32Array(64);
  assert.equal(writeVisitor(fakeRenderer,data,0,visitor.shader),true);
  assert.equal(data[26],2,'writeVisitor marks hero mode=2 in extra.z');
  assert(Math.abs(fakeRenderer.skin[0]-pal.upper[0])<1e-5,'writeVisitor encodes heroUpper in slot 0');
  assert(Math.abs(fakeRenderer.skin[28]-pal.skin[0])<1e-5,'writeVisitor encodes heroSkin in slot+1[3]');
  visitor.shader.dispose();
  heroes.set(id,{...parsed,map:new T.Texture(),detail:new T.Texture()});
  console.log(`OK ${id}: ${p.count} verts, ${geometry.index.count/3} tris, ${(raw.byteLength/1024).toFixed(0)} KB, height=${maxY.toFixed(3)}m`);
}

// (a) Verify offline packaging: .glb MIME registration in standalone.mjs and public manifest inclusion in package.mjs
const standaloneSrc=readFileSync(new URL('../scripts/standalone.mjs',import.meta.url),'utf8');
assert(standaloneSrc.includes("'.glb':'model/gltf-binary'"),'standalone.mjs must register .glb MIME type');
const manifest=sourceManifest();
assert(manifest.includes('public/art/hero-avatars/hero-f.glb'),'sourceManifest must include hero-f.glb');
assert(manifest.includes('public/art/hero-avatars/hero-m.glb'),'sourceManifest must include hero-m.glb');
for(const [character,nearKey] of Object.entries({f14:'hero-f',m04:'m04',m16:'hero-m'})){
  const path=`public/art/hero-avatars/${character}-low.glb`;
  assert(manifest.includes(path),`${character} crowd model must work offline`);
  const low=parseHeroGLB(readFileSync(new URL('../'+path,import.meta.url)));
  assert.deepEqual(low.joints,heroes.get(nearKey).joints,`${character} uses the same bind points in both levels`);
  assert(low.triangles>1500&&low.triangles<=2700,`${character} crowd triangle budget`);
  assert(low.byteLength<200*1024,`${character} crowd download budget`);
}

// (b) Verify distinct per-character hero tint palettes across all CHARACTERS
const seenProfiles=new Set();
for(const ch of CHARACTERS){
  const pal=heroPalette(ch.id);
  const sig=[heroKeyForCharacter(ch.id),...pal.upper,...pal.lower,...pal.hair,...pal.skin].map(v=>typeof v==='number'?v.toFixed(2):v).join(',');
  assert(!seenProfiles.has(sig),`duplicate hero palette for ${ch.id}`);
  seenProfiles.add(sig);
}
assert.equal(seenProfiles.size,CHARACTERS.length,'every character in CHARACTERS has a distinct hero palette');

// (c) Verify Two-Tier LOD routing & hysteresis around 18 m
const lightBase={heroVisitors:heroes};
assert.equal(heroKeyForCharacter('f09'),'hero-f');
assert.equal(heroKeyForCharacter('f14'),'hero-f');
assert.equal(heroKeyForCharacter('m11'),'hero-m');
assert.equal(heroKeyForCharacter('m04'),'m04');
assert.equal(selectHeroAsset(lightBase,'m04',5)?.id,'m04');
assert.equal(selectHeroAsset(lightBase,'f09',HERO_LOD_ENTER-.5,false)?.id,'hero-f');
assert.equal(selectHeroAsset(lightBase,'m11',HERO_LOD_ENTER-.5,false)?.id,'hero-m');
assert.equal(selectHeroAsset(lightBase,'f09',18.0,false),null,'does not promote inside hysteresis band');
assert.equal(selectHeroAsset(lightBase,'f09',18.0,true)?.id,'hero-f','holds hero inside hysteresis band');
assert.equal(selectHeroAsset(lightBase,'f09',HERO_LOD_EXIT+.5,true),null,'demotes to Rocketbox beyond 18.6 m');
assert.equal(selectHeroAsset({},'f09',2.0,false),null,'graceful fallback when hero tier unloaded');

// (d) Verify crowded spawn (>12 peers at 10 m) honors Company.draw's 12/6 detailed crowd budget
{
  const crowdVisitors=new Map();
  const makeCrowd=id=>{
    const hero=heroes.get(heroKeyForCharacter(id));
    const distant=new T.BoxGeometry(.4,1.7,.3);
    return {
      id,hero:false,geometry:hero.geometry,distant,joints:hero.joints,
      map:new T.Texture(),detail:new T.Texture(),triangles:3000
    };
  };
  for(const ch of CHARACTERS)crowdVisitors.set(ch.id,makeCrowd(ch.id));
  const scene=new T.Scene();
  const light={solid:new T.ShaderMaterial(),u:{},sun:new T.Vector3(.6,.6,.5),visitors:crowdVisitors,heroVisitors:heroes};
  const world={floor:()=>0,walls:[],street:{near:()=>[]},collide:()=>false};
  const game={scene,light,world,settings:{reduce:false},life:{people:new People(scene,world,light)}};
  const company=new Company(game,18);
  company.begin();
  for(let i=0;i<18;i++){
    const ch=CHARACTERS[i%CHARACTERS.length].id;
    const peer={id:`p${i}`,name:`Peer${i}`,seat:i,character:ch};
    const state={mode:'walk',x:i*1.2,z:10,y:0,yaw:180,forward:0,side:0,interior:0,character:ch};
    company.draw(peer,state,Infinity,1,.016,10,2);
  }
  company.end();
  let heroCount=0,crowdCount=0,distantGeomCount=0;
  for(const rec of company.records.values()){
    if(rec.actor.hero)heroCount++;
    else{
      crowdCount++;
      if(rec.actor.mesh.geometry===rec.actor.crowdSource.distant)distantGeomCount++;
    }
  }
  assert.equal(heroCount,12,`high-quality crowd cap must hold hero meshes to 12 (got ${heroCount})`);
  assert.equal(crowdCount,6,`remaining 6 peers must fall back to crowd source (got ${crowdCount})`);
  assert.equal(distantGeomCount,6,`over-budget quality===0 peers must use distant crowd geometry (got ${distantGeomCount})`);

  // Also test low-quality (q=0) budget cap of 6 detailed/hero peers
  company.begin();
  for(let i=0;i<12;i++){
    const ch=CHARACTERS[i%CHARACTERS.length].id;
    const peer={id:`p${i}`,name:`Peer${i}`,seat:i,character:ch};
    const state={mode:'walk',x:i*1.2,z:10,y:0,yaw:180,forward:0,side:0,interior:0,character:ch};
    company.draw(peer,state,Infinity,2,.016,10,0);
  }
  company.end();
  let lowHeroCount=0;
  for(let i=0;i<12;i++)if(company.records.get(`p${i}`).actor.hero)lowHeroCount++;
  assert.equal(lowHeroCount,6,`low-quality crowd cap must hold hero meshes to 6 (got ${lowHeroCount})`);
  company.dispose();
}

// (e) Verify Cinema WGSL shader exports all 4 shading lobes + hero palette tinting
for(const token of ['visitorCinemaShade','visitorCharlieD','visitorGGX','sssTerm','lobeTRT','heroUpper','heroSkin']){
  assert(visitorWGSL.includes(token),`Missing WGSL cinema token: ${token}`);
}
console.log('All hero avatar geometry, rig, offline packaging, crowd budget, palette diversity, LOD hysteresis, and Cinema shader checks passed.');
