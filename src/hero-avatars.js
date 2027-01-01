import * as T from 'three';
import {asset,imageFromBlob} from './game-assets.js';

// Two-tier avatar LOD thresholds (metres) with hysteresis to avoid boundary popping:
// Hero meshes render for the local player, nearby friends, and close Terrace showcase
// students inside ~18 m; lightweight Rocketbox crowd meshes take over beyond.
export const HERO_LOD_RANGE=18;
export const HERO_LOD_ENTER=17.4;
export const HERO_LOD_EXIT=18.6;

const GLB_MAGIC=0x46546c67;
const CHUNK_JSON=0x4e4f534a;
const CHUNK_BIN=0x004e4942;

const COMPONENT_ARRAYS={
  5120:Int8Array,
  5121:Uint8Array,
  5122:Int16Array,
  5123:Uint16Array,
  5125:Uint32Array,
  5126:Float32Array
};
const TYPE_COUNTS={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};

function paintTexture(image){
  const map=new T.Texture(image);
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.anisotropy=4;
  map.needsUpdate=true;
  return map
}

/**
 * Decode a spec-compliant glTF 2.0 .glb hero avatar built by scripts/build-hero-avatars.py.
 * Returns raw mesh attributes + embedded WebP Blobs so decoding works in both Node tests
 * (geometry-only) and browsers (with GPU textures).
 */
export function parseHeroGLB(buffer){
  const bytes=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer);
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(bytes.byteLength<28||view.getUint32(0,true)!==GLB_MAGIC||view.getUint32(4,true)!==2){
    throw new Error('Invalid hero avatar GLB header')
  }
  const jsonLen=view.getUint32(12,true);
  if(view.getUint32(16,true)!==CHUNK_JSON)throw new Error('Missing GLB JSON chunk');
  const gltf=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+jsonLen)));
  const binHeader=20+jsonLen;
  const binLen=view.getUint32(binHeader,true);
  if(view.getUint32(binHeader+4,true)!==CHUNK_BIN)throw new Error('Missing GLB BIN chunk');
  const binStart=bytes.byteOffset+binHeader+8;
  const binBuf=bytes.buffer;

  const meshDef=gltf.meshes?.[0];
  const prim=meshDef?.primitives?.[0];
  const meta=meshDef?.extras?.madverse;
  if(!prim||!meta?.joints)throw new Error('Missing Madverse hero metadata in GLB');

  const accessor=idx=>{
    const acc=gltf.accessors[idx];
    const bv=gltf.bufferViews[acc.bufferView];
    const Ctor=COMPONENT_ARRAYS[acc.componentType];
    const size=TYPE_COUNTS[acc.type];
    const byteOffset=binStart+(bv.byteOffset||0)+(acc.byteOffset||0);
    const array=new Ctor(binBuf,byteOffset,acc.count*size);
    return {array,size,normalized:!!acc.normalized}
  };
  const attr=name=>{
    const {array,size,normalized}=accessor(prim.attributes[name]);
    return new T.BufferAttribute(array,size,normalized)
  };

  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',attr('POSITION'));
  geometry.setAttribute('normal',attr('NORMAL'));
  geometry.setAttribute('uv',attr('TEXCOORD_0'));
  geometry.setAttribute('region',attr('_REGION'));
  geometry.setAttribute('jointIds',attr('JOINTS_0'));
  geometry.setAttribute('weights',attr('WEIGHTS_0'));
  geometry.setAttribute('mimic',attr('_MIMIC'));
  const idxAcc=accessor(prim.indices);
  geometry.setIndex(new T.BufferAttribute(idxAcc.array,1));
  geometry.boundingSphere=new T.Sphere(new T.Vector3(0,.94,0),1.45);
  geometry.name='Hero avatar '+meta.id;

  const imageSlice=i=>{
    const img=gltf.images?.[i];
    if(!img||img.bufferView==null)return null;
    const bv=gltf.bufferViews[img.bufferView];
    const start=binHeader+8+(bv.byteOffset||0);
    return {
      bytes:bytes.subarray(start,start+bv.byteLength),
      mimeType:img.mimeType||'image/webp'
    }
  };

  return {
    id:meta.id,
    hero:true,
    geometry,
    joints:meta.joints,
    opacity:!!meta.opacity,
    vertices:meta.vertices??geometry.attributes.position.count,
    triangles:meta.triangles??geometry.index.count/3,
    albedoSlice:imageSlice(0),
    surfaceSlice:imageSlice(1),
    byteLength:bytes.byteLength
  }
}

export async function decodeHeroGLB(buffer){
  const parsed=parseHeroGLB(buffer);
  const [albedoImg,surfaceImg]=await Promise.all([
    imageFromBlob(new Blob([parsed.albedoSlice.bytes],{type:parsed.albedoSlice.mimeType})),
    imageFromBlob(new Blob([parsed.surfaceSlice.bytes],{type:parsed.surfaceSlice.mimeType}))
  ]);
  return {
    id:parsed.id,
    hero:true,
    geometry:parsed.geometry,
    joints:parsed.joints,
    opacity:parsed.opacity,
    vertices:parsed.vertices,
    triangles:parsed.triangles,
    byteLength:parsed.byteLength,
    map:paintTexture(albedoImg),
    detail:paintTexture(surfaceImg)
  }
}

const HERO_FILES=[
  ['hero-f','art/hero-avatars/hero-f.glb'],
  ['hero-m','art/hero-avatars/hero-m.glb']
];

/**
 * Load the two cinema-tier hero avatar GLBs (female + male UW-Madison students).
 * Compact mobile mode skips the hero tier to preserve low-RAM texture budgets.
 */
export async function loadHeroAvatars(compact=false){
  const heroes=new Map();
  if(compact)return heroes;
  const revision='?v=hero1';
  await Promise.all(HERO_FILES.map(async ([id,path])=>{
    try{
      const model=await asset(path+revision,async r=>decodeHeroGLB(await r.arrayBuffer()));
      heroes.set(id,model)
    }catch(e){
      console.warn('Hero avatar fallback to crowd tier:',id,e?.message||e)
    }
  }));
  return heroes
}

export function heroKeyForCharacter(characterId){
  if(!characterId)return 'hero-f';
  return String(characterId).startsWith('m')?'hero-m':'hero-f'
}

/**
 * Two-tier LOD selector with hysteresis around HERO_LOD_RANGE (18 m).
 * Returns the hero asset when inside threshold and loaded, otherwise null (use crowd Rocketbox).
 */
export function selectHeroAsset(light,characterId,distance,currentlyHero=false){
  const heroes=light?.heroVisitors;
  if(!heroes||!heroes.size)return null;
  const threshold=currentlyHero?HERO_LOD_EXIT:HERO_LOD_ENTER;
  if(!(distance<threshold))return null;
  return heroes.get(heroKeyForCharacter(characterId))||null
}
