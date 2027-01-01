// The world outside the windows: sky in the color of the hour, ground, trees,
// water and a far skyline, in one mesh. Colors follow the clock, the season and
// the snow on campus.
import {BufferAttribute,BufferGeometry,Color,DoubleSide,Group,Mesh,ShapeUtils,SphereGeometry,Vector2} from 'three';
import {unlit} from './venue-finish.js';
import {bounds} from './venue-plan.js';

const SKY=0,GROUND=1,LEAF=2,WATER=3,WALL=4,PANE=5,LAMP=6,RAD=Math.PI/180;
const noise=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)};
export class VenueOutlook{
  constructor(walk,light){
    const {plan}=walk,o=plan.outlook||{};
    this.group=new Group();this.group.name='Outlook';this.light=light;this.angle=walk.angle;
    this.xyz=[];this.idx=[];this.kind=[];this.base=[];
    const y=o.y??-.25,[a,b,c,d]=bounds(plan.floors.flatMap(f=>f.poly)),x=(a+c)/2,z=(b+d)/2;
    this.at=[x,z];
    this.sky(x,y,z);const sky=this.idx.length;this.land(o,y,[a-.4,b-.4,c+.4,d+.4]);
    for(const [u,v,h,w] of o.trees||[])this.tree(u,v,h,w,y,!!o.woods);
    for(const s of o.skyline||[])this.skyline(s,y);
    for(const [u,v] of o.lamps||[])this.post(u,v,y);
    const g=new BufferGeometry();
    g.setAttribute('position',new BufferAttribute(new Float32Array(this.xyz),3));
    g.setAttribute('color',new BufferAttribute(new Float32Array(this.xyz.length),3));
    g.setIndex(this.idx);
    this.mesh=new Mesh(g,unlit({vertexColors:true,side:DoubleSide}));
    this.mesh.frustumCulled=false;this.mesh.userData.sky=sky;this.group.add(this.mesh)
  }
  add(kind,color,points,faces){
    const first=this.kind.length,c=new Color(color);
    for(const [p,k=1] of points){this.xyz.push(...p);this.kind.push(kind);this.base.push(c.r*k,c.g*k,c.b*k)}
    for(const f of faces)this.idx.push(...f.map(i=>i+first))
  }
  sky(x,y,z){
    const n=40,rows=[-.04,0,.02,.05,.1,.18,.3,.5,.8,1.2,1.571],points=[],faces=[];
    rows.forEach((t,j)=>{for(let i=0;i<=n;i++){
      const a=i/n*2*Math.PI;
      points.push([[x+900*Math.cos(t)*Math.sin(a),y+900*Math.sin(t),z-900*Math.cos(t)*Math.cos(a)]]);
      if(i&&j){const k=j*(n+1)+i;faces.push([k,k-1,k-n-2],[k,k-n-2,k-n-1])}
    }});
    this.add(SKY,0xffffff,points,faces)
  }
  // Rings of ground around the building, so nothing hides a mirrored room
  // below its floor. areas: {from,to,near,far,color,water} by bearing.
  // yards: polygons of ground where the walls stand back from those rings.
  land({ground=0x6d8a4c,areas=[],yards=[]},y,[a,b,c,d]){
    for(const {poly,color=ground} of yards)
      this.add(GROUND,color,poly.map(([u,v])=>[[u,y,v]]),ShapeUtils.triangulateShape(poly.map(p=>new Vector2(...p)),[]));
    const x=(a+c)/2,z=(b+d)/2,w=(c-a)/2,h=(d-b)/2,n=144,far=[0,3,8,16,28,45,70,110,170,260,420,880];
    const ring=(i,j)=>{
      const t=i/n*2*Math.PI,s=Math.sin(t),k=-Math.cos(t),e=Math.min(w/Math.max(1e-6,Math.abs(s)),h/Math.max(1e-6,Math.abs(k)))+far[j];
      return [x+s*e,y,z+k*e]
    };
    for(let i=0;i<n;i++)for(let j=0;j<far.length-1;j++){
      const t=(i+.5)*360/n,m=(far[j]+far[j+1])/2;
      const area=areas.find(r=>(t-r.from+360)%360<(r.to-r.from+360)%360&&m>=(r.near??0)&&m<(r.far??1e9));
      const k=.9+.2*noise(i*13+j*7);
      this.add(area?.water?WATER:GROUND,area?.color??(area?.water?0x3f6f86:ground),
        [[ring(i,j),k],[ring(i+1,j),k],[ring(i+1,j+1),k],[ring(i,j+1),k]],[[0,1,2],[0,2,3]])
    }
  }
  // A crown of a few uneven lumps, lighter on top, on a tapered trunk. Woods
  // (outlook.woods) that stand far off get by with fewer.
  tree(u,v,h=11,wide=.36,y=0,simple=false){
    const seed=u*3.7+v*1.3,lumps=h>6?simple?4:5:2,trunk=[],faces=[];
    for(let i=0;i<5;i++)for(const [q,r] of [[0,.022*h],[.62*h,.008*h]])trunk.push([[u+r*Math.cos(i*1.571),y+q,v+r*Math.sin(i*1.571)]]);
    for(let i=0;i<4;i++)faces.push([2*i,2*i+2,2*i+1],[2*i+1,2*i+2,2*i+3]);
    this.add(WALL,0x6b5a4a,trunk,faces);
    for(let i=0;i<lumps;i++){
      const a=i*2.4+seed,r=h*wide*(i?.5+.24*noise(seed+i):.78),e=i?h*wide*.56:0;
      const s=new SphereGeometry(r,...simple?[6,4]:[7,5]),p=s.attributes.position,points=[],o=[u+e*Math.cos(a),y+h*(i?.5+.26*noise(seed+i*3):.66),v+e*Math.sin(a)];
      for(let j=0;j<p.count;j++){
        const [X,Y,Z]=[p.getX(j),p.getY(j),p.getZ(j)],k=.8+.4*noise(Math.round(X*50)+Math.round(Y*70)*3+Math.round(Z*90)*7+seed);
        points.push([[o[0]+X*k,o[1]+Y*k*.86,o[2]+Z*k],(.56+.44*(Y/r+1)/2+.18*(k-1))*(.78+.3*(o[1]+Y-y)/h)])
      }
      const q=s.index.array,f=[];
      for(let j=0;j<q.length;j+=3)f.push([q[j],q[j+1],q[j+2]]);
      this.add(LEAF,[0x6f8f3c,0x86963f,0x5d8040,0xb08a3a][(Math.abs(seed)|0)%4],points,f);s.dispose()
    }
  }
  // {from,to,near,low,high,color}: blocks along a bearing, lit after dark.
  skyline({from,to,near=160,low=9,high=32,color=0xb9a894},y){
    const step=7*57.3/near*2.4,[x,z]=this.at;
    for(let t=from,i=0;t<to;t+=step,i++){
      const r=near*(1+.5*noise(i+from)),w=step*RAD*r*(.55+.3*noise(i*3)),h=low+(high-low)*noise(i*5+near)**1.6,a=t*RAD,s=Math.sin(a),c=-Math.cos(a);
      const at=(q,v,o=0)=>[x+s*(r+o)-c*q,y+v,z+c*(r+o)+s*q],k=.78+.3*noise(i*9);
      this.add(WALL,color,[[at(-w/2,0),k],[at(w/2,0),k],[at(w/2,h),k],[at(-w/2,h),k],[at(-w/2,h,w*.5),k*.6],[at(w/2,h,w*.5),k*.6]],[[0,1,2],[0,2,3],[3,2,5],[3,5,4]]);
      const nx=Math.max(2,w/3.4|0),ny=Math.max(2,h/3.6|0);
      for(let p=0;p<nx;p++)for(let q=0;q<ny;q++){
        const X=-w/2+w*(p+.28)/nx,Y=h*(q+.35)/ny,W=w/nx*.46,H=h/ny*.46,lit=noise(i*31+p*7+q*3)>.5?1:.12;
        this.add(PANE,0xffdfa8,[[at(X,Y,-.3),lit],[at(X+W,Y,-.3),lit],[at(X+W,Y+H,-.3),lit],[at(X,Y+H,-.3),lit]],[[0,1,2],[0,2,3]])
      }
    }
  }
  post(u,v,y){
    const q=(r,lo,hi)=>[[-r,lo],[r,lo],[r,hi],[-r,hi]].flatMap(([a,h])=>[[[u+a,y+h,v]],[[u,y+h,v+a]]]),faces=[[0,2,4],[0,4,6],[1,3,5],[1,5,7]];
    this.add(WALL,0x3a3d40,q(.06,0,4),faces);this.add(LAMP,0xffe2b0,q(.2,4,4.5),faces)
  }
  paint(now){
    const color=this.mesh.geometry.attributes.color,out=color.array,{xyz,base,kind}=this,{zenith:Z,horizon:H,ground:G,night,dusk}=now,u=this.light?.u;
    const bare=u?.foliageYear.value.x??0,green=u?.foliageYear.value.y??1,snow=u?.climate.value.z??0,sun=u?.dusk.value;
    const [x,z]=this.at,c=Math.cos(this.angle),s=Math.sin(this.angle),glow=sun?[sun.x*c+sun.y*s,sun.y*c-sun.x*s]:[0,1];
    for(let i=0;i<kind.length;i++){
      const j=3*i,k=kind[i],X=xyz[j]-x,Y=xyz[j+1],W=xyz[j+2]-z,d=Math.hypot(X,W),haze=(1-Math.exp(-d/650))*.9;
      if(k===SKY){
        const t=Math.max(0,Y/900)**.5,near=dusk*Math.max(0,(X*glow[0]+W*glow[1])/900)**3*Math.max(0,1-t*1.3);
        for(let n=0;n<3;n++)out[j+n]=(H[n]+(Z[n]-H[n])*Math.min(1,t*1.15))*(1+near*[.9,.35,.05][n]);
        continue
      }
      for(let n=0;n<3;n++){
        let b=base[j+n];
        if(k===LEAF)b=b*(1-bare)+bare*[.17,.14,.12][n]*(b/.2)+(green>.5?[-.1,.03,-.02][n]*b:0);
        if((k===GROUND||k===LEAF)&&snow)b+=(([.86,.9,.95][n])*(k===LEAF?.35:1)-b)*snow*(k===LEAF?.5:.92);
        let v=b*G[n];
        if(k===WATER)v=b*G[n]*.5+H[n]*.42;
        if(k===PANE)v=b*(night*1.5+.05)+H[n]*.16*(1-night);
        if(k===LAMP)v=b*(.5*G[n]+4*night);
        out[j+n]=v+(H[n]*.94-v)*(k===PANE||k===LAMP?haze*.3:haze)
      }
    }
    color.needsUpdate=true;
  }
}
