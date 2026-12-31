import * as T from 'three';
import {Batch,shade} from './mesh.js';
import {clamp,closest,dist,mix,wayTo} from './geo.js';
import {common,material,objVert,relief} from './light.js';
import {physicallyBased} from './surface.js';
import {overpasses} from './overpasses.js';

// Standard-gauge North American track dimensions (metres).
// Open-track rails rise gently to match creek.js bridge rails at abutments.
export const GAUGE=1.435;
const HALF_GAUGE=GAUGE*.5;
const HEAD_HALF=.035;
const FOOT_HALF=.066;
const TIE_HALF_LEN=1.28;
const TIE_HALF_W=.105;
const TIE_SPACING=.58;
const TIE_TOP=.024;
const TIE_BOT=-.042;
const RAIL_BASE_OPEN=.022;
const RAIL_HEAD_BOT_OPEN=.076;
const RAIL_TOP_OPEN=.106;
const RAIL_BRIDGE_LIFT=.032; // bridges in creek.js sit at groundY + 0.1385
const RAIL_BASE_CROSS=.006;
const RAIL_TOP_CROSS=.030;
const PLANK_TOP=.022;
const PLANK_BOT=-.018;
const FLANGE_Y=.014;
const TRANSITION=2.8;
const BRIDGE_BLEND=4.0;
const CHUNK=64;
const MAX_STEP=1.25;

// Local material ids dispatched in railFrag.
const TILE_HEAD=1;
const TILE_WEB=2;
const TILE_TIE=3;
const TILE_PLANK=4;
const TILE_FLANGE=5;

const trackSpans=overpasses.filter(o=>o.style==='track'||o.style==='tracks');
const hash=(x,z)=>Math.sin(x*12.9898+z*78.233)*43758.5453%1;
const frac=v=>v-Math.floor(v);

const railFrag=common+physicallyBased+relief+`
varying vec3 vP,vN,vColor;
varying vec2 vUv;
varying float vTile;
void main(){
  float id=floor(vTile+.5);
  vec2 p=vP.xz;
  vec3 n=normalize(vN);
  float d=distance(cameraPosition,vP);
  float close=1.-smoothstep(9.,34.,d);
  vec3 base=vColor;
  vec3 normal=n;
  float rough=.72,cavity=.9,gloss=.35;

  if(id==1.){
    // Wheel-burnished running surface on top of the steel railhead.
    float streak=tex(31.,vec2(vUv.x*.18,vUv.y*3.2)).r-.5;
    float edge=smoothstep(.26,.5,abs(vUv.y-.5));
    vec3 oxide=vec3(.41,.33,.27);
    base=mix(vColor*(.95+.12*streak),oxide,edge*.48);
    normal=surfaceNormal(vP,n,streak*.55-edge*.35,.0012*close);
    rough=mix(.25,.54,edge);
    cavity=.96-.14*edge;
    gloss=mix(1.42,.48,edge);
  }else if(id==2.){
    // Oxidized weathered iron rail web, flared foot and tie plates.
    vec3 mottling=tex(31.,p*1.45).rgb-.5;
    vec3 grain=tex(37.,p*2.15).rgb-.5;
    float rust=smoothstep(-.18,.28,mottling.r+.55*grain.g);
    base=mix(vColor,vColor*vec3(1.15,.85,.70),rust)*(1.+.16*mottling.g+.14*grain.r);
    normal=surfaceNormal(vP,n,mottling.r+grain.b,.0022*close);
    rough=.75+.08*rust;
    cavity=.84;
    gloss=.34-.11*rust;
  }else if(id==3.||id==4.){
    // Weathered dusty creosote crossties (3) and sun-bleached gray-oak crossing planks (4).
    vec2 wuv=id==4.?vec2(vUv.x,vUv.y*.22+.18):vUv;
    vec3 rawWood=mix(tex(12.,wuv).rgb,tex(44.,wuv).rgb*vec3(1.04,.99,.93),.68);
    float luma=dot(rawWood,vec3(.3,.58,.12));
    vec3 age=tex(31.,p*.52).rgb-.5;
    vec3 dust=tex(37.,p*1.45).rgb-.5;
    if(id==4.){
      // Bleached silver-gray weathered timber matching real UW-Madison crossings.
      vec3 bleached=mix(rawWood,vec3(luma*1.12),0.62);
      base=vColor*bleached*(.96+.15*age.g+.09*dust.r);
      float seam=1.-smoothstep(.018,.052,min(vUv.y,1.-vUv.y));
      float wear=smoothstep(-.15,.35,age.r)*close;
      base*=1.-.22*seam-.08*wear;
      vec4 data=properties(12.,wuv);
      normal=texturedNormal(vP,n,wuv,data.xy,.58*close);
      rough=.83;
      cavity=.58+.42*data.a;
      gloss=.18;
    }else{
      // Sun-weathered, ballast-dusted creosote timber crossties.
      vec3 weathered=mix(rawWood,vec3(luma*.95),0.42);
      base=vColor*weathered*(.94+.18*age.g+.12*dust.b);
      vec4 data=properties(12.,wuv);
      normal=texturedNormal(vP,n,wuv,data.xy,.74*close);
      rough=.88;
      cavity=.50+.50*data.a;
      gloss=.14;
    }
  }else{
    // Recessed dark flangeway slot along the inner gauge edge at crossings.
    vec3 grit=tex(37.,p*1.6).rgb;
    base=vColor*(.82+.32*grit);
    rough=.95;
    cavity=.60;
    gloss=.05;
  }

  float sh=visibility(vP,n);
  vec3 c=daylight(base,normal,vP,sh,rough,cavity,gloss);
  gl_FragColor=vec4(fogged(c,vP),1.);
}`;

export function railMaterial(light){
  return material(light?.u||{},objVert,railFrag);
}

// Clip a 2D segment against an oriented rectangle [-l, l] x [-r, r]
// belonging to a track overpass, returning the kept sub-intervals in [0, 1].
function subtractSpan(ax,az,bx,bz,o){
  const u0=(ax-o.x)*o.c+(az-o.z)*o.s,v0=(az-o.z)*o.c-(ax-o.x)*o.s;
  const u1=(bx-o.x)*o.c+(bz-o.z)*o.s,v1=(bz-o.z)*o.c-(bx-o.x)*o.s;
  const du=u1-u0,dv=v1-v0,padR=o.r+.8;
  let t0=0,t1=1;
  for(const [p,q] of [[-du,u0+o.l],[du,o.l-u0],[-dv,v0+padR],[dv,padR-v0]]){
    if(Math.abs(p)<1e-9){if(q<0)return [[0,1]]}
    else{
      const t=q/p;
      if(p<0){if(t>t1)return [[0,1]];if(t>t0)t0=t}
      else{if(t<t0)return [[0,1]];if(t<t1)t1=t}
    }
  }
  if(t0>=t1)return [[0,1]];
  const out=[];
  if(t0>1e-5)out.push([0,t0]);
  if(t1<1-1e-5)out.push([t1,1]);
  return out;
}

export function clipToGroundRuns(p){
  const runs=[];
  let cur=null;
  for(let i=2;i<p.length;i+=2){
    const ax=p[i-2],az=p[i-1],bx=p[i],bz=p[i+1];
    if(dist(ax,az,bx,bz)<1e-4)continue;
    let kept=[[0,1]];
    for(const o of trackSpans){
      const next=[];
      for(const [s,e] of kept){
        const sx=mix(ax,bx,s),sz=mix(az,bz,s),ex=mix(ax,bx,e),ez=mix(az,bz,e);
        for(const [ks,ke] of subtractSpan(sx,sz,ex,ez,o))
          next.push([mix(s,e,ks),mix(s,e,ke)]);
      }
      kept=next;
      if(!kept.length)break;
    }
    for(const [s,e] of kept){
      const sx=mix(ax,bx,s),sz=mix(az,bz,s),ex=mix(ax,bx,e),ez=mix(az,bz,e);
      if(cur&&dist(cur.at(-1)[0],cur.at(-1)[1],sx,sz)<1e-3)cur.push([ex,ez]);
      else{cur=[[sx,sz],[ex,ez]];runs.push(cur)}
    }
  }
  return runs;
}

// Relax small hand-traced OSM node jitters (< 0.45 m) while keeping endpoints
// locked to bridge abutments and preserving large-radius railroad curves.
function smoothRun(run){
  if(run.length<3)return run;
  const pts=run.map(([x,z])=>[x,z]);
  const orig=run.map(([x,z])=>[x,z]);
  for(let pass=0;pass<4;pass++){
    for(let i=1;i<pts.length-1;i++){
      const [ax,az]=pts[i-1],[bx,bz]=pts[i],[cx,cz]=pts[i+1];
      const dx=cx-ax,dz=cz-az,len=Math.hypot(dx,dz);
      if(len<1)continue;
      const t=clamp(((bx-ax)*dx+(bz-az)*dz)/(len*len),.1,.9);
      const px=ax+dx*t,pz=az+dz*t;
      const dev=Math.hypot(bx-px,bz-pz);
      // Only relax small local kinks; preserve true railroad turns.
      if(dev>.55)continue;
      const nx=mix(bx,px,.65),nz=mix(bz,pz,.65);
      if(Math.hypot(nx-orig[i][0],nz-orig[i][1])<=.42){
        pts[i][0]=nx;pts[i][1]=nz;
      }
    }
  }
  return pts;
}

// True when (x, z) falls inside a paved street, sidewalk, bike path or crosswalk.
export function onGradeCrossing(world,x,z){
  for(const r of world.street.get(x,z)){
    const [k,w,m,,rp]=r;
    if(k===7||k===6||w>24||world.overhead.has(rp))continue;
    if(k===8&&m===4)continue;
    if(closest(rp,x,z).dist<=w*.5+.18)return true;
  }
  return false;
}

// Proximity [0..1] to the nearest track overpass abutment for smooth deck-rail matching.
function bridgeApproach(x,z){
  let best=0;
  for(const o of trackSpans){
    const u=(x-o.x)*o.c+(z-o.z)*o.s,v=(z-o.z)*o.c-(x-o.x)*o.s;
    if(Math.abs(v)>o.r+1.4)continue;
    const d=Math.abs(u)-o.l;
    if(d>=-.2&&d<BRIDGE_BLEND){
      const t=clamp(1-Math.max(0,d)/BRIDGE_BLEND);
      best=Math.max(best,t*t*(3-2*t));
    }
  }
  return best;
}

// Sample a continuous clipped track run into dense terrain-following stations,
// refining grade-crossing boundaries so timber planks align flush with pavement.
function sampleRun(world,rawRun,trackIndex){
  const run=smoothRun(rawRun);
  const raw=[];
  let arc=0;
  for(let i=1;i<run.length;i++){
    const [ax,az]=run[i-1],[bx,bz]=run[i];
    const len=dist(ax,az,bx,bz);
    if(len<1e-4)continue;
    const steps=Math.max(1,Math.ceil(len/MAX_STEP));
    let px=ax,pz=az,ps=arc,pc=onGradeCrossing(world,px,pz);
    if(!raw.length)raw.push({x:px,z:pz,s:ps,cross:pc});
    for(let k=1;k<=steps;k++){
      const t=k/steps,nx=mix(ax,bx,t),nz=mix(az,bz,t),ns=arc+len*t;
      const nc=onGradeCrossing(world,nx,nz);
      if(nc!==pc){
        let lo=0,hi=1;
        for(let iter=0;iter<6;iter++){
          const mid=(lo+hi)*.5;
          if(onGradeCrossing(world,mix(px,nx,mid),mix(pz,nz,mid))===pc)lo=mid;
          else hi=mid;
        }
        const f=(lo+hi)*.5;
        const ex=mix(px,nx,f),ez=mix(pz,nz,f),es=mix(ps,ns,f);
        if(es-ps>.03&&ns-es>.03)raw.push({x:ex,z:ez,s:es,cross:pc,edge:true});
      }
      raw.push({x:nx,z:nz,s:ns,cross:nc});
      px=nx;pz=nz;ps=ns;pc=nc;
    }
    arc+=len;
  }
  if(raw.length<2)return [];

  // Mark each interval [i, i+1] as crossing if its midpoint lies on pavement.
  const segCross=new Uint8Array(raw.length-1);
  for(let i=0;i<raw.length-1;i++){
    const a=raw[i],b=raw[i+1];
    segCross[i]=onGradeCrossing(world,(a.x+b.x)*.5,(a.z+b.z)*.5)?1:0;
  }

  // Distance along arc length to nearest crossing interval for smooth rail ramping.
  const dCross=new Float32Array(raw.length).fill(Infinity);
  for(let i=0;i<segCross.length;i++)if(segCross[i]){dCross[i]=0;dCross[i+1]=0}
  for(let i=1;i<raw.length;i++)
    dCross[i]=Math.min(dCross[i],dCross[i-1]+(raw[i].s-raw[i-1].s));
  for(let i=raw.length-2;i>=0;i--)
    dCross[i]=Math.min(dCross[i],dCross[i+1]+(raw[i+1].s-raw[i].s));

  // Compute smooth mitered unit tangents and right-hand normals (right = (-uz, ux)).
  const stations=raw.map((pt,i)=>{
    let ux=0,uz=0;
    if(i>0){
      const dx=pt.x-raw[i-1].x,dz=pt.z-raw[i-1].z,l=Math.hypot(dx,dz);
      if(l>1e-6){ux+=dx/l;uz+=dz/l}
    }
    if(i<raw.length-1){
      const dx=raw[i+1].x-pt.x,dz=raw[i+1].z-pt.z,l=Math.hypot(dx,dz);
      if(l>1e-6){ux+=dx/l;uz+=dz/l}
    }
    const l=Math.hypot(ux,uz)||1;
    ux/=l;uz/=l;
    const rx=-uz,rz=ux;
    const t=clamp(1-dCross[i]/TRANSITION);
    const blend=t*t*(3-2*t);
    const bridge=bridgeApproach(pt.x,pt.z);
    return {x:pt.x,z:pt.z,s:pt.s,ux,uz,rx,rz,blend,bridge};
  });

  const segments=[];
  for(let i=0;i<stations.length-1;i++){
    const a=stations[i],b=stations[i+1];
    if(b.s-a.s<1e-4)continue;
    segments.push({
      a,b,
      cross:!!segCross[i],
      crossStart:!!segCross[i]&&(i===0||!segCross[i-1]),
      crossEnd:!!segCross[i]&&(i===segCross.length-1||!segCross[i+1]),
      trackIndex
    });
  }
  return segments;
}

// Compute the 6-point rail cross-section (right foot -> right head -> top -> left head -> left foot)
// in world coordinates at station st on side (-1 left, +1 right).
function railProfile(world,st,side,fine){
  const cx=st.x+st.rx*side*HALF_GAUGE,cz=st.z+st.rz*side*HALF_GAUGE;
  const gy=world.altitude(cx,cz);
  const b=st.blend,lift=st.bridge*RAIL_BRIDGE_LIFT*(1-b);
  const yTop=gy+mix(RAIL_TOP_OPEN,RAIL_TOP_CROSS,b)+lift;
  const yHeadBot=gy+mix(RAIL_HEAD_BOT_OPEN,RAIL_TOP_CROSS-.015,b)+lift;
  const yBase=gy+mix(RAIL_BASE_OPEN,RAIL_BASE_CROSS,b)+lift;
  const foot=mix(FOOT_HALF,HEAD_HALF,b);
  const pt=(lat,y)=>[cx+st.rx*lat,y,cz+st.rz*lat];
  if(!fine)return [pt(HEAD_HALF,yBase),pt(HEAD_HALF,yTop),pt(-HEAD_HALF,yTop),pt(-HEAD_HALF,yBase)];
  return [
    pt(foot,yBase),pt(HEAD_HALF,yHeadBot),pt(HEAD_HALF,yTop),
    pt(-HEAD_HALF,yTop),pt(-HEAD_HALF,yHeadBot),pt(-foot,yBase)
  ];
}

const HEAD_COL=0xb8bec2;
const WEB_COL=0x5f4a3c;
const TIE_COL=0x6b5f53;
const PLANK_COL=0xaba498;
const FLANGE_COL=0x23201d;

function emitRails(m,world,seg,fine){
  const {a,b}=seg,len=b.s-a.s;
  for(const side of [-1,1]){
    const A=railProfile(world,a,side,fine),B=railProfile(world,b,side,fine);
    if(fine){
      const shadowBase=m.idx.length;
      m.quad(A[0],B[0],B[1],A[1],WEB_COL,TILE_WEB,len,.08,a.s,0);
      m.quad(A[1],B[1],B[2],A[2],WEB_COL,TILE_WEB,len,.04,a.s,0);
      m.quad(A[2],B[2],B[3],A[3],HEAD_COL,TILE_HEAD,len,1,a.s,0);
      m.quad(A[3],B[3],B[4],A[4],WEB_COL,TILE_WEB,len,.04,a.s,0);
      m.quad(A[4],B[4],B[5],A[5],WEB_COL,TILE_WEB,len,.08,a.s,0);
      for(let i=shadowBase;i<m.idx.length;i++)m.shadow.push(m.idx[i]);
    }else{
      m.quad(A[0],B[0],B[1],A[1],WEB_COL,TILE_WEB,len,.1,a.s,0);
      m.quad(A[1],B[1],B[2],A[2],HEAD_COL,TILE_HEAD,len,1,a.s,0);
      m.quad(A[2],B[2],B[3],A[3],WEB_COL,TILE_WEB,len,.1,a.s,0);
    }
  }
}

function emitTies(m,world,seg,fine){
  const {a,b,trackIndex}=seg,len=b.s-a.s;
  const first=Math.ceil(a.s/TIE_SPACING)*TIE_SPACING;
  const dx=(b.x-a.x)/len,dz=(b.z-a.z)/len;
  const rx=-dz,rz=dx;
  const trackBias=(trackIndex%3)*.0008;
  for(let s=first;s<b.s-1e-4;s+=TIE_SPACING){
    const f=(s-a.s)/len;
    const blend=mix(a.blend,b.blend,f);
    const bridge=mix(a.bridge,b.bridge,f);
    // Keep ties continuing cleanly up to crossing planks, lowering smoothly into ballast.
    if(blend>.82)continue;
    const cx=mix(a.x,b.x,f),cz=mix(a.z,b.z,f);
    const yR=world.altitude(cx+rx*HALF_GAUGE,cz+rz*HALF_GAUGE);
    const yL=world.altitude(cx-rx*HALF_GAUGE,cz-rz*HALF_GAUGE);
    const yC=world.altitude(cx,cz);
    const yMid=Math.max(yC-.004,(yR+yL)*.5);
    const slope=(yR-yL)/GAUGE;
    const r=frac(hash(Math.round(cx*4),Math.round(cz*4)));
    const baseTop=mix(TIE_TOP,.014,blend)+bridge*RAIL_BRIDGE_LIFT*(1-blend);
    const topOff=baseTop+(r-.5)*.0035+trackBias;
    const tone=shade(TIE_COL,.88+.20*r);
    const uOff=r*2.7,vOff=.15+frac(r*7.13)*.5;

    const topAt=(along,lat)=>{
      const vx=cx+dx*along+rx*lat,vz=cz+dz*along+rz*lat;
      return [vx,Math.max(yMid+slope*lat+topOff,world.altitude(vx,vz)+.008),vz];
    };
    const tFR=topAt(TIE_HALF_W,TIE_HALF_LEN);
    const tBR=topAt(-TIE_HALF_W,TIE_HALF_LEN);
    const tBL=topAt(-TIE_HALF_W,-TIE_HALF_LEN);
    const tFL=topAt(TIE_HALF_W,-TIE_HALF_LEN);

    // Orient U along the 2.56 m tie length and V across the 0.21 m width so wood grain
    // runs lengthwise along each crosstie with no transverse plank joints.
    if(!fine){
      m.quad(tFR,tFL,tBL,tBR,tone,TILE_TIE,1.6,.14,uOff,vOff);
      continue;
    }

    const botAt=(along,lat)=>{
      const vx=cx+dx*along+rx*lat,vz=cz+dz*along+rz*lat;
      return [vx,Math.min(world.altitude(vx,vz),yMid+slope*lat)+TIE_BOT,vz];
    };
    const bFR=botAt(TIE_HALF_W,TIE_HALF_LEN);
    const bBR=botAt(-TIE_HALF_W,TIE_HALF_LEN);
    const bBL=botAt(-TIE_HALF_W,-TIE_HALF_LEN);
    const bFL=botAt(TIE_HALF_W,-TIE_HALF_LEN);

    const shadowBase=m.idx.length;
    // Top face (+Y): FL -> BL (along -forward? Wait: (BL-FL) x (FR-FL) = (-fwd) x (+right) = +Y! Verify below.)
    // Wait: let's keep winding explicitly outward:
    // (tBL - tBR) = -2*L * right; (tFR - tBR) = +2*W * forward.
    // quad(tFR, tFL, tBL, tBR): b-a = -right (length), d-a = -forward (width) -> (-right) x (-fwd) = right x fwd = +Y!
    m.quad(tFR,tFL,tBL,tBR,tone,TILE_TIE,1.6,.14,uOff,vOff);
    // Front (+forward), Back (-forward), Right (+right), Left (-right)
    m.quad(bFR,bFL,tFL,tFR,shade(tone,.85),TILE_TIE,1.6,.08,uOff,vOff);
    m.quad(bBL,bBR,tBR,tBL,shade(tone,.85),TILE_TIE,1.6,.08,uOff,vOff);
    m.quad(bBR,bFR,tFR,tBR,shade(tone,.80),TILE_TIE,.14,.08,uOff,vOff);
    m.quad(bFL,bBL,tBL,tFL,shade(tone,.80),TILE_TIE,.14,.08,uOff,vOff);
    for(let i=shadowBase;i<m.idx.length;i++)m.shadow.push(m.idx[i]);

    // Oxidized iron tie plates centered beneath each rail.
    for(const side of [-1,1]){
      const lat0=side*HALF_GAUGE,pW=.142,pL=.09;
      const pAt=(along,lat)=>[
        cx+dx*along+rx*lat,
        yMid+slope*lat+topOff+.005,
        cz+dz*along+rz*lat
      ];
      m.quad(
        pAt(-pL,lat0+pW),pAt(pL,lat0+pW),pAt(pL,lat0-pW),pAt(-pL,lat0-pW),
        0x483d35,TILE_WEB,.2,.3,0,0
      );
    }
  }
}

// Flush sun-bleached timber crossing planks with dark flangeways and open pavement center
// (matches the real UW-Madison Union South / Orchard St & street crossings).
function emitCrossing(m,world,seg,fine){
  const {a,b,crossStart,crossEnd}=seg,len=b.s-a.s;
  const pt=(st,lat,h)=>{
    const vx=st.x+st.rx*lat,vz=st.z+st.rz*lat;
    return [vx,world.altitude(vx,vz)+h,vz];
  };
  const innerFlange=HALF_GAUGE-HEAD_HALF-.065; // ~0.6175 m
  const railInner=HALF_GAUGE-HEAD_HALF;        // ~0.6825 m
  const railOuter=HALF_GAUGE+HEAD_HALF+.008;   // ~0.7605 m
  const outerPlank=1.04;
  const outerSkirt=1.09;
  const innerPlank=.365;
  const innerSkirt=.34;

  const strip=(l0,h0,l1,h1,col,tile)=>{
    const hi=Math.max(l0,l1),lo=Math.min(l0,l1);
    const hHi=l0>=l1?h0:h1,hLo=l0>=l1?h1:h0;
    m.quad(pt(a,hi,hHi),pt(b,hi,hHi),pt(b,lo,hLo),pt(a,lo,hLo),col,tile,len*.52,1,a.s*.52,0);
  };

  for(const side of [-1,1]){
    // Outer timber plank flanking the rail.
    strip(side*outerPlank,PLANK_TOP,side*railOuter,PLANK_TOP,PLANK_COL,TILE_PLANK);
    if(fine){
      strip(side*outerSkirt,PLANK_BOT,side*outerPlank,PLANK_TOP,shade(PLANK_COL,.86),TILE_PLANK);
    }
    // Recessed dark flangeway slot right inside the railhead.
    strip(side*railInner,FLANGE_Y,side*innerFlange,FLANGE_Y,FLANGE_COL,TILE_FLANGE);
    // Inner timber plank flanking the flangeway, leaving pavement visible down the center.
    strip(side*innerFlange,PLANK_TOP,side*innerPlank,PLANK_TOP,shade(PLANK_COL,.97),TILE_PLANK);
    if(fine){
      strip(side*innerPlank,PLANK_TOP,side*innerSkirt,.004,shade(PLANK_COL,.88),TILE_PLANK);
    }
    // End-cap bevels where the timber planks meet the ballast.
    if(fine&&crossStart){
      for(const [lA,lB] of [[side*outerPlank,side*railOuter],[side*innerFlange,side*innerPlank]]){
        const hi=Math.max(lA,lB),lo=Math.min(lA,lB);
        m.quad(pt(a,lo,PLANK_BOT),pt(a,hi,PLANK_BOT),pt(a,hi,PLANK_TOP),pt(a,lo,PLANK_TOP),
          shade(PLANK_COL,.80),TILE_PLANK,.2,.08,0,0);
      }
    }
    if(fine&&crossEnd){
      for(const [lA,lB] of [[side*outerPlank,side*railOuter],[side*innerFlange,side*innerPlank]]){
        const hi=Math.max(lA,lB),lo=Math.min(lA,lB);
        m.quad(pt(b,hi,PLANK_BOT),pt(b,lo,PLANK_BOT),pt(b,lo,PLANK_TOP),pt(b,hi,PLANK_TOP),
          shade(PLANK_COL,.80),TILE_PLANK,.2,.08,0,0);
      }
    }
  }
}

function buildChunk(world,light,segments,fine,mat){
  const m=new Batch();
  m.shadow=[];
  for(const seg of segments){
    emitRails(m,world,seg,fine);
    if(seg.cross)emitCrossing(m,world,seg,fine);
    else emitTies(m,world,seg,fine);
  }
  if(!m.idx.length)return null;
  const mesh=m.mesh(mat,false);
  mesh.name='Madison railroad tracks';
  if(m.shadow.length){
    const g=new T.BufferGeometry();
    g.setAttribute('position',mesh.geometry.attributes.position);
    g.setIndex(m.shadow);
    g.boundingSphere=mesh.geometry.boundingSphere;
    const depth=new T.Mesh(g,light?.depth||light?.solid||mat);
    depth.layers.set(1);
    mesh.add(depth);
  }
  return mesh;
}

export class Railroad {
  constructor(scene,world,light){
    this.group=new T.Group();
    this.group.name='Madison railroad tracks';
    scene.add(this.group);
    this.world=world;
    this.light=light;
    this.material=railMaterial(light);
    this.cells=new Map();
    this.active=new Map();
    this.runs=0;
    this.totalLength=0;
    let trackIndex=0;
    for(const road of world.roads){
      if(road[0]!==7||world.overhead.has(road[4]))continue;
      for(const run of clipToGroundRuns(road[4])){
        const segs=sampleRun(world,run,trackIndex++);
        if(!segs.length)continue;
        this.runs++;
        for(const seg of segs){
          this.totalLength+=seg.b.s-seg.a.s;
          const mx=(seg.a.x+seg.b.x)*.5,mz=(seg.a.z+seg.b.z)*.5;
          const key=Math.floor(mx/CHUNK)+','+Math.floor(mz/CHUNK);
          let list=this.cells.get(key);
          if(!list)this.cells.set(key,list=[]);
          list.push(seg);
        }
      }
    }
  }
  remove(key,old){
    if(old.mesh){
      old.mesh.removeFromParent();
      old.mesh.traverse(node=>node.geometry.dispose());
    }
    this.active.delete(key);
  }
  update(x,z,q=1,[u,v]=[0,0]){
    const near=[48,72,96][q],far=[110,155,200][q];
    const needed=new Set();
    let changed=false;
    for(let i=Math.floor((x+Math.min(0,u)-far)/CHUNK);i<=Math.floor((x+Math.max(0,u)+far)/CHUNK);i++){
      for(let j=Math.floor((z+Math.min(0,v)-far)/CHUNK);j<=Math.floor((z+Math.max(0,v)+far)/CHUNK);j++){
        const key=i+','+j;
        const segs=this.cells.get(key);
        if(!segs)continue;
        const a=i*CHUNK,b=j*CHUNK;
        if(wayTo(x,z,[u,v],a,b,CHUNK)>far)continue;
        const d=dist(x,z,clamp(x,a,a+CHUNK),clamp(z,b,b+CHUNK));
        const old=this.active.get(key);
        const fine=d<near+(old?.fine?6:0);
        needed.add(key);
        if(old&&old.fine===fine)continue;
        if(old)this.remove(key,old);
        const mesh=buildChunk(this.world,this.light,segs,fine,this.material);
        if(mesh)this.group.add(mesh);
        this.active.set(key,{mesh,fine});
        changed=true;
      }
    }
    for(const [key,old] of this.active)if(!needed.has(key)){
      this.remove(key,old);
      changed=true;
    }
    return changed;
  }
}
