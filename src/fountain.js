import * as T from 'three';
import {TAU} from './geo.js';
import {common,material} from './light.js';

export const FOUNTAIN_CENTER=Object.freeze({x:81.55,y:4.677,z:178.69});
export const FOUNTAIN_CULL_DIST=145;
export const BASIN_RADIUS=4.28;
export const WATER_Y=.028;
export const JET_COUNT=16;
export const JET_SEGMENTS=28;
export const SPRAY_COUNT=320;

const CULL_DIST_SQ=FOUNTAIN_CULL_DIST*FOUNTAIN_CULL_DIST;
const HIGH_END=2.742,LOW_END=3.584;
const HIGH_PEAK=1.80,LOW_PEAK=1.10;
const NOZZLE_R=.605,NOZZLE_Y=.69;

// Preserve contact-shadow alpha written by opaque world surfaces underneath.
const WATER_BLEND={
  transparent:true,
  depthWrite:false,
  blending:T.CustomBlending,
  blendSrc:T.SrcAlphaFactor,
  blendDst:T.OneMinusSrcAlphaFactor,
  blendSrcAlpha:T.ZeroFactor,
  blendDstAlpha:T.OneFactor
};

// Deterministic PRNG so tests and renders are 100% reproducible.
function mulberry32(seed){
  let a=seed>>>0;
  return()=>{
    a=(a+0x6d2b79f5)>>>0;
    let t=Math.imul(a^(a>>>15),1|a);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;
    return((t^(t>>>14))>>>0)/4294967296
  }
}

function buildBasinGeometry(){
  const segs=48,rings=8;
  const pos=[0,WATER_Y,0],norm=[0,1,0],uv=[0,0],idx=[];
  for(let r=1;r<=rings;r++){
    const frac=r/rings;
    const rad=BASIN_RADIUS*frac;
    for(let i=0;i<segs;i++){
      const a=TAU*i/segs;
      const x=-Math.sin(a)*rad,z=Math.cos(a)*rad;
      pos.push(x,WATER_Y,z);
      norm.push(0,1,0);
      uv.push(x,z);
    }
  }
  for(let i=0;i<segs;i++){
    const next=(i+1)%segs;
    idx.push(0,1+next,1+i);
  }
  for(let r=1;r<rings;r++){
    const row0=1+(r-1)*segs,row1=1+r*segs;
    for(let i=0;i<segs;i++){
      const next=(i+1)%segs;
      const a=row0+i,b=row0+next,c=row1+next,d=row1+i;
      idx.push(a,b,c,a,c,d);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,WATER_Y,0),BASIN_RADIUS+.2);
  return geo
}

function buildJetsGeometry(){
  const pos=[],norm=[],flow=[],idx=[];
  const sides=5;

  // 16 smooth parabolic water streams matching the 16 brass nozzle stubs.
  for(let j=0;j<JET_COUNT;j++){
    const angle=TAU*j/JET_COUNT;
    const dx=-Math.sin(angle),dz=Math.cos(angle);
    const sx=Math.cos(angle),sz=Math.sin(angle);
    const hi=j%2===0;
    const endR=hi?HIGH_END:LOW_END;
    const peak=hi?HIGH_PEAK:LOW_PEAK;
    const baseVertex=pos.length/3;

    for(let i=0;i<=JET_SEGMENTS;i++){
      const t=i/JET_SEGMENTS;
      const r=NOZZLE_R+(endR-NOZZLE_R)*t;
      const y=NOZZLE_Y*(1-t)+peak*4*t*(1-t);
      const cx=dx*r,cz=dz*r;

      // Analytic tangent along the parabola.
      const dr=endR-NOZZLE_R;
      const dy=-NOZZLE_Y+peak*4*(1-2*t);
      const tx=dx*dr,ty=dy,tz=dz*dr;
      const tLen=Math.hypot(tx,ty,tz)||1;
      const Tvx=tx/tLen,Tvy=ty/tLen,Tvz=tz/tLen;

      // Normal in the vertical plane perpendicular to tangent.
      const ux=Tvy*sz-Tvz*0,uy=Tvz*sx-Tvx*sz,uz=Tvx*0-Tvy*sx;
      const uLen=Math.hypot(ux,uy,uz)||1;
      const Uvx=ux/uLen,Uvy=uy/uLen,Uvz=uz/uLen;

      // Crisp pressurized stream near nozzle, gently fanning into aerated spray near splashdown.
      const radius=.016+.022*t*t;
      for(let s=0;s<=sides;s++){
        const theta=s/sides,phi=theta*TAU;
        const c=Math.cos(phi),sn=Math.sin(phi);
        const nx=sx*c+Uvx*sn,ny=Uvy*sn,nz=sz*c+Uvz*sn;
        pos.push(cx+nx*radius,y+ny*radius,cz+nz*radius);
        norm.push(nx,ny,nz);
        flow.push(t,theta,j,peak);
      }
    }
    const stride=sides+1;
    for(let i=0;i<JET_SEGMENTS;i++){
      for(let s=0;s<sides;s++){
        const a=baseVertex+i*stride+s;
        const b=a+1,c=a+stride+1,d=a+stride;
        idx.push(a,d,c,a,c,b);
      }
    }
  }

  // Central vertical aerated plume: inner dense frothy core + outer lacy mist sheath.
  const plumeLayers=[
    {segs:24,sides:12,y0:.56,y1:2.74,rBase:.112,rMid:.148,rTop:.016,id:-1},
    {segs:18,sides:12,y0:.42,y1:2.62,rBase:.215,rMid:.235,rTop:.065,id:-2}
  ];
  for(const L of plumeLayers){
    const baseVertex=pos.length/3;
    for(let i=0;i<=L.segs;i++){
      const t=i/L.segs;
      const y=L.y0+(L.y1-L.y0)*t;
      // Billowing aerated profile with rounded frothy dome crown (no flat cylinder cut).
      const bell=Math.sin(t*Math.PI);
      const crownPinch=t>.84?Math.cos((t-.84)/.16*Math.PI*.5):1;
      const rad=(L.rBase*(1-t)+L.rTop*t+(L.rMid-.5*(L.rBase+L.rTop))*bell)*(.22+.78*crownPinch);
      for(let s=0;s<=L.sides;s++){
        const theta=s/L.sides,phi=theta*TAU;
        const nx=-Math.sin(phi),nz=Math.cos(phi);
        const ny=.18*t+(t>.84?(t-.84)*4.5:0);
        const nLen=Math.hypot(nx,ny,nz);
        pos.push(nx*rad,y,nz*rad);
        norm.push(nx/nLen,ny/nLen,nz/nLen);
        flow.push(t,theta,L.id,L.y1-L.y0);
      }
    }
    const stride=L.sides+1;
    for(let i=0;i<L.segs;i++){
      for(let s=0;s<L.sides;s++){
        const a=baseVertex+i*stride+s;
        const b=a+1,c=a+stride+1,d=a+stride;
        idx.push(a,d,c,a,c,b);
      }
    }
  }

  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  geo.setAttribute('aFlow',new T.Float32BufferAttribute(flow,4));
  geo.setIndex(idx);
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,1.4,0),4.6);
  return geo
}

function buildSprayGeometry(){
  const quad=new T.PlaneGeometry(1,1);
  const geo=new T.InstancedBufferGeometry();
  geo.setAttribute('position',quad.attributes.position);
  geo.setIndex(quad.index);
  quad.dispose();

  const seeds=new Float32Array(SPRAY_COUNT*4);
  const kinds=new Float32Array(SPRAY_COUNT*4);
  const rand=mulberry32(0x120f0a7e);
  let k=0;

  // 144 arc breakup droplets (9 per jet).
  for(let j=0;j<JET_COUNT;j++){
    const angle=TAU*j/JET_COUNT;
    const hi=j%2===0;
    const endR=hi?HIGH_END:LOW_END;
    const peak=hi?HIGH_PEAK:LOW_PEAK;
    for(let n=0;n<9;n++){
      seeds[k*4]=rand();
      seeds[k*4+1]=rand();
      seeds[k*4+2]=rand();
      seeds[k*4+3]=rand();
      kinds[k*4]=0;
      kinds[k*4+1]=angle;
      kinds[k*4+2]=endR;
      kinds[k*4+3]=peak;
      k++;
    }
  }
  // 96 central plume crown droplets & mist puffs.
  for(let n=0;n<96;n++){
    seeds[k*4]=rand();
    seeds[k*4+1]=rand();
    seeds[k*4+2]=rand();
    seeds[k*4+3]=rand();
    kinds[k*4]=1;
    kinds[k*4+1]=rand()*TAU;
    kinds[k*4+2]=.12+rand()*.16;
    kinds[k*4+3]=2.25;
    k++;
  }
  // 80 splashdown bounce droplets & mist (5 per jet).
  for(let j=0;j<JET_COUNT;j++){
    const angle=TAU*j/JET_COUNT;
    const hi=j%2===0;
    const endR=hi?HIGH_END:LOW_END;
    const peak=hi?HIGH_PEAK:LOW_PEAK;
    for(let n=0;n<5;n++){
      seeds[k*4]=rand();
      seeds[k*4+1]=rand();
      seeds[k*4+2]=rand();
      seeds[k*4+3]=rand();
      kinds[k*4]=2;
      kinds[k*4+1]=angle;
      kinds[k*4+2]=endR;
      kinds[k*4+3]=peak;
      k++;
    }
  }

  geo.setAttribute('aSeed',new T.InstancedBufferAttribute(seeds,4));
  geo.setAttribute('aKind',new T.InstancedBufferAttribute(kinds,4));
  geo.instanceCount=SPRAY_COUNT;
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,1.4,0),4.9);
  return geo
}

// ---------------------------------------------------------------------------
// Draw 1: Rippling reflective basin water surface (freezes smoothly in winter)
// ---------------------------------------------------------------------------
const basinVert=`
uniform float time;
uniform vec4 climate;
varying vec2 vLocal;
varying vec3 vWorld;
void main(){
  vec3 pos=position;
  float flowOn=1.-smoothstep(.32,.68,climate.z);
  float r=length(pos.xz);
  float wave=(sin(r*14.-time*6.2)*.004+sin(pos.x*5.2+pos.z*4.7+time*3.4)*.0025)*flowOn*smoothstep(.85,1.4,r)*(1.-smoothstep(3.9,4.28,r));
  pos.y+=wave;
  vec4 w=modelMatrix*vec4(pos,1.);
  vLocal=pos.xz;
  vWorld=w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const basinFrag=common+`
varying vec2 vLocal;
varying vec3 vWorld;

const float PI_F=3.14159265;
const float TAU_F=6.28318530;
const float SECTOR=TAU_F/8.;

// Accumulate concentric splashdown ripples and effervescent foam from the
// nearest 3 sectors of one 8-jet ring (seamless across sector boundaries).
void ringSplash(vec2 q,float ringR,float angleOff,float phaseOff,float flowOn,
                inout vec2 grad,inout float foam,inout float caustic){
  float ang=atan(-q.x,q.y)-angleOff;
  float baseIdx=floor(ang/SECTOR+.5);
  for(int k=-1;k<=1;k++){
    float idx=baseIdx+float(k);
    float a=idx*SECTOR+angleOff;
    vec2 center=vec2(-sin(a),cos(a))*ringR;
    vec2 d=q-center;
    float dist=length(d)+.0001;
    if(dist>2.35)continue;
    float ph=idx*2.39996+phaseOff;
    float wavePhase=dist*25.-time*9.2+ph;
    float env=exp(-dist*1.38)*smoothstep(.025,.14,dist)*flowOn;
    // Analytic wave derivative for crisp, alias-free ripple normals.
    float slope=cos(wavePhase)*env*.165+cos(wavePhase*1.85-time*2.1)*env*.055;
    grad+=(d/dist)*slope;
    caustic+=sin(wavePhase)*env;

    // Animated frothy splashdown ring right where the jet impacts the basin.
    float boil=softNoise(d*14.+vec2(time*1.8,-time*1.4)+ph)*.65+
               softNoise(d*29.-vec2(time*2.9,time*2.3)+ph*1.7)*.35;
    float pulse=.84+.16*sin(time*7.5+ph);
    float core=(1.-smoothstep(.04,.21*pulse,dist))*(.68+.32*boil);
    float lace=smoothstep(.08,.18,dist)*(1.-smoothstep(.18,.40*pulse,dist))*smoothstep(.32,.72,boil+.12*sin(dist*24.-time*8.+ph));
    foam=max(foam,(core*.92+lace*.80)*flowOn);
  }
}

void main(){
  vec2 q=vLocal;
  float r=length(q);
  float ice=smoothstep(.32,.68,climate.z);
  float flowOn=1.-ice;

  vec3 toEye=cameraPosition-vWorld;
  float camDist=length(toEye);
  vec3 view=toEye/max(.001,camDist);

  vec2 grad=vec2(0.);
  float foam=0.;
  float caustic=0.;

  // Central pedestal plume ripples & foam collar.
  float rc=max(0.,r-.88);
  float cEnv=exp(-rc*1.12)*smoothstep(.01,.15,rc)*flowOn;
  float cWave=rc*22.-time*8.4;
  grad+=(q/max(.001,r))*cos(cWave)*cEnv*.19;
  caustic+=sin(cWave)*cEnv;
  float pedNoise=softNoise(q*11.+vec2(time*1.4,-time*1.9))*.6+softNoise(q*24.-time*2.7)*.4;
  float pedCollar=(1.-smoothstep(.90,1.42,r))*smoothstep(.26,.72,pedNoise+.28*(1.-smoothstep(.90,1.18,r)));
  foam=max(foam,pedCollar*.85*flowOn);

  // All 16 jet splashdown rings: 8 inner high (r=2.742) + 8 outer low (r=3.584).
  ringSplash(q,2.742,0.,0.,flowOn,grad,foam,caustic);
  ringSplash(q,3.584,SECTOR*.5,1.73,flowOn,grad,foam,caustic);

  // Fine wind capillary ripples layered over the entire basin.
  vec2 w1=q*3.6+vec2(time*.58,-time*.41);
  vec2 w2=q*7.9-vec2(time*.82,time*.63);
  float n1=softNoise(w1),n2=softNoise(w2);
  float n1x=softNoise(w1+vec2(.08,0.))-n1,n1y=softNoise(w1+vec2(0.,.08))-n1;
  float n2x=softNoise(w2+vec2(.08,0.))-n2,n2y=softNoise(w2+vec2(0.,.08))-n2;
  grad+=(vec2(n1x,n1y)*.72+vec2(n2x,n2y)*.42)*(.25+.75*flowOn);

  // Damping with pixel footprint prevents distant sparkle aliasing.
  float footprint=max(length(dFdx(q)),length(dFdy(q)));
  float damp=1./(1.+footprint*10.);
  vec3 n=normalize(vec3(-grad.x*damp,1.,-grad.y*damp));

  // Shadowing & sunlight visibility on the basin surface.
  float wet=visibility(vWorld,vec3(0.,1.,0.));
  float late=lowSun();

  // Submerged wet stone basin floor + refracted sunlight caustics.
  float wallAO=smoothstep(4.24,3.62,r)*smoothstep(.88,1.28,r);
  vec2 floorP=q-n.xz*.11;
  float stoneTex=.88+.22*softNoise(floorP*2.8)+.08*softNoise(floorP*9.5);
  vec3 deepWater=vec3(.036,.175,.238);
  vec3 shallowWater=vec3(.078,.270,.325);
  vec3 waterBody=mix(deepWater,shallowWater,smoothstep(1.1,3.95,r))*stoneTex;
  waterBody*=.64+.36*wallAO;

  // Underwater sunlight caustic shimmer driven by concentric ripples + capillary waves.
  float cGrid=softNoise(floorP*4.4+vec2(time*.45,-time*.35)+n.xz*1.4)
             *softNoise(floorP*6.2-vec2(time*.52,time*.41)-n.xz*1.2);
  float causticGlow=pow(sat(cGrid*2.1+.28*abs(caustic)),2.5)*wet*flowOn*wallAO;
  vec3 sunTint=mix(vec3(1.,.96,.85),vec3(1.,.74,.42),late);
  waterBody+=sunTint*vec3(.28,.48,.54)*causticGlow*.42;

  // Overcast desaturation and night darkening/streetlamp illumination.
  waterBody=mix(waterBody,vec3(dot(waterBody,vec3(.3,.6,.1)))*vec3(.96,1.06,1.1),.55*climate.x);
  waterBody*=mix(.72+.28*wet,1.,climate.x*.5);

  // Fresnel sky reflection.
  vec3 R=reflect(-view,n);
  vec3 skyRay=normalize(vec3(R.x,max(.04,R.y),R.z));
  vec3 skyRef=skybox(skyRay);
  float ndv=sat(dot(n,view));
  float fres=.05+.76*pow(1.-ndv,4.1);
  fres*=mix(1.,.55,foam);
  vec3 col=mix(waterBody,skyRef,fres);

  // Crisp sunlit specular sparkle across ripple crests (tight highlights without glare blotch).
  vec3 H=normalize(sun+view);
  float ndh=sat(dot(n,H));
  float specTight=pow(ndh,190.)*1.45*damp;
  float specBroad=pow(ndh,34.)*.085;
  col+=sunTint*(specTight+specBroad)*wet*(1.-.65*foam);

  // Effervescent aerated white splash foam rings (lit naturally for day & night).
  exposedSurface=0.;
  vec3 foamBase=litAt(vec3(.90,.95,.98),normalize(vec3(n.x*.35,1.,n.z*.35)),wet,vWorld);
  foamBase+=sunTint*.10*wet*sat(dot(n,sun));
  col=mix(col,foamBase,sat(foam*.92));

  // Winter frosted ice sheet transition when snow covers the campus.
  // Keep exposedSurface=0 so the translucent center ice isn't overwritten by flat snow;
  // blend natural wind-drifted snow around the coping rim and pedestal instead.
  if(ice>.005){
    float frost=softNoise(q*1.5)*.48+softNoise(q*4.9+2.3)*.32+softNoise(q*14.5+.7)*.20;
    float sheen=softNoise(q*vec2(2.4,7.2)+1.1)*.65+softNoise(q*19.+.3)*.35;
    vec3 iceBase=mix(vec3(.34,.48,.58),vec3(.66,.76,.84),frost*.80+.20*sheen);
    iceBase*=.78+.22*wallAO;
    float edgeSnow=smoothstep(2.90,4.12,r)*smoothstep(.26,.68,frost+.30*climate.z);
    float pedSnow=(1.-smoothstep(.90,1.62,r))*smoothstep(.28,.72,frost+.24*climate.z);
    float driftPatch=smoothstep(.66,.90,frost)*smoothstep(1.3,3.5,r)*.48;
    float snowMask=sat(max(max(edgeSnow,pedSnow),driftPatch));
    iceBase=mix(iceBase,vec3(.88,.91,.95),snowMask*.88);
    vec3 iceN=normalize(vec3((frost-.5)*.06,1.,(sheen-.5)*.05));
    vec3 iceLit=litAt(iceBase,iceN,wet,vWorld);
    float iceFres=.08+.52*pow(1.-sat(dot(iceN,view)),3.4)*(1.-snowMask);
    vec3 iceRef=skybox(normalize(reflect(-view,iceN)));
    vec3 iceCol=mix(iceLit,iceRef,iceFres*.50);
    iceCol+=sunTint*pow(sat(dot(iceN,H)),80.)*.48*wet*(1.-snowMask);
    col=mix(col,iceCol,ice);
  }

  gl_FragColor=vec4(fogged(col,vWorld),.111);
}`;

// ---------------------------------------------------------------------------
// Draw 2: Smooth animated parabolic jets + aerated central vertical plume
// ---------------------------------------------------------------------------
const jetsVert=`
attribute vec4 aFlow;
uniform float time;
uniform vec4 climate;
varying vec4 vFlow;
varying vec3 vWorld;
varying vec3 vNorm;
varying float vActive;

void main(){
  float flowOn=1.-smoothstep(.32,.65,climate.z);
  vActive=flowOn;
  if(flowOn<.01){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }

  vec3 pos=position;
  vec3 n=normal;
  float t=aFlow.x;
  float theta=aFlow.y;
  float id=aFlow.z;
  float peak=aFlow.w;

  // Gentle campus breeze across Library Mall.
  vec2 wind=vec2(sin(time*.82)*.052+sin(time*1.87+1.1)*.021,
                 cos(time*.69)*.040+cos(time*1.53+.4)*.016);

  if(id>=0.){
    // 16 parabolic streams: organic per-jet pressure oscillation + traveling wave.
    float ph=id*2.399963;
    float surge=.048*sin(time*3.2+ph)+.026*sin(time*5.9-t*7.2+ph*1.7);
    float arcEnv=4.*t*(1.-t);
    pos.y=(pos.y-${WATER_Y.toFixed(3)})*flowOn+${WATER_Y.toFixed(3)};
    pos.y+=surge*peak*arcEnv*flowOn;

    // Subtle liquid thickening & ripple pulses rushing along the stream.
    float ripple=(sin(t*18.-time*15.5+ph)*.5+.5*sin(t*31.-time*22.+ph*2.3));
    float flare=1.+.16*ripple*(.3+.7*t);
    pos+=n*(.0045*flare*(.4+t));

    // Wind gently pushes higher parts of the arc sideways.
    float sway=t*max(0.,pos.y-.45)*flowOn;
    pos.xz+=wind*sway;
  }else{
    // Central aerated plume: boiling peak height + upward rushing fluted undulations.
    bool outer=id<-1.5;
    float ph=outer?1.9:0.;
    float hPulse=1.+.072*sin(time*3.7+ph)+.041*sin(time*6.4+ph*2.1);
    float baseY=outer?.42:.56;
    float h=(pos.y-baseY)*hPulse*flowOn;
    pos.y=baseY+h;

    float boil=sin(t*13.-time*15.5+theta*18.85+ph)*.5+
               cos(t*21.-time*21.0-theta*12.56)*.5;
    float swell=(outer?.038:.024)*boil*smoothstep(0.,.25,t)*(1.-.35*t);
    pos.xz+=n.xz*swell;

    // Subtle crown sway in the breeze.
    pos.xz+=wind*(h*h*.18);
  }

  vec4 w=modelMatrix*vec4(pos,1.);
  vWorld=w.xyz;
  vNorm=normalize(mat3(modelMatrix)*n);
  vFlow=aFlow;
  // Hide from the below-lake reflection mirror camera.
  gl_Position=cameraPosition.y<0.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*w;
}`;

const jetsFrag=common+`
varying vec4 vFlow;
varying vec3 vWorld;
varying vec3 vNorm;
varying float vActive;

void main(){
  if(vActive<.01)discard;
  float t=vFlow.x;
  float theta=vFlow.y;
  float id=vFlow.z;
  bool isPlume=id<-.5;
  bool isOuterPlume=id<-1.5;

  vec3 view=normalize(cameraPosition-vWorld);
  vec3 n=normalize(vNorm);
  if(!gl_FrontFacing)n=-n;
  float ndv=abs(dot(n,view));
  float ph=isPlume?(isOuterPlume?2.7:0.):id*2.399963;

  // Fast-flowing directional aerated water streaks scrolling along stream.
  float flowSpeed=isPlume?3.6:3.3;
  float uFlow=t*(isPlume?6.5:9.5)-time*flowSpeed+ph;
  float s1=softNoise(vec2(theta*5.0+ph,uFlow*2.4));
  float s2=softNoise(vec2(theta*2.6-ph*.7,uFlow*1.15+3.7));
  float s3=softNoise(vec2(theta*9.0+1.3,uFlow*4.1-time*1.8));
  float streak=s1*.50+s2*.35+s3*.15;

  float alpha;
  float foamAmt;
  if(!isPlume){
    // Soft cylindrical feather so arcs never look like hard plastic tubes.
    float edge=smoothstep(.04,.60,ndv);
    // Coherent glossy core near nozzle breaking into aerated mist droplets toward splashdown.
    float breakup=smoothstep(.44,1.,t);
    float streamMask=mix(.74+.26*streak,smoothstep(.30,.80,streak+.10),breakup);
    float tipFade=smoothstep(0.,.035,t)*(1.-smoothstep(.93,1.,t));
    alpha=edge*streamMask*tipFade*mix(.88,.54,breakup)*vActive;
    foamAmt=mix(.46,.92,breakup)*.72+.28*streak;
  }else if(!isOuterPlume){
    // Dense aerated inner column dissolving organically into boiling crown mist at top.
    float edge=smoothstep(.06,.62,ndv);
    float crown=smoothstep(.68,1.,t);
    float body=mix(.74+.26*streak,smoothstep(.24,.78,streak),crown);
    float tip=smoothstep(0.,.06,t)*(1.-smoothstep(.76,1.,t));
    alpha=edge*body*tip*.90*vActive;
    foamAmt=.74+.26*streak;
  }else{
    // Feathery lacy outer mist veil cascading down the central plume.
    float edge=smoothstep(.05,.68,ndv);
    float mist=smoothstep(.32,.80,streak);
    float tip=smoothstep(0.,.14,t)*(1.-smoothstep(.66,.96,t));
    alpha=edge*mist*tip*.50*vActive;
    foamAmt=.86+.14*streak;
  }

  if(alpha<.02)discard;

  // Optical lighting: luminous aerated aqua-white in sun, cool sky-lit in shade,
  // soft moonlit/streetlamp sheen at night (never glowing neon).
  float wet=visibility(vWorld,n);
  float late=lowSun();
  vec3 sunTint=mix(vec3(1.,.96,.88),vec3(1.,.78,.48),late);

  // Diffuse + internal forward scattering through aerated water bubbles.
  vec3 aqua=vec3(.70,.88,.93);
  vec3 froth=vec3(.96,.99,1.);
  vec3 albedo=mix(aqua,froth,foamAmt);

  // Sky ambient fill + direct sunlight + translucent wrap lighting.
  float wrapSun=sat(dot(n,sun)*.55+.45);
  vec3 skyFill=mix(vec3(.56,.63,.72),vec3(.52,.56,.62),late)*(.92+.14*n.y);
  vec3 direct=sunTint*(.66*wrapSun)*wet;
  // Backlit sunlit rim scatter when looking toward the sun through mist.
  float backLit=pow(sat(dot(-view,sun)),4.)*.38*wet*(1.-ndv*.4);
  vec3 col=albedo*(skyFill+direct)+sunTint*backLit;

  // Grazing Fresnel reflection of the sky + crisp specular catchlight.
  vec3 R=reflect(-view,n);
  vec3 skyRef=skybox(normalize(vec3(R.x,max(.04,R.y),R.z)));
  float fres=.12+.45*pow(1.-ndv,3.);
  col=mix(col,skyRef,fres*.42);

  vec3 H=normalize(sun+view);
  float spec=pow(sat(dot(n,H)),48.)*.72*wet;
  col+=sunTint*spec;

  // fogged() applies climateTone() + night lampLight() + distance haze cleanly.
  gl_FragColor=vec4(fogged(col,vWorld),sat(alpha));
}`;

// ---------------------------------------------------------------------------
// Draw 3: Sparkling GPU water spray & mist droplets (320 instanced billboards)
// ---------------------------------------------------------------------------
const sprayVert=`
attribute vec4 aSeed;
attribute vec4 aKind;
uniform float time;
uniform vec4 climate;
varying vec2 vSt;
varying vec3 vWorld;
varying float vAlpha;
varying float vSpark;

void main(){
  float flowOn=1.-smoothstep(.32,.65,climate.z);
  if(flowOn<.01||cameraPosition.y<0.){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }

  vSt=position.xy*2.;
  float mode=aKind.x;
  float ang=aKind.y;
  float endR=aKind.z;
  float peak=aKind.w;
  vec2 dir=vec2(-sin(ang),cos(ang));
  vec2 side=vec2(cos(ang),sin(ang));

  vec2 wind=vec2(sin(time*.82)*.052+sin(time*1.87+1.1)*.021,
                 cos(time*.69)*.040+cos(time*1.53+.4)*.016);

  vec3 p=vec3(0.);
  float life=0.;
  float size=.04;
  float baseAlpha=.55;
  float spark=.6;

  if(mode<.5){
    // Mode 0: Arc breakup droplets peeling smoothly off the 16 parabolic streams.
    float speed=.72+.58*aSeed.w;
    life=fract(time*speed+aSeed.x);
    float t0=.24+.58*aSeed.y;
    float t=clamp(t0+life*.38,0.,1.05);
    float r=mix(${NOZZLE_R.toFixed(3)},endR,t);
    float y=${NOZZLE_Y.toFixed(3)}*(1.-t)+peak*4.*t*(1.-t);

    // Slight turbulent scatter outward & downward under gravity as droplets detach.
    float scatter=(aSeed.z-.5)*2.;
    float drift=life*life;
    p.xz=dir*(r+drift*(.22+.24*aSeed.w))+side*(scatter*(.04+.18*life))+wind*(life*max(0.,y-.3));
    p.y=max(${WATER_Y.toFixed(3)},y-.85*drift+(aSeed.w-.3)*.12*life);
    p.y=(p.y-${WATER_Y.toFixed(3)})*flowOn+${WATER_Y.toFixed(3)};

    bool isMist=aSeed.z>.65;
    size=isMist?(.085+.095*aSeed.w)*(.6+.75*life):(.028+.036*aSeed.w);
    baseAlpha=isMist?.34:.80;
    spark=isMist?.28:1.;
  }else if(mode<1.5){
    // Mode 1: Central plume crown mist & sparkling umbrella droplets.
    float speed=.62+.54*aSeed.w;
    life=fract(time*speed+aSeed.x);
    float dt=life*1.05;
    float outV=.26+.96*aSeed.y;
    float upV=.55+1.45*aSeed.z;
    float startY=2.12+.64*aSeed.w;
    float rad=endR+outV*dt;
    p.xz=dir*rad+wind*(dt*2.4);
    p.y=max(${WATER_Y.toFixed(3)},startY+upV*dt-3.6*dt*dt);
    p.y=(p.y-${WATER_Y.toFixed(3)})*flowOn+${WATER_Y.toFixed(3)};

    bool isMist=aSeed.z<.44;
    size=isMist?(.13+.15*aSeed.y)*(.55+.85*life):(.030+.042*aSeed.y);
    baseAlpha=isMist?.36:.82;
    spark=isMist?.22:1.;
  }else{
    // Mode 2: Splashdown bounce droplets & fine mist springing up at all 16 impact rings.
    float speed=.95+.75*aSeed.w;
    life=fract(time*speed+aSeed.x);
    float dt=life*.72;
    float burstAng=ang+(aSeed.y-.5)*6.28318530;
    vec2 burstDir=vec2(-sin(burstAng),cos(burstAng));
    float outV=.22+.64*aSeed.z;
    float upV=1.05+1.35*aSeed.w;
    p.xz=dir*endR+burstDir*(outV*dt)+wind*(dt*.5);
    p.y=max(${WATER_Y.toFixed(3)},${WATER_Y.toFixed(3)}+upV*dt-4.6*dt*dt);

    bool isMist=aSeed.z<.40;
    size=isMist?(.11+.13*aSeed.y)*(.5+.8*life):(.028+.034*aSeed.y);
    baseAlpha=isMist?.36:.78;
    spark=isMist?.25:1.;
  }

  float fade=smoothstep(0.,.14,life)*(1.-smoothstep(.68,1.,life));
  vAlpha=baseAlpha*fade*flowOn;
  vSpark=spark;

  vec4 centerW=modelMatrix*vec4(p,1.);
  vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
  vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vec3 worldPos=centerW.xyz+(right*position.x+up*position.y)*size;
  vWorld=worldPos;
  gl_Position=projectionMatrix*viewMatrix*vec4(worldPos,1.);
}`;

const sprayFrag=common+`
varying vec2 vSt;
varying vec3 vWorld;
varying float vAlpha;
varying float vSpark;

void main(){
  float d=length(vSt);
  if(d>1.||vAlpha<.01)discard;
  float soft=pow(1.-d,mix(1.7,2.4,vSpark));
  float alpha=soft*vAlpha;
  if(alpha<.012)discard;

  vec3 view=normalize(cameraPosition-vWorld);
  float wet=visibility(vWorld,vec3(0.,1.,0.));
  float late=lowSun();
  vec3 sunTint=mix(vec3(1.,.97,.90),vec3(1.,.80,.52),late);

  // Subtle sky fill + direct sunlight + sunlit droplet glint.
  vec3 skyFill=mix(vec3(.62,.69,.77),vec3(.56,.60,.66),late);
  float glint=(.45+.55*pow(sat(dot(-view,sun)),3.))*vSpark*wet;
  vec3 col=vec3(.88,.95,.99)*(skyFill+sunTint*(.62*wet+.55*glint));

  gl_FragColor=vec4(fogged(col,vWorld),sat(alpha));
}`;

export class LibraryFountain{
  constructor(scene,light){
    this.scene=scene;
    const group=this.group=new T.Group();
    group.name='Library Mall fountain';
    group.position.set(FOUNTAIN_CENTER.x,FOUNTAIN_CENTER.y,FOUNTAIN_CENTER.z);

    // Draw 1: Animated rippling reflective basin water surface.
    const basinGeo=buildBasinGeometry();
    const basinMat=material(light.u,basinVert,basinFrag,{side:T.FrontSide});
    basinMat.name='Library fountain basin';
    const basin=this.basin=new T.Mesh(basinGeo,basinMat);
    basin.name='Fountain basin water';
    basin.renderOrder=4;

    // Draw 2: Smooth animated parabolic jets + aerated central plume.
    const jetsGeo=buildJetsGeometry();
    const jetsMat=material(light.u,jetsVert,jetsFrag,{...WATER_BLEND,side:T.DoubleSide});
    jetsMat.name='Library fountain jets';
    const jets=this.jets=new T.Mesh(jetsGeo,jetsMat);
    jets.name='Fountain parabolic jets';
    jets.renderOrder=22;

    // Draw 3: Sparkling GPU water spray & mist droplets (1 instanced draw call).
    const sprayGeo=buildSprayGeometry();
    const sprayMat=material(light.u,sprayVert,sprayFrag,{...WATER_BLEND,side:T.DoubleSide});
    sprayMat.name='Library fountain spray';
    const spray=this.spray=new T.Mesh(sprayGeo,sprayMat);
    spray.name='Fountain water spray';
    spray.renderOrder=24;

    group.add(basin,jets,spray);
    group.visible=false;
    scene.add(group);
  }
  update(x,z){
    const dx=x-FOUNTAIN_CENTER.x,dz=z-FOUNTAIN_CENTER.z;
    const near=dx*dx+dz*dz<CULL_DIST_SQ;
    this.group.visible=near;
    return near
  }
  dispose(){
    this.scene?.remove(this.group);
    for(const mesh of [this.basin,this.jets,this.spray]){
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
