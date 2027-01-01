// Build smaller views of the same rigged avatar. Use the 2K source for
// portraits and run both levels through the same skinning and UV layout.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {MeshoptSimplifier} from 'three/addons/libs/meshopt_simplifier.module.js';
import {parseHeroGLB} from '../src/hero-avatars.js';

const [source,near,far]=process.argv.slice(2);
if(!source||!near||!far)throw Error('Usage: node scripts/hero-avatar-lod.mjs source.glb near.glb far.glb');
const raw=readFileSync(source);
const jsonEnd=20+raw.readUInt32LE(12);
const file=JSON.parse(raw.toString('utf8',20,jsonEnd));
const bin=raw.subarray(jsonEnd+8);
const {geometry}=parseHeroGLB(raw);
const {position,normal,uv,jointIds,weights}=geometry.attributes;
const indices=geometry.index.array;

// Weight each actual bone. Influence slots are sorted independently at
// each vertex, so comparing four raw slots would penalize equivalent rigs.
const stride=20;
const attributes=new Float32Array(position.count*stride);
for(let i=0;i<position.count;i++){
  const start=i*stride;
  attributes[start]=uv.getX(i);
  attributes[start+1]=uv.getY(i);
  for(let j=0;j<4;j++)attributes[start+2+jointIds.getComponent(i,j)]+=weights.getComponent(i,j);
  for(let j=0;j<3;j++)attributes[start+17+j]=normal.getComponent(i,j);
}
const costs=[.10,.10,...Array(15).fill(.04),.012,.012,.012];
const align=n=>(n+3)&~3;
await MeshoptSimplifier.ready;

const temp=mkdtempSync(join(tmpdir(),'madverse-avatar-lod-'));
try{
  for(const [i,image] of file.images.entries()){
    const inPath=join(temp,`${i}.webp`);
    const view=file.bufferViews[image.bufferView];
    writeFileSync(inPath,bin.subarray(view.byteOffset,view.byteOffset+view.byteLength));
    execFileSync('dwebp',[inPath,'-quiet','-o',join(temp,`${i}.png`)]);
  }
  writeLevel(near,24000,.018,[1024,512]);
  writeLevel(far,2600,.060,[256,128]);
}finally{
  rmSync(temp,{recursive:true,force:true});
}

function writeLevel(output,triangles,error,sizes){
  const [result]=MeshoptSimplifier.simplifyWithAttributes(indices,position.array,3,
    attributes,stride,costs,null,Math.min(indices.length,triangles*3),error,['Prune','RegularizeLight']);
  if(!result.length)throw Error(`No triangles for ${output}`);
  const vertices=[...new Set(result)].sort((a,b)=>a-b);
  const remap=new Map(vertices.map((vertex,index)=>[vertex,index]));
  const gltf=structuredClone(file);
  const primitive=gltf.meshes[0].primitives[0];
  const editedViews=new Map();
  for(const index of Object.values(primitive.attributes)){
    const accessor=gltf.accessors[index];
    const view=gltf.bufferViews[accessor.bufferView];
    const elementBytes=view.byteLength/accessor.count;
    const packed=Buffer.allocUnsafe(vertices.length*elementBytes);
    for(const [i,vertex] of vertices.entries()){
      const start=view.byteOffset+vertex*elementBytes;
      bin.copy(packed,i*elementBytes,start,start+elementBytes);
    }
    if(accessor.min&&accessor.max){
      accessor.min=[Infinity,Infinity,Infinity];
      accessor.max=[-Infinity,-Infinity,-Infinity];
      for(const vertex of vertices)for(let axis=0;axis<3;axis++){
        const p=position.getComponent(vertex,axis);
        accessor.min[axis]=Math.min(accessor.min[axis],p);
        accessor.max[axis]=Math.max(accessor.max[axis],p);
      }
    }
    accessor.count=vertices.length;
    editedViews.set(accessor.bufferView,packed);
  }
  const indexAccessor=gltf.accessors[primitive.indices];
  const packedIndices=Buffer.allocUnsafe(result.length*2);
  for(const [i,index] of result.entries())packedIndices.writeUInt16LE(remap.get(index),i*2);
  indexAccessor.count=result.length;
  if(indexAccessor.min)indexAccessor.min=[0];
  if(indexAccessor.max)indexAccessor.max=[vertices.length-1];
  editedViews.set(indexAccessor.bufferView,packedIndices);
  for(const [i,image] of gltf.images.entries()){
    const out=join(temp,`lod-${i}.webp`),size=String(sizes[i]);
    execFileSync('cwebp',['-quiet','-q',i?'80':'86','-resize',size,size,join(temp,`${i}.png`),'-o',out]);
    editedViews.set(image.bufferView,readFileSync(out));
  }
  Object.assign(gltf.meshes[0].extras.madverse,{
    vertices:vertices.length,triangles:result.length/3,indices:result.length,
    atlasSize:[sizes[0],sizes[0]],surfaceSize:[sizes[1],sizes[1]]
  });
  let offset=0;
  const chunks=[];
  for(const [i,view] of gltf.bufferViews.entries()){
    const data=editedViews.get(i)??bin.subarray(view.byteOffset,view.byteOffset+view.byteLength);
    chunks.push(data,Buffer.alloc(align(data.length)-data.length));
    view.byteOffset=offset;
    view.byteLength=data.length;
    offset+=align(data.length);
  }
  gltf.buffers[0].byteLength=offset;
  const json=Buffer.from(JSON.stringify(gltf));
  const head=Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67,0);
  head.writeUInt32LE(2,4);
  head.writeUInt32LE(28+align(json.length)+offset,8);
  head.writeUInt32LE(align(json.length),12);
  head.writeUInt32LE(0x4e4f534a,16);
  const chunk=Buffer.alloc(8);
  chunk.writeUInt32LE(offset,0);
  chunk.writeUInt32LE(0x004e4942,4);
  const out=Buffer.concat([head,json,Buffer.alloc(align(json.length)-json.length,32),chunk,...chunks]);
  writeFileSync(output,out);
  console.log(`${output}: ${result.length/3} triangles, ${Math.round(out.length/1024)} KiB`);
}
