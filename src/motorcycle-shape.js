// Measures and drawing helpers shared by the motorcycle seen from outside
// (motorcycle.js) and the view from its seat (motorcycle-cockpit.js). Metres,
// origin on the ground midway between the axles, +z forward, +y up, +x the
// rider's left, the same axes as room-vehicles.js. The machine is an original,
// unbranded design. Only its size is typical of a midweight twin.
import * as T from 'three';
import {Batch,rgb,shade,vec,plus,unit,cross} from './mesh.js';
import {PI,TAU,clamp} from './geo.js';

export const size={length:2.04,width:.74,height:1.14,wheelbase:1.4,seat:.785,rake:24*PI/180,lock:32*PI/180};
// Axle height, position along the bike, tire radius and half its width.
export const wheels={front:{y:.3,z:.7,r:.3,w:.06},rear:{y:.312,z:-.7,r:.312,w:.08}};
// The bars turn about a line leaning back 24 degrees that meets the road
// 99 mm ahead of the front tire's contact. The fork sits 34 mm before it.
const lean=Math.tan(size.rake),trail=wheels.front.z+.0988;
export const stem=y=>trail-lean*y,fork=y=>stem(y)+.0345;
export const grips=[[.228,.996,.317],[.332,.972,.259]],gripRadius=.017;
export const pegs=[[.2,.305,-.234],[.3,.309,-.24]],pegRadius=.012;
// Where the rider's eyes are. The figure and the camera both use it.
export const eye={y:1.49,z:.04};

// Surface numbers read by the shaders.
export const paint=1,plastic=2,metal=3,rubber=4,steel=5,lamp=6,brake=7,amber=8,vinyl=9,fins=10,
  disc=11,plate=12,chain=13,shellPaint=14,mirror=15,clear=16,visor=17,tread=18,crown=19;
export const red=0xb5121b,white=0xe9e7e1,charcoal=0x37383c,black=0x222326,cast=0x34363a,bright=0xb9bcbd,pipe=0x8d8276;

const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const flip=p=>[-p[0],p[1],p[2]];
export const curve=(a,b,c,d,t)=>a.map((_,i)=>.5*(2*b[i]+(c[i]-a[i])*t+(2*a[i]-5*b[i]+4*c[i]-d[i])*t*t
  +(3*b[i]-a[i]-3*c[i]+d[i])*t*t*t));

export class Shape extends Batch{
  joints=[];
  // Everything drawn by make() moves with one joint.
  on(joint,make){
    const from=this.tile.length;make(this);
    this.joints.push([from,this.tile.length,joint]);return this
  }
  // Tints, surfaces and joints fit in bytes. Positions keep full precision.
  build(){
    const g=this.geometry(),n=this.tile.length,joint=new Uint8Array(n);
    for(const [a,b,k] of this.joints)joint.fill(k,a,b);
    g.setAttribute('tint',new T.BufferAttribute(Uint8Array.from(this.col,c=>Math.round(clamp(c)*255)),3,true));
    g.setAttribute('tile',new T.BufferAttribute(Uint8Array.from(this.tile),1));
    g.setAttribute('joint',new T.BufferAttribute(joint,1));
    return g
  }
}

// Corners are shared by index. Faces that meet at less than the crease angle
// share a normal, so panels stay smooth while their edges stay crisp.
export function shell(m,points,faces,color,id,{crease=.62,tone,uv,about}={}){
  const area=faces.map(f=>{
    const n=[0,0,0];
    f.forEach((a,i)=>{
      const p=points[a],q=points[f[(i+1)%f.length]];
      n[0]+=(p[1]-q[1])*(p[2]+q[2]);n[1]+=(p[2]-q[2])*(p[0]+q[0]);n[2]+=(p[0]-q[0])*(p[1]+q[1])
    });
    return n
  });
  // `about` is a point behind the panels. Turn every face away from it.
  if(about)faces=faces.map((f,k)=>{
    if(dot(area[k],vec(about,points[f[0]]))>=0)return f;
    area[k]=area[k].map(v=>-v);return [...f].reverse()
  });
  const facing=area.map(unit),around=points.map(()=>[]),limit=Math.cos(crease),made=new Map(),dye=rgb(color);
  faces.forEach((f,k)=>{for(const i of f)around[i].push(k)});
  faces.forEach((f,k)=>{
    if(Math.hypot(...area[k])<1e-10)return;
    const ids=f.map(i=>{
      let n=[0,0,0];
      for(const j of around[i])if(dot(facing[j],facing[k])>limit)n=plus(n,area[j]);
      n=unit(n);
      const key=i+':'+n.map(v=>Math.round(v*60));
      if(!made.has(key)){
        const p=points[i],[u,v]=uv?uv(p,i):[p[2],p[1]];
        made.set(key,m.tile.length);
        m.v(p,n,tone?dye.map(c=>c*tone(p,i)):dye,u,v,id)
      }
      return made.get(key)
    });
    for(let i=2;i<ids.length;i++)m.idx.push(ids[0],ids[i-1],ids[i])
  })
}
// Closed rings of points joined into one body, with flat ends.
export function loft(m,rings,color,id,{crease=.5,caps=true,tone,uv}={}){
  const n=rings[0].length,points=rings.flat(),faces=[];
  for(let i=1;i<rings.length;i++)for(let j=0;j<n;j++){
    const k=(j+1)%n,a=(i-1)*n,b=i*n;faces.push([a+j,a+k,b+k,b+j])
  }
  if(caps)for(const i of [0,rings.length-1]){
    const f=Array.from({length:n},(_,j)=>i*n+j);faces.push(i?f:f.reverse())
  }
  const mid=r=>r.reduce((s,p)=>plus(s,p,1/r.length),[0,0,0]),[a,b,,d]=faces[0].map(i=>points[i]);
  const way=dot(cross(vec(a,b),vec(a,d)),vec(mid(rings[0]),mid([a,b])));
  shell(m,points,way<0?faces.map(f=>[...f].reverse()):faces,color,id,{crease,tone,uv})
}
// A flat outline in [z,y] given thickness from x0 to x1, with a small bevel
// on the outer edge. `place` can turn the finished part into another position.
export function solid(m,outline,x0,x1,color,id,{bevel=0,crease=.4,tone,place=p=>p}={}){
  const area=outline.reduce((a,p,i)=>{const q=outline[(i+1)%outline.length];return a+p[0]*q[1]-q[0]*p[1]},0);
  const ring=area>0?outline:[...outline].reverse(),n=ring.length,s=Math.sign(x1-x0);
  const edge=(p,q)=>{const a=q[0]-p[0],b=q[1]-p[1],l=Math.hypot(a,b);return [b/l,-a/l]};
  const small=bevel?ring.map((p,i)=>{
    const a=edge(ring[(i+n-1)%n],p),b=edge(p,ring[(i+1)%n]),k=bevel/Math.max(.35,1+a[0]*b[0]+a[1]*b[1]);
    return [p[0]-(a[0]+b[0])*k,p[1]-(a[1]+b[1])*k]
  }):ring;
  const layers=[[ring,x0],...(bevel?[[ring,x1-s*bevel]]:[]),[small,x1]];
  const points=layers.flatMap(([r,x])=>r.map(([z,y])=>[x,y,z])),faces=[];
  const flat=T.ShapeUtils.triangulateShape(ring.map(p=>new T.Vector2(...p)),[]).map(f=>{
    const [a,b,c]=f.map(i=>ring[i]);
    return (b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])>0?f:[...f].reverse()
  });
  const top=(layers.length-1)*n,turn=f=>s>0?[...f].reverse():f;
  for(const f of flat)faces.push(turn(f).map(i=>i+top),[...turn(f)].reverse());
  for(let k=0;k<top;k+=n)for(let i=0;i<n;i++){const j=(i+1)%n;faces.push(turn([k+i,k+i+n,k+j+n,k+j]))}
  shell(m,points.map(place),faces,color,id,{crease,tone})
}
// The same part on both sides of the bike.
export function both(make){for(const s of [1,-1])make(s)}
// A box tilted about the axle direction, with cut edges when `cut` is given.
export function block(m,[x,y,z],[w,h,d],tilt,color,id,cut=0){
  const c=Math.cos(tilt),k=Math.sin(tilt),at=(a,b,e)=>[x+a,y+b*c-e*k,z+b*k+e*c];
  const ring=(a,i)=>(cut?[[-1,1-i],[-1+i,1],[1-i,1],[1,1-i],[1,-1+i],[1-i,-1],[-1+i,-1],[-1,-1+i]]:[[-1,1],[1,1],[1,-1],[-1,-1]])
    .map(([p,q])=>at(a,q*h/2,p*d/2));
  if(!cut)return loft(m,[ring(-w/2,0),ring(w/2,0)],color,id);
  const u=2*cut/Math.min(h,d);
  const inner=a=>ring(a,u).map((p,i)=>{const mid=at(a,0,0),r=1-1.6*cut/Math.max(h,d);return mid.map((v,j)=>v+(p[j]-v)*r)});
  loft(m,[inner(-w/2),ring(-w/2+cut,u),ring(w/2-cut,u),inner(w/2)],color,id)
}

// A few rows of control points become a smooth panel. Rows run from front to
// back, columns from the top (or the rider's right) down to the left.
export function net(rows,across=1,along=1){
  const dense=(p,k)=>{
    const out=[];
    for(let i=0;i+1<p.length;i++)for(let j=0;j<k;j++)
      out.push(k>1?curve(p[Math.max(0,i-1)],p[i],p[i+1],p[Math.min(p.length-1,i+2)],j/k):p[i]);
    out.push(p.at(-1));return out
  };
  const wide=rows.map(r=>dense(r,across)),n=wide[0].length;
  const cols=Array.from({length:n},(_,j)=>dense(wide.map(r=>r[j]),along));
  const points=[],faces=[],long=cols[0].length;
  for(let i=0;i<long;i++)for(let j=0;j<n;j++){
    points.push(cols[j][i]);
    if(i&&j){const k=i*n+j;faces.push([k-n-1,k-n,k,k-1])}
  }
  return [points,faces]
}
// Mirror half a cross-section that starts on the centre line.
export const whole=rows=>rows.map(r=>[...r.slice(1).reverse().map(flip),...r]);

// Depth of a side panel: a thin plate bent through [z,y,x] points.
export function bend(marks,ease=.0006){
  const n=marks.length,N=n+3,U=(a,b)=>{const r=a*a+b*b;return r?r*Math.log(r):0};
  const A=marks.map(([z,y,x],i)=>[...marks.map(([a,b],j)=>U(z-a,y-b)+(i===j?ease:0)),1,z,y,x]);
  for(const f of [()=>1,p=>p[0],p=>p[1]])A.push([...marks.map(f),0,0,0,0]);
  for(let i=0;i<N;i++){
    let k=i;
    for(let j=i+1;j<N;j++)if(Math.abs(A[j][i])>Math.abs(A[k][i]))k=j;
    [A[i],A[k]]=[A[k],A[i]];
    for(let j=0;j<N;j++)if(j!==i){
      const f=A[j][i]/A[i][i];
      if(f)for(let c=i;c<=N;c++)A[j][c]-=f*A[i][c]
    }
  }
  const w=A.map((r,i)=>r[N]/r[i]);
  return (z,y)=>marks.reduce((s,[a,b],i)=>s+w[i]*U(z-a,y-b),w[n]+w[n+1]*z+w[n+2]*y)
}
const inside=(ring,u,v)=>{
  let odd=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j];
    if(b>v!==d>v&&u<(c-a)*(v-b)/(d-b)+a)odd=!odd
  }
  return odd
};
// Triangulate an outline with holes. Points are added inside it so that the
// panel can bend. Bowyer-Watson; the outlines here have at most 250 points.
export function mesh2(outline,holes,step){
  const split=ring=>ring.flatMap((a,i)=>{
    const b=ring[(i+1)%ring.length],n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/step));
    return Array.from({length:n},(_,k)=>[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n])
  });
  const rings=[outline,...holes].map(split),pts=rings.flat(),edge=pts.length;
  const [lo,hi]=[Math.min,Math.max].map(f=>[0,1].map(k=>f(...pts.map(p=>p[k]))));
  const filled=(u,v)=>inside(rings[0],u,v)&&!rings.slice(1).some(r=>inside(r,u,v));
  for(let j=1,v=lo[1]+step*.8;v<hi[1];v+=step*.87,j++)for(let u=lo[0]+step*(j%2?.3:.8);u<hi[0];u+=step){
    // A slight stagger keeps four points off one circle.
    const p=[u+.013*step*Math.sin(j*7+u*91),v+.011*step*Math.cos(j*3+u*57)];
    if(filled(...p)&&pts.slice(0,edge).every(q=>Math.hypot(q[0]-p[0],q[1]-p[1])>step*.52))pts.push(p)
  }
  const n=pts.length,all=[...pts,[-40,-37],[41,-39],[1,43]];
  const round=(a,b,c)=>{
    const [x,y]=all[a],bx=all[b][0]-x,by=all[b][1]-y,cx=all[c][0]-x,cy=all[c][1]-y,d=2*(bx*cy-by*cx);
    const s=bx*bx+by*by,t=cx*cx+cy*cy,u=(cy*s-by*t)/d,v=(bx*t-cx*s)/d;
    return {a,b,c,x:x+u,y:y+v,r:u*u+v*v}
  };
  let tris=[round(n,n+1,n+2)];
  for(let i=0;i<n;i++){
    const [x,y]=all[i],rim=new Map(),keep=[];
    for(const t of tris){
      if((x-t.x)**2+(y-t.y)**2>=t.r){keep.push(t);continue}
      for(const [a,b] of [[t.a,t.b],[t.b,t.c],[t.c,t.a]])if(!rim.delete(b+'_'+a))rim.set(a+'_'+b,[a,b])
    }
    tris=keep;for(const [a,b] of rim.values())tris.push(round(a,b,i))
  }
  const faces=tris.filter(({a,b,c})=>a<n&&b<n&&c<n&&
    filled((all[a][0]+all[b][0]+all[c][0])/3,(all[a][1]+all[b][1]+all[c][1])/3)).map(({a,b,c})=>[a,b,c]);
  return {pts,faces,rings}
}
// One panel on each side of the bike. Its edge folds inward by `fold`.
export function skin(m,outline,depth,step,color,id,{holes=[],fold=.012,tone,crease=1.1,only=0}={}){
  const {pts,faces,rings}=mesh2(outline,holes,step);
  for(const s of only?[only]:[1,-1]){
    const at=([z,y],d=0)=>[s*(depth(z,y)-d),y,z];
    shell(m,pts.map(p=>at(p)),faces.map(f=>s>0?[f[2],f[1],f[0]]:f),color,id,{crease,tone});
    if(fold)for(const ring of rings){
      const area=ring.reduce((a,p,i)=>{const q=ring[(i+1)%ring.length];return a+p[0]*q[1]-q[0]*p[1]},0);
      const way=(area>0)===(ring===rings[0])?1:-1,k=ring.length;
      const quads=ring.map((_,i)=>{const j=(i+1)%k;return s*way>0?[i,j,j+k,i+k]:[j,i,i+k,j+k]});
      shell(m,[...ring.map(p=>at(p)),...ring.map(p=>at(p,fold))],quads.map(q=>[...q].reverse()),shade(color,.72),id,{crease:.5})
    }
  }
}

export const rod=(m,a,b,r,color,id=metal,n=8,r2=r,caps=true)=>m.tube(a,b,r,r2,color,n,id,1,caps);
// One seamless tube along a bent path.
export function sweep(m,path,r,color,id=metal,steps=8,n=8){
  const line=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p))),first=m.tile.length,dye=rgb(color);
  let top=[0,1,0];
  for(let i=0;i<=steps;i++){
    const t=i/steps,p=line.getPoint(t).toArray(),axis=line.getTangent(t).toArray();
    if(!i&&Math.abs(axis[1])>.95)top=[0,0,1];
    const side=unit(cross(axis,top));top=unit(cross(side,axis));
    const radius=typeof r==='function'?r(t):r;
    for(let j=0;j<=n;j++){
      const a=TAU*j/n,normal=plus(side.map(v=>v*Math.sin(a)),top,Math.cos(a));
      m.v(plus(p,normal,radius),normal,dye,j/n,t,id);
      if(i&&j){const k=first+i*(n+1)+j;m.idx.push(k-n-2,k-n-1,k,k-n-2,k,k-1)}
    }
  }
}
// A profile of [offset along x, radius, tone, surface] spun about an axle.
export function spun(m,x,y,z,s,profile,n,color,id){
  const points=[],faces=[],k=profile.length;
  for(let i=0;i<=n;i++)for(const [d,r] of profile){
    const a=TAU*i/n;points.push([x+s*d,y+r*Math.sin(a),z+r*Math.cos(a)])
  }
  const dye=rgb(color),first=m.tile.length;
  for(let i=0;i<=n;i++)for(let j=0;j<k;j++){
    const [,r,tone=1,own=id]=profile[j],a=TAU*i/n;
    const p=profile[Math.max(0,j-1)],q=profile[Math.min(k-1,j+1)];
    const dx=q[0]-p[0],dr=q[1]-p[1],l=Math.hypot(dx,dr)||1;
    m.v(points[i*k+j],[s*-dr/l,dx/l*Math.sin(a),dx/l*Math.cos(a)],dye.map(c=>c*tone),i/n,r,own);
    if(i&&j){
      const v=first+i*k+j;
      if(s>0)m.idx.push(v-k-1,v-k,v,v-k-1,v,v-1);
      else m.idx.push(v-k-1,v,v-k,v-k-1,v-1,v)
    }
  }
}
