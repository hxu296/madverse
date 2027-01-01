// Mt. Mendota: a faceted wall for ropes, a lower one without, a tilted board
// with lit holds, and the mats below. Place and size are estimates.
import {FACE,belays} from './bakke-people.js';

// No hold covers the words beside a rope.
const SIGN=1.25,signs=belays.map(u=>[u+.42,SIGN]);
const HOLDS=[0xd8433b,0x2f7fc4,0xe7b52c,0x3f9e58,0x8a55b0,0xe8792b,0x2b2d31];
const chance=(i,k)=>{const x=Math.sin(i*127.1+k*311.7)*43758.5453;return x-Math.floor(x)};
const minus=(a,b)=>a.map((x,i)=>x-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(...a);return a.map(x=>x/l)};

// Flat triangles between points that stand out by depth(i,j). across runs along
// the wall, out away from it. tint(i,j) is the paint, dots the number of holds.
function facets(b,[u,v],across,out,xs,ys,depth,tint,dots){
  const part=b.part('paint'),at=(i,j)=>{const d=depth(i,j);return [u+across[0]*xs[i]+out[0]*d,ys[j],v+across[1]*xs[i]+out[1]*d]};
  const face=(p,q,r,paint,seed)=>{
    let n=unit(cross(minus(q,p),minus(r,p)));
    if(n[0]*out[0]+n[2]*out[1]<0){[q,r]=[r,q];n=n.map(x=>-x)}
    const c=b.rgb(paint),mid=[p,q,r].map((k,i,a)=>k.map((x,m)=>(x+a[(i+1)%3][m])/2)),id=[p,q,r,...mid].map(k=>b.vertex(part,k,n,0,0,c));
    part.idx.push(id[0],id[3],id[5],id[3],id[1],id[4],id[5],id[4],id[2],id[3],id[4],id[5]);
    for(let k=0;k<dots;k++){
      let [s,t]=[chance(seed,k),chance(seed+9,k+3)];if(s+t>1)[s,t]=[1-s,1-t];
      s=.06+.84*s;t=.06+.84*t;if(s+t>.96){s*=.9;t*=.9}
      const spot=p.map((x,m)=>x+(q[m]-x)*s+(r[m]-x)*t);
      if(signs.some(([u,y])=>Math.abs(spot[0]-u)<.38&&Math.abs(spot[1]-y)<.28))continue;
      hold(b,part,spot,n,HOLDS[(Math.round(xs.length*seed)+(k>1))%HOLDS.length],.045+.05*chance(seed,k+7),seed+k)
    }
  };
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<ys.length-1;j++){
    const [p,q,r,s]=[at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)],k=i*7+j*13;
    if((i+j)%2){face(p,q,r,tint(i,j),k);face(p,r,s,tint(i,j,1),k+5)}else{face(p,q,s,tint(i,j),k);face(q,r,s,tint(i,j,1),k+5)}
  }
}
// A low cone with a soft edge.
function hold(b,part,p,n,paint,r,turn){
  const a=unit(cross(n,Math.abs(n[1])<.9?[0,1,0]:[1,0,0])),c=cross(n,a),tone=b.rgb(paint),first=b.vertex(part,p.map((x,m)=>x+n[m]*r*.95),n,0,0,tone);
  for(let i=0;i<6;i++){
    const q=turn+i*Math.PI/3,k=r*(1+.35*Math.sin(turn*3+i*2.4)),d=a.map((x,m)=>x*Math.cos(q)+c[m]*Math.sin(q));
    b.vertex(part,p.map((x,m)=>x+d[m]*k+n[m]*.004),unit(d.map((x,m)=>x+n[m]*.7)),0,0,tone);
    part.idx.push(first,first+1+i,first+1+(i+1)%6)
  }
}
export function climbing(b){
  b.in('climb',2);
  // Two flat lanes for the auto belays, and folds between them.
  const u0=-54.6,base=-34.5,deep=base-FACE,xs=[0,.95,1.85,3.25,4.2,5.55,6.95,8,9.1],ys=[0,1.6,3.1,4.9,6.6,8.1,9.35];
  const fold=[[.03,.03,.03,.03,.03,.03,.03],[.45,.7,1.05,.8,1.2,.9,.6],null,null,[1.05,.6,.35,.8,1.3,1.15,.7],null,null,[.5,.95,1.15,.6,.95,1.3,.8],[.03,.03,.03,.03,.03,.03,.03]];
  facets(b,[u0,base],[1,0],[0,-1],xs,ys,(i,j)=>fold[i]?.[j]??deep,(i,j,k)=>[0xf1f0ec,0xe7e6e2,0xa9b2b9,0xdcdedf][i===2||i===5?0:(i*5+j*3+(k?1:0))%4],4);
  for(const u of belays){
    b.box(0xb3202c,u,9.1,FACE-.2,.26,.34,.3);b.rod(0xe7b52c,[u,.9,FACE-.3],[u,8.95,FACE-.3],.012,{n:4,long:3});
    b.sign(u+.42,SIGN,FACE-.012,.5,.3,0,{text:'Auto belay',sub:'Clip in first',bg:'#e7b52c',fg:'#1d1f23'})
  }
  // The bouldering wall leans out over its mats.
  facets(b,[-54.7,-34.4],[0,1],[-1,0],[0,1,2.1,3.2,4.3,5.25],[0,1.3,2.6,4],(i,j)=>i===0||i===5?.03+.1*j:.35+.22*j+.25*((i*3+j)%2),(i,j,k)=>[0x56606b,0xe6e5e1,0xf0efec][(i+j+(k||0))%3],4);
  b.box(0x3c4047,-55.15,4.06,-31.75,1.1,.1,5.3);
  // Nearly flat panels across from it, with the red of the real wall.
  facets(b,[-57.5,-29.25],[0,-1],[1,0],[0,1.4,2.8,4.2,5.6],[0,1.35,2.7,4],(i,j)=>.03+.1*((i*2+j)%3===1),(i,j,k)=>[0xe6e5e1,0xb3202c,0xa9b2b9,0xf0efec][(i*3+j+(k||0))%4],4);
  b.box(0x3c4047,-57.43,4.04,-32.05,.16,.08,5.6);
  // A black board at 40 degrees. Lights show the route.
  const s=Math.sin(40*Math.PI/180),c=Math.cos(40*Math.PI/180),L=2.9,[U,V]=[-56.62,-29.5],along=(k,x,out=0)=>[U+x,.35+k*c-out*s,V-k*s-out*c];
  b.box(0x1b1c20,...along(L/2,0),L,.08,1.66,{turn:-90,tilt:50});
  for(const x of [-.7,.7])b.rod(0x5d626a,along(L,x,-.05),[U+x,.05,V-L*s-.02+2.1],.035,{n:5,long:3});
  const part=b.part('paint');
  for(let j=0;j<9;j++)for(let i=0;i<6;i++){
    const lit=(i*5+j*7)%9===0;b.glow=lit?1.6:0;
    hold(b,part,along(.25+j*.3,-.66+i*.264,.042),[0,-s,-c],lit?[0x58d68a,0x5fb9ee,0xd873d6][j%3]:0x8c9096,.05,i+j)
  }
  b.glow=0
}
