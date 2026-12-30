import {buildField} from './ray-bvh.js';

// Geometry is immutable for the lifetime of a streamed batch. The main
// thread retains the vertex buffers it needs for drawing. Only newly
// entered meshes cross this boundary, even when many share one attribute.
let cache=new Map();
let coverCtx=null;

function extractCover(bitmap){
  try{
    if(!coverCtx&&typeof OffscreenCanvas==='function'){
      const c=new OffscreenCanvas(128,128);
      coverCtx=c.getContext('2d',{willReadFrequently:true,alpha:false});
    }
    if(!coverCtx)return null;
    coverCtx.fillStyle='#000';
    coverCtx.fillRect(0,0,128,128);
    coverCtx.drawImage(bitmap,0,0,128,128);
    return coverCtx.getImageData(0,0,128,128).data;
  }finally{
    bitmap?.close?.();
  }
}

self.onmessage=({data:job})=>{
  const retain=job.keepKeys||job.keys;
  const next=new Map();
  for(const key of retain)if(cache.has(key))next.set(key,cache.get(key));
  for(const item of job.added){
    if(item.coverBitmap){
      item.cover=extractCover(item.coverBitmap);
      delete item.coverBitmap;
    }
    next.set(item.id,item);
  }
  cache=next;
  const active=[];
  for(const key of job.keys){
    const item=cache.get(key);
    if(item)active.push(item);
  }
  const result=buildField(active,job.eye,job.limit,job.distance,job.extraRows);
  // Bucket texture height so repeated rebuilds reuse the existing GPU texture
  // in place instead of reallocating a multi-megabyte Float32 texture.
  const prevRows=job.prevRows||0;
  const targetRows=(prevRows&&result.rows<=prevRows&&result.rows>=prevRows-64)
    ?prevRows
    :Math.ceil(result.rows/16)*16;
  if(targetRows>result.rows){
    const padded=new Float32Array(targetRows*result.width*4);
    padded.set(result.data);
    result.data=padded;
    result.rows=targetRows;
  }
  self.postMessage(result,[result.data.buffer])
};
