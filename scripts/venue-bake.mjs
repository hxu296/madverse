// Bakes the light and the views of a big building for src/venue-light.js.
// node scripts/venue-bake.mjs src/bakke-room.js public/inside/bakke.bin [rays]
// The module exports plan and maybe furnish(b). About a minute on ten cores.
import {gzipSync} from 'node:zlib';
import {writeFileSync} from 'node:fs';
import {availableParallelism} from 'node:os';
import {pathToFileURL} from 'node:url';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {Color} from 'three';
import {assemble} from '../src/venue-build.js';
import {FINISHES} from '../src/venue-finish.js';
import {encodeLight} from '../src/venue-light.js';

const SPOTS=4,CHUNK=256,CELL=4,EYE=1.65;
const shared=(Type,n)=>new Type(new SharedArrayBuffer(Math.max(4,n*Type.BYTES_PER_ELEMENT)));
// The sun of a whole year reaches a room from here: bearing from north, height.
const SUNS=[[115,18],[140,32],[165,40],[180,58],[195,40],[220,32],[245,18]];

// Merge the meshes, leave out glass, and sort the triangles into a tree.
function prepare(model){
  const n=model.vertices,pos=shared(Float32Array,3*n),norm=shared(Float32Array,3*n),albedo=shared(Float32Array,3*n);
  const zones=[...new Set(model.parts.map(p=>p.zone))],corners=[],zone=[],glowing=shared(Uint8Array,n);
  let at=0;
  for(const p of model.parts){
    const mean=FINISHES[p.mat]?.mean||[1,1,1];
    pos.set(p.xyz,3*at);norm.set(p.norm,3*at);
    for(let i=0;i<p.count;i++){
      glowing[at+i]=+(p.glow[i]>0);
      // Calm the color of bounced light, and keep dark floors from swallowing it.
      const own=mean.map((m,k)=>p.paint[3*i+k]*m),gray=(own[0]+own[1]+own[2])/3;
      for(let k=0;k<3;k++)albedo[3*(at+i)+k]=Math.max(.28,Math.min(.84,own[k]*.55+gray*.45))
    }
    for(let i=0;i<p.idx.length;i+=3){
      corners.push(p.idx[i]+at,p.idx[i+1]+at,p.idx[i+2]+at);zone.push(p.mat==='glass'?255:zones.indexOf(p.zone))
    }
    at+=p.count
  }
  const m=zone.length,around=Array.from({length:n},()=>[]);
  for(let i=0;i<m;i++)for(let k=0;k<3;k++)around[corners[3*i+k]].push(i);
  // Light is taken a little inside the faces around a vertex, not in the
  // corner itself, where a wall may hide it.
  const spots=shared(Float32Array,3*SPOTS*n);
  for(let v=0;v<n;v++)for(let s=0;s<SPOTS;s++){
    const list=around[v],t=list.length?list[Math.floor(s*list.length/SPOTS+(list.length>SPOTS?v%2*.5:0))%list.length]*3:0;
    const pull=list.length<2?.16+.14*s:.42;
    for(let k=0;k<3;k++){
      const mid=list.length?(pos[3*corners[t]+k]+pos[3*corners[t+1]+k]+pos[3*corners[t+2]+k])/3:pos[3*v+k];
      spots[3*(SPOTS*v+s)+k]=pos[3*v+k]+(mid-pos[3*v+k])*pull+norm[3*v+k]*.006
    }
  }
  const keep=zone.flatMap((z,i)=>z===255?[]:[i]),box=new Float32Array(6*m),center=new Float32Array(3*m);
  for(const i of keep)for(let k=0;k<3;k++){
    const a=[0,1,2].map(c=>pos[3*corners[3*i+c]+k]);
    box[6*i+k]=Math.min(...a)-1e-4;box[6*i+3+k]=Math.max(...a)+1e-4;center[3*i+k]=(box[6*i+k]+box[6*i+3+k])/2
  }
  // Nodes: six bounds, then first child or first triangle, then a count.
  const order=Uint32Array.from(keep),nodes=[],split=(from,to)=>{
    const id=nodes.length/8,b=[1e9,1e9,1e9,-1e9,-1e9,-1e9],c=[1e9,1e9,1e9,-1e9,-1e9,-1e9];
    nodes.push(0,0,0,0,0,0,0,0);
    for(let i=from;i<to;i++)for(let k=0;k<3;k++){
      const t=order[i];
      b[k]=Math.min(b[k],box[6*t+k]);b[k+3]=Math.max(b[k+3],box[6*t+3+k]);
      c[k]=Math.min(c[k],center[3*t+k]);c[k+3]=Math.max(c[k+3],center[3*t+k])
    }
    for(let k=0;k<6;k++)nodes[8*id+k]=b[k];
    const axis=[0,1,2].sort((i,j)=>c[j+3]-c[j]-c[i+3]+c[i])[0],low=c[axis],wide=c[axis+3]-low;
    if(to-from<=4||wide<1e-5){nodes[8*id+6]=from;nodes[8*id+7]=to-from;return id}
    // Sixteen bins along the longest side, split where rays cost least.
    const bins=Array.from({length:16},()=>[1e9,1e9,1e9,-1e9,-1e9,-1e9,0]),bin=t=>Math.min(15,(center[3*t+axis]-low)/wide*16|0);
    for(let i=from;i<to;i++){
      const t=order[i],q=bins[bin(t)];q[6]++;
      for(let k=0;k<3;k++){q[k]=Math.min(q[k],box[6*t+k]);q[k+3]=Math.max(q[k+3],box[6*t+3+k])}
    }
    const sweep=list=>{
      const q=[1e9,1e9,1e9,-1e9,-1e9,-1e9,0];
      return list.map(o=>{
        for(let k=0;k<3;k++){q[k]=Math.min(q[k],o[k]);q[k+3]=Math.max(q[k+3],o[k+3])}
        q[6]+=o[6];const [x,y,z]=[q[3]-q[0],q[4]-q[1],q[5]-q[2]];return q[6]?(x*y+y*z+z*x)*q[6]:0
      })
    };
    const left=sweep(bins),right=sweep([...bins].reverse()).reverse();
    let cut=0,best=Infinity;
    for(let i=0;i<15;i++)if(left[i]&&right[i+1]&&left[i]+right[i+1]<best){best=left[i]+right[i+1];cut=i}
    const part=order.slice(from,to),a=part.filter(t=>bin(t)<=cut),z=part.filter(t=>bin(t)>cut);
    order.set(a,from);order.set(z,from+a.length);
    nodes[8*id+7]=0;split(from,from+a.length);nodes[8*id+6]=split(from+a.length,to);
    return id
  };
  split(0,order.length);
  // Triangles in tree order: a corner, two edges. Then their vertices and zone.
  const tree=shared(Float32Array,nodes.length),tri=shared(Float32Array,9*order.length),ids=shared(Uint32Array,4*order.length);
  tree.set(nodes);
  order.forEach((t,i)=>{
    const [a,b,c]=[corners[3*t],corners[3*t+1],corners[3*t+2]];
    for(let k=0;k<3;k++){tri[9*i+k]=pos[3*a+k];tri[9*i+3+k]=pos[3*b+k]-pos[3*a+k];tri[9*i+6+k]=pos[3*c+k]-pos[3*a+k]}
    ids.set([a,b,c,zone[t]],4*i)
  });
  return {n,norm,albedo,spots,glowing,tree,tri,ids,zones,corners,light:shared(Float32Array,6*n),direct:shared(Float32Array,6*n),
    gather:shared(Float32Array,6*n),buried:shared(Uint8Array,n),next:shared(Int32Array,1),angle:model.walk.angle,lamps:lights(model)}
}
function lights({plan,walk}){
  return (plan.lamps||[]).map(({u,v,w=.6,d=1.2,power=1,tint=[1,.94,.86],...l})=>{
    const y=walk.height(l),c=Array.isArray(tint)?tint:new Color(tint).toArray();
    return {u,v,y:y-.02,w,d,light:c.map(t=>t*power*w*d/Math.PI)}
  })
}

const stack=new Int32Array(96),hit={t:0,i:-1,a:0,b:0,back:false};
// The nearest triangle along a ray, or any at all when near is false.
function trace({tree,tri},x,y,z,dx,dy,dz,far,near=true){
  const ix=1/(dx||1e-12),iy=1/(dy||1e-12),iz=1/(dz||1e-12);
  let top=0;
  stack[top++]=0;hit.i=-1;hit.t=far;
  while(top){
    const o=8*stack[--top];
    const a=(tree[o]-x)*ix,b=(tree[o+3]-x)*ix,c=(tree[o+1]-y)*iy,d=(tree[o+4]-y)*iy,e=(tree[o+2]-z)*iz,f=(tree[o+5]-z)*iz;
    const enter=Math.max(Math.min(a,b),Math.min(c,d),Math.min(e,f),0),leave=Math.min(Math.max(a,b),Math.max(c,d),Math.max(e,f),hit.t);
    if(enter>leave)continue;
    const count=tree[o+7],first=tree[o+6];
    if(!count){
      const l=o/8+1,ax=(tree[8*l]+tree[8*l+3]-tree[8*first]-tree[8*first+3])*dx+(tree[8*l+1]+tree[8*l+4]-tree[8*first+1]-tree[8*first+4])*dy+(tree[8*l+2]+tree[8*l+5]-tree[8*first+2]-tree[8*first+5])*dz;
      if(ax>0){stack[top++]=l;stack[top++]=first}else{stack[top++]=first;stack[top++]=l}
      continue
    }
    for(let i=first;i<first+count;i++){
      const j=9*i,p=tri[j+3],q=tri[j+4],r=tri[j+5],s=tri[j+6],t=tri[j+7],u=tri[j+8];
      const hx=dy*u-dz*t,hy=dz*s-dx*u,hz=dx*t-dy*s,det=p*hx+q*hy+r*hz;
      if(det>-1e-12&&det<1e-12)continue;
      const k=1/det,sx=x-tri[j],sy=y-tri[j+1],sz=z-tri[j+2],v=(sx*hx+sy*hy+sz*hz)*k;
      if(v<0||v>1)continue;
      const qx=sy*r-sz*q,qy=sz*p-sx*r,qz=sx*q-sy*p,w=(dx*qx+dy*qy+dz*qz)*k;
      if(w<0||v+w>1)continue;
      const m=(s*qx+t*qy+u*qz)*k;
      if(m<.0015||m>=hit.t)continue;
      hit.t=m;hit.i=i;hit.a=v;hit.b=w;hit.back=det<0;
      if(!near)return true
    }
  }
  return hit.i>=0
}
const halton=(i,b)=>{let f=1,r=0;while(i){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r};
const sky=y=>y>0?[.92,1,1.16].map(c=>c*(1.15-.35*y)):[.3,.3,.27];

function work(scene,pass,rays,from,to){
  const {norm,albedo,spots,light,direct,gather,ids,buried,glowing,lamps,angle}=scene;
  const points=Array.from({length:SPOTS*Math.ceil(rays/SPOTS)},(_,i)=>{
    const r=Math.sqrt(halton(i+1,2)),a=2*Math.PI*halton(i+1,3);return [r*Math.cos(a),r*Math.sin(a),Math.sqrt(1-r*r)]
  });
  const suns=SUNS.map(([a,h])=>{
    const q=a*Math.PI/180-angle,l=Math.cos(h*Math.PI/180);return [Math.sin(q)*l,Math.sin(h*Math.PI/180),-Math.cos(q)*l]
  });
  for(let v=from;v<to;v++){
    if(glowing[v])continue;
    const [nx,ny,nz]=norm.subarray(3*v,3*v+3),sum=[0,0,0,0,0,0];
    if(pass===0){
      if(buried[v]===255)continue;
      let clear=0;
      for(let s=0;s<SPOTS;s++){
        if(buried[v]>>4+s&1)continue;
        clear++;
        const [x,y,z]=spots.subarray(3*(SPOTS*v+s),3*(SPOTS*v+s)+3);
        lamps.forEach((l,i)=>{
          const jx=(s%2+halton(i*SPOTS+s+1,2))/2-.5,jz=((s>>1)+halton(i*SPOTS+s+1,3))/2-.5;
          const X=l.u+jx*l.w-x,Y=l.y-y,Z=l.v+jz*l.d-z,cos=X*nx+Y*ny+Z*nz;
          if(Y<=.01||cos<=0)return;
          const q=X*X+Y*Y+Z*Z,d=Math.sqrt(q),e=Y*cos/(q*(q+l.w*l.d*.3));
          if(e*l.light[0]<4e-5||trace(scene,x,y,z,X/d,Y/d,Z/d,d-.03,false))return;
          for(let k=0;k<3;k++)sum[k]+=e*l.light[k]
        });
        for(const [X,Y,Z] of suns){
          const cos=X*nx+Y*ny+Z*nz;
          if(cos>.02&&!trace(scene,x,y,z,X,Y,Z,900,false)){sum[3]+=.34*cos;sum[4]+=.31*cos;sum[5]+=.25*cos}
        }
      }
      for(let k=0;k<6;k++)direct[6*v+k]=sum[k]/Math.max(1,clear);
      continue
    }
    const tx=Math.abs(nx)<.8?[0,-nz,ny]:[nz,0,-nx],l=Math.hypot(...tx),[ax,ay,az]=tx.map(c=>c/l);
    const bx=ny*az-nz*ay,by=nz*ax-nx*az,bz=nx*ay-ny*ax,per=points.length/SPOTS;
    let used=0,mask=0;
    for(let s=0;s<SPOTS;s++){
      const [x,y,z]=spots.subarray(3*(SPOTS*v+s),3*(SPOTS*v+s)+3),own=[0,0,0,0,0,0];
      let inside=0;
      for(let i=0;i<per;i++){
        const [p,q,r]=points[i*SPOTS+s],dx=ax*p+bx*q+nx*r,dy=ay*p+by*q+ny*r,dz=az*p+bz*q+nz*r;
        if(!trace(scene,x,y,z,dx,dy,dz,900)){const c=sky(dy);for(let k=0;k<3;k++)own[3+k]+=c[k];continue}
        if(hit.back){inside++;continue}
        const t=4*hit.i,w=[1-hit.a-hit.b,hit.a,hit.b];
        for(let c=0;c<3;c++){
          const o=ids[t+c];
          if(!glowing[o])for(let k=0;k<6;k++)own[k]+=w[c]*albedo[3*o+k%3]*light[6*o+k]
        }
      }
      // A spot that mostly sees the back of faces is inside a wall.
      if(inside>per*.35){mask|=1<<s;continue}
      used++;for(let k=0;k<6;k++)sum[k]+=own[k]/per
    }
    if(pass===1)buried[v]=used?mask<<4:255;
    for(let k=0;k<6;k++)gather[6*v+k]=sum[k]/Math.max(1,used)
  }
}
if(!isMainThread)parentPort.on('message',({pass,rays})=>{
  const {n,next}=workerData;
  for(let from;(from=Atomics.add(next,0,CHUNK))<n;)work(workerData,pass,rays,from,Math.min(n,from+CHUNK));
  parentPort.postMessage(pass)
});

// Neighbors on the same flat face even out the grain of the rays.
function smooth(scene,data,rounds){
  const {n,norm,corners,buried}=scene,sum=new Float32Array(6*n),weight=new Float32Array(n),empty=buried.map(b=>+(b===255));
  for(let round=0;round<rounds;round++){
    sum.fill(0);weight.fill(0);
    const add=(a,b)=>{
      if(empty[b]||norm[3*a]*norm[3*b]+norm[3*a+1]*norm[3*b+1]+norm[3*a+2]*norm[3*b+2]<.9)return;
      weight[a]++;for(let k=0;k<6;k++)sum[6*a+k]+=data[6*b+k]
    };
    for(let i=0;i<corners.length;i+=3)for(let k=0;k<3;k++){const a=corners[i+k],b=corners[i+(k+1)%3];add(a,b);add(b,a)}
    for(let v=0;v<n;v++)if(weight[v]){
      const own=empty[v]?0:.5;
      for(let k=0;k<6;k++)data[6*v+k]=data[6*v+k]*own+sum[6*v+k]/weight[v]*(1-own);
      empty[v]=0
    }
  }
}
// Which zones a visitor can see from each part of each level. The last bit is
// the world outside. plan.apart lists zones seen only out of one window and in
// through another, as {zone:[others]}. They are not worth drawing.
function views(model,scene){
  const {walk,plan}=model,{zones,ids}=scene,rows=new Map(),bytes=Math.ceil((zones.length+1)/8);
  const all=walk.surfaces.flatMap(s=>s.poly),x0=Math.min(...all.map(p=>p[0]))-.01,z0=Math.min(...all.map(p=>p[1]))-.01;
  const wide=Math.ceil((Math.max(...all.map(p=>p[0]))-x0)/CELL),deep=Math.ceil((Math.max(...all.map(p=>p[1]))-z0)/CELL);
  for(const s of walk.surfaces)for(let i=0;i<wide;i++)for(let j=0;j<deep;j++){
    let taken=0;
    for(let k=0;k<25&&taken<6;k++){
      const u=x0+(i+halton(k+1,2))*CELL,v=z0+(j+halton(k+1,3))*CELL;
      const y=s.slope?s.y+s.slope*((u-s.a[0])*s.d[0]+(v-s.a[1])*s.d[1]):s.y,{x,z}=walk.point(u,v);
      if(walk.surface(u,v,y+.01)!==s||walk.blocked(x,z,.12,walk.floor+y))continue;
      taken++;
      const at=[walk.levelAt(walk.floor+y),j,i].join();
      if(!rows.has(at))rows.set(at,new Uint8Array(bytes));
      const row=rows.get(at),far=plan.apart?.[s.zone]?.map(z=>zones.indexOf(z))||[],mark=b=>{if(!far.includes(b))row[b>>3]|=1<<(b&7)};
      if(s.zone)mark(zones.indexOf(s.zone));
      for(let r=0;r<1400;r++){
        const c=1-2*(r+.5)/1400,a=r*2.399963+k,q=Math.sqrt(1-c*c);
        mark(trace(scene,u,y+EYE,v,q*Math.cos(a),c,q*Math.sin(a),900)?ids[4*hit.i+3]:zones.length)
      }
    }
  }
  const cells=plan.levels.map(()=>new Array(wide*deep).fill(-1)),bits=[];
  for(const [at,row] of rows){const [l,j,i]=at.split(',').map(Number);cells[l][j*wide+i]=bits.length/bytes;bits.push(...row)}
  return {zones,x:x0,z:z0,size:CELL,wide,deep,cells,bytes,bits:Uint8Array.from(bits)}
}

// threads 0 stays in this thread, for small tests.
export async function bake(model,{rays=160,bounces=2,threads=Math.max(1,availableParallelism()-1),log=()=>{}}={}){
  const scene=prepare(model),{n,light,direct,gather,next}=scene;
  const crew=Array.from({length:threads},()=>new Worker(new URL(import.meta.url),{workerData:scene}));
  const run=(pass,count)=>{
    next[0]=0;
    if(!threads)return work(scene,pass,count,0,n);
    return Promise.all(crew.map(w=>new Promise((done,fail)=>{w.once('message',done);w.once('error',fail);w.postMessage({pass,rays:count})})))
  };
  // First find the buried spots, then the lamps and the sun, then the bounces.
  await run(1,Math.min(rays,48));log('spots');
  await run(0,rays);smooth(scene,direct,1);light.set(direct);log('lamps and sun');
  for(let b=0;b<bounces;b++){
    await run(2,rays);smooth(scene,gather,b===bounces-1?3:1);
    for(let i=0;i<6*n;i++)light[i]=direct[i]+gather[i];
    log('bounce '+(b+1))
  }
  await Promise.all(crew.map(w=>w.terminate()));
  // Expose the lamps for the floors, where a visitor looks for brightness.
  const floors=[];
  for(let v=0;v<n;v++)if(scene.norm[3*v+1]>.9&&light[6*v]>.0001)floors.push(light[6*v+1]);
  floors.sort((a,b)=>a-b);
  const {lamp:L=.8,day:D=1.5}=model.plan.light||{},k=L/(floors[floors.length*.6|0]||1);
  const lamp=new Float32Array(3*n),day=new Float32Array(3*n);
  for(let v=0;v<n;v++)for(let c=0;c<3;c++){lamp[3*v+c]=light[6*v+c]*k;day[3*v+c]=light[6*v+3+c]*D}
  const view=views(model,scene);log('views');
  return {lamp,day,view}
}
if(isMainThread&&process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [,,source,target,rays=160]=process.argv,start=performance.now();
  const log=text=>console.log(((performance.now()-start)/1000).toFixed(1)+' s',text);
  const model=assemble(await import(pathToFileURL(source)));
  log(`${model.vertices} vertices, ${model.triangles} triangles, ${model.parts.length} meshes`);
  const file=gzipSync(encodeLight(model,await bake(model,{rays:+rays,log})),{level:9});
  writeFileSync(target,file);log(`${target} ${(file.length/1024).toFixed(0)} KB`)
}
