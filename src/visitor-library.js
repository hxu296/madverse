import * as T from 'three';
import {inflate} from './geo.js';
import {asset,imageFromBlob} from './game-assets.js';

// Aligned streams are kept in one immutable array buffer. Per-visitor
// pose palettes live on the actor. This prevents a tessellated head or
// jacket from being duplicated for every instance of the same model.
export function decodeVisitors(bytes){
  const header=new DataView(bytes).getUint32(0,true);
  const list=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,header)));
  const models=new Map();
  let offset=4+header;
  const stream=(type,n,size,normalized=false)=>{
    const array=new type(bytes,offset,n*size);
    offset=(offset+array.byteLength+3)&~3;
    return new T.BufferAttribute(array,size,normalized)
  };
  for(const {id,joints,vertices:n,indices,opacity} of list){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',stream(Float32Array,n,3));
    geometry.setAttribute('normal',stream(Int8Array,n,3,true));
    geometry.setAttribute('uv',stream(Float32Array,n,2));
    geometry.setAttribute('region',stream(Uint8Array,n,1));
    geometry.setAttribute('jointIds',stream(Uint8Array,n,4));
    geometry.setAttribute('weights',stream(Uint8Array,n,4,true));
    geometry.setAttribute('mimic',stream(Uint8Array,n,4,true));
    geometry.setIndex(stream(Uint16Array,indices,1));
    geometry.boundingSphere=new T.Sphere(new T.Vector3(0,.94,0),1.43);
    geometry.name='Campus visitor '+id;
    models.set(id,{id,geometry,joints,opacity})
  }
  // Far and near refer to exactly the same vertices, UV seams and joint
  // influences. Upload only a second element buffer for the distant mesh.
  for(const {id,farIndices} of list)if(farIndices){
    const model=models.get(id),{geometry}=model;
    const distant=new T.BufferGeometry();
    for(const [name,attr] of Object.entries(geometry.attributes))distant.setAttribute(name,attr);
    distant.setIndex(stream(Uint16Array,farIndices,1));
    distant.boundingSphere=geometry.boundingSphere;
    distant.name=geometry.name+' distant';
    model.distant=distant
  }
  if(offset!==bytes.byteLength)throw new Error('Unexpected character library length');
  return models
}

function paint(image,compact){
  const map=new T.Texture(image);
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.anisotropy=compact?1:2;
  map.needsUpdate=true;
  return map
}
// Each WebP atlas is shared by all matching visitors. In UV coordinates
// the upper two thirds hold the body. The bottom row contains head and
// opacity, in that order. Detail maps include a corresponding roughness.
function textureIndex(text){
  const index=JSON.parse(text),keys=new Set();
  for(const [key,size] of index){
    if(keys.has(key)||!Number.isSafeInteger(size)||size<12)throw Error('Invalid visitor texture index');
    keys.add(key)
  }
  return index
}
export function visitorTextures(buffer){
  const length=new DataView(buffer).getUint32(0,true);
  const index=textureIndex(new TextDecoder().decode(new Uint8Array(buffer,4,length)));
  const files=new Map();
  let start=4+length;
  for(const [key,size] of index){
    const data=new Uint8Array(buffer,start,size);
    files.set(key,new Blob([data],{type:'image/webp'}));
    start+=size
  }
  if(start!==buffer.byteLength)throw Error('Unexpected visitor texture length');
  return files
}

// Hand each WebP to the decoder as soon as its last byte arrives. A
// network chunk can straddle the header or contain several whole images.
async function* textureBlobs(response,reader){
  if(!reader){
    yield* visitorTextures(await response.arrayBuffer());
    return
  }
  let chunk;
  async function available(){
    while(!chunk?.length){
      const {done,value}=await reader.read();
      if(done)return false;
      chunk=value
    }
    return true
  }
  async function take(size,type){
    const parts=[];
    while(size){
      if(!await available())throw Error('Incomplete visitor texture pack');
      const part=chunk.subarray(0,size);
      parts.push(part);
      chunk=chunk.subarray(part.length);
      size-=part.length
    }
    return new Blob(parts,{type})
  }
  try{
    const header=await take(4);
    const length=new DataView(await header.arrayBuffer()).getUint32(0,true);
    const index=await take(length);
    for(const [key,size] of textureIndex(await index.text()))yield [key,await take(size,'image/webp')];
    if(await available())throw Error('Unexpected visitor texture length')
  }finally{
    reader.cancel().catch(()=>{});
    reader.releaseLock()
  }
}
// A partial transfer can still have HTTP status 200. Decode each stream
// inside its own retry boundary. Keep a successfully loaded rig or set of
// images while the other download recovers.
async function maps(response){
  const images=new Map(),pending=[];
  const reader=response.body?.getReader?.();
  let failure;
  for await(const [id,blob] of textureBlobs(response,reader)){
    if(failure)throw failure;
    // Wake a blocked read on decode failure. A stalled tail must not
    // prevent a fresh request for this pack.
    pending.push(imageFromBlob(blob).then(image=>{
      if(!failure)images.set(id,image)
    },error=>{
      failure=error||Error('Invalid visitor image');
      reader?.cancel().catch(()=>{})
    }))
  }
  await Promise.all(pending);
  if(failure)throw failure;
  return images
}

export async function loadVisitors(compact=false){
  // Change both hosted cache keys together when garment masks or UVs change.
  const revision='?v=fall2';
  const [models,files]=await Promise.all([
    asset('world/visitors.gz'+revision,async r=>decodeVisitors(await inflate(r))),
    asset((compact?'art/compact/':'art/')+'visitors.bin'+revision,maps)
  ]);
  for(const [id,actor] of models){
    const color=files.get(id),surface=files.get(id+'-surface');
    if(!color||!surface)throw Error('Missing textures for '+id);
    actor.map=paint(color,compact);
    actor.detail=paint(surface,compact)
  }
  return models
}
