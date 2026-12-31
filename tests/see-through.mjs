// Follow lines of sight through a finished model, to find places where a
// visitor would look out between two walls. Letters, blinds, frosted glass
// and chair backs do not count as walls.
import {mat} from '../src/college-frame.js';
export function sightlines(pages){
  const v=[],name=[],soft=new Set([mat.inner,mat.blind,mat.letter,mat.reeded]);
  for(const {xyz,idx,finish,label,pierced} of pages)if(!pierced)for(let i=0;i<idx.length;i+=3){
    if(soft.has(finish[idx[i]*4+3]))continue;
    for(let j=0;j<3;j++)v.push(...xyz.subarray(idx[i+j]*3,idx[i+j]*3+3));
    name.push(label)
  }
  const n=name.length,low=new Float32Array(n*3),high=new Float32Array(n*3),order=Uint32Array.from(name,(_,i)=>i),nodes=[];
  for(let i=0;i<n;i++)for(let a=0;a<3;a++){
    const p=v[i*9+a],q=v[i*9+3+a],r=v[i*9+6+a];
    low[i*3+a]=Math.min(p,q,r);high[i*3+a]=Math.max(p,q,r)
  }
  const middle=(i,a)=>low[i*3+a]+high[i*3+a];
  // A tree of boxes, halved along the longest side.
  function split(from,to){
    const box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
    for(let k=from;k<to;k++)for(let a=0;a<3;a++){
      box[a]=Math.min(box[a],low[order[k]*3+a]);box[a+3]=Math.max(box[a+3],high[order[k]*3+a])
    }
    const id=nodes.push({box,from,to})-1;
    if(to-from>6){
      const size=[0,1,2].map(a=>box[a+3]-box[a]),a=size.indexOf(Math.max(...size)),m=(from+to)>>1;
      order.subarray(from,to).sort((i,j)=>middle(i,a)-middle(j,a));
      nodes[id].next=[split(from,m),split(m,to)]
    }
    return id
  }
  split(0,n);
  function meets(k,o,d,far){
    const i=k*9,[x,y,z]=[v[i],v[i+1],v[i+2]];
    const ax=v[i+3]-x,ay=v[i+4]-y,az=v[i+5]-z,bx=v[i+6]-x,by=v[i+7]-y,bz=v[i+8]-z;
    const px=d[1]*bz-d[2]*by,py=d[2]*bx-d[0]*bz,pz=d[0]*by-d[1]*bx,det=ax*px+ay*py+az*pz;
    if(Math.abs(det)<1e-12)return far;
    const sx=o[0]-x,sy=o[1]-y,sz=o[2]-z,s=(sx*px+sy*py+sz*pz)/det;
    if(s<-1e-9||s>1+1e-9)return far;
    const qx=sy*az-sz*ay,qy=sz*ax-sx*az,qz=sx*ay-sy*ax,t=(d[0]*qx+d[1]*qy+d[2]*qz)/det;
    if(t<-1e-9||s+t>1+1e-9)return far;
    const r=(bx*qx+by*qy+bz*qz)/det;
    return r>1e-5&&r<far?r:far
  }
  // Distance to the first surface, or Infinity through a gap.
  const look=(o,d)=>{
    let far=Infinity;
    const stack=[0];
    while(stack.length){
      const {box,from,to,next}=nodes[stack.pop()];
      let a=0,b=far;
      for(let i=0;i<3;i++){
        const p=(box[i]-1e-6-o[i])/d[i],q=(box[i+3]+1e-6-o[i])/d[i];
        a=Math.max(a,Math.min(p,q));b=Math.min(b,Math.max(p,q))
      }
      if(a>b)continue;
      if(next)stack.push(...next);
      else for(let k=from;k<to;k++)far=meets(order[k],o,d,far)
    }
    return far
  };
  // Look all around from each spot, then just beside every long edge
  // nearby, where two walls could fail to meet.
  look.gaps=(spots,{around=200,edges=2,reach=9}={})=>{
    let seed=1,rays=0;
    const random=()=>(seed=seed*16807%2147483647)/2147483647,found=[];
    const test=(o,d)=>{
      rays++;
      if(look(o,d)===Infinity&&found.length<50)found.push({from:o.map(n=>+n.toFixed(2)),toward:d.map(n=>+n.toFixed(3))})
    };
    for(const [x,z] of spots)for(const y of [1.2,1.71])for(let i=0;i<around;i++){
      const a=random()*Math.PI*2,h=random()*2-1,r=Math.sqrt(1-h*h);
      test([x,y,z],[r*Math.sin(a),h,r*Math.cos(a)])
    }
    for(let i=0;i<n;i++)for(let e=0;e<3;e++){
      const p=i*9+e*3,q=i*9+(e+1)%3*3,[x,y,z]=v.slice(p,p+3),[X,Y,Z]=v.slice(q,q+3);
      if(Math.hypot(X-x,Y-y,Z-z)<.3)continue;
      const near=spots.filter(s=>Math.hypot(s[0]-(x+X)*.5,s[1]-(z+Z)*.5)<reach);
      for(let k=0;k<edges&&near.length;k++){
        const [u,w]=near[Math.floor(random()*near.length)],o=[u,random()<.5?1.2:1.71,w],t=random();
        const off=()=>(random()-.5)*.02;
        const d=[x+(X-x)*t+off()-o[0],y+(Y-y)*t+off()-o[1],z+(Z-z)*t+off()-o[2]],l=Math.hypot(...d);
        test(o,d.map(n=>n/l))
      }
    }
    return {rays,found}
  };
  return look
}
