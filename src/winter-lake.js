// Winter-only Lake Mendota installations: the iconic UW-Madison Pail & Shovel
// Lady Liberty rising from the frozen lake ice (with a warmly lit night torch)
// and the Memorial Union Winter Carnival / Frozen Assets festival atmosphere.
import * as T from 'three';
import {Batch,rgb,unit,cross,plus} from './mesh.js';
import {PI,TAU,clamp} from './geo.js';

export const WINTER_LIBERTY={
  x:46,z:-34,yaw:.14,
  // Raised right forearm & torch emerge to her right (viewer's left from Terrace).
  torchX:40.75,torchZ:-32.8,torchY:8.25
};

export const WINTER_CARNIVAL_CENTER={x:48,z:-26,radius:58};

// Shared night light emitters used by NightLights (glows + lamp map) and both
// lake ice shaders so Lady Liberty's torch and carnival fire pits cast warm
// flickering pools across the frozen surface at dusk and night.
export const WINTER_LAKE_LIGHTS=[
  {x:WINTER_LIBERTY.torchX,y:0,z:WINTER_LIBERTY.torchZ,height:8.25,power:1.35,glow:3.6,color:[1,.72,.28],flicker:1},
  {x:33,y:0,z:-17,height:1.35,power:.85,glow:1.8,color:[1,.54,.18],flicker:.85},
  {x:60,y:0,z:-17,height:1.35,power:.85,glow:1.8,color:[1,.54,.18],flicker:.85},
  {x:37,y:0,z:-6,height:3.55,power:.5,glow:.95,color:[1,.82,.52],flicker:0},
  {x:55,y:0,z:-6,height:3.55,power:.5,glow:.95,color:[1,.82,.52],flicker:0},
  {x:27,y:0,z:-6,height:3.55,power:.45,glow:.9,color:[1,.82,.52],flicker:0},
  {x:65,y:0,z:-6,height:3.55,power:.45,glow:.9,color:[1,.82,.52],flicker:0}
];

const TENTS=[
  {x:19.5,z:-14.5,rot:.16,canopy:0xb81722,trim:0xf3eee4},
  {x:24.8,z:-22.5,rot:.42,canopy:0xf3eee4,trim:0xb81722},
  {x:13.2,z:-22.2,rot:-.18,canopy:0xb81722,trim:0xf3eee4}
];
const FIRE_PITS=[
  {x:33,z:-17,yaw:.35},
  {x:60,z:-17,yaw:-.45}
];
// Flanking bunting posts frame the entrance plaza while keeping the center
// sightline from Memorial Union Terrace & Lakeside Steps to Lady Liberty clear.
const POSTS=[
  [27,-6],[37,-6],[36,-15],[26,-15],
  [55,-6],[65,-6],[64,-15],[56,-15]
];
const RINK={x:76,z:-25,rx:10.4,rz:6.2};
const KITE_SPECS=[
  {ax:74,az:-44,h:14.5,dx:4.2,dz:-5.5,color:0xc51924,accent:0xf4efe4,shape:'diamond',phase:.4},
  {ax:89,az:-36,h:18.2,dx:5.1,dz:-6.4,color:0xe5a823,accent:0x1f4e8c,shape:'delta',phase:1.7},
  {ax:16,az:-34,h:13.0,dx:3.8,dz:-4.8,color:0x2b6cb0,accent:0xf6f2e8,shape:'diamond',phase:2.8},
  {ax:24,az:-46,h:19.5,dx:5.6,dz:-7.0,color:0xd94e28,accent:0xf2c94c,shape:'delta',phase:4.1},
  {ax:63,az:-49,h:16.4,dx:4.8,dz:-6.0,color:0x1f8a70,accent:0xf7f3e8,shape:'diamond',phase:5.2},
  {ax:84,az:-14,h:11.6,dx:3.2,dz:-4.2,color:0xc51924,accent:0xf2c94c,shape:'delta',phase:.9},
  {ax:56,az:-54,h:21.0,dx:6.0,dz:-7.5,color:0x7b3fa0,accent:0xf4efe4,shape:'diamond',phase:3.5}
];

export function registerWinterCollisions(world){
  if(!world?.circle||world._winterCollisions)return;
  world._winterCollisions=true;
  const add=(x,z,r,height=Infinity)=>world.circle(x,z,r,'winterObject',{height});
  // Lady Liberty head/shoulders mound & emerging torch forearm mound.
  add(WINTER_LIBERTY.x,WINTER_LIBERTY.z,3.4);
  add(WINTER_LIBERTY.torchX,WINTER_LIBERTY.torchZ,1.45);
  // Warming fire pits & benches around them.
  for(const pit of FIRE_PITS){
    add(pit.x,pit.z,.95,1.1);
    for(const a of [-1.25,0,1.25]){
      const ang=pit.yaw+PI+a;
      add(pit.x+Math.sin(ang)*2.55,pit.z+Math.cos(ang)*2.55,.55,.55)
    }
  }
  // Festival canopy tents (counter & four corner posts).
  for(const t of TENTS){
    const c=Math.cos(t.rot),s=Math.sin(t.rot);
    const pt=(u,v)=>[t.x+u*c-v*s,t.z+u*s+v*c];
    for(const sx of [-1.65,1.65])for(const sz of [-1.65,1.65])add(...pt(sx,sz),.24);
    for(const u of [-.9,0,.9])add(...pt(u,.75),.52,.95)
  }
  // Entrance archway posts & welcome sign.
  for(const [x,z] of POSTS)add(x,z,.24);
  add(35.8,-7.4,.68,2.1);
  // Pond-hockey goals at both ends of the cleared rink.
  for(const side of [-1,1]){
    const gx=RINK.x+side*8.6;
    add(gx,RINK.z-.7,.38,1.2);
    add(gx,RINK.z,.42,1.2);
    add(gx,RINK.z+.7,.38,1.2)
  }
}

// Helper to loft stacked elliptical/organic profiles with smooth vertex normals.
function loft(m,sections,n,color,tile=0){
  const start=m.tile.length;
  for(let i=0;i<sections.length;i++){
    const s=sections[i];
    const [cx,cy,cz,rx,rz,cHex=color]=s;
    const prev=sections[Math.max(0,i-1)],next=sections[Math.min(sections.length-1,i+1)];
    const dy=Math.max(.02,next[1]-prev[1]);
    const drx=(next[3]-prev[3])/dy,drz=(next[4]-prev[4])/dy;
    const col=rgb(cHex);
    for(let j=0;j<=n;j++){
      const a=j*TAU/n,cs=Math.cos(a),sn=Math.sin(a);
      const px=cx+rx*cs,pz=cz+rz*sn;
      const nx=cs/Math.max(.04,rx),nz=sn/Math.max(.04,rz);
      const ny=-(drx*cs*cs+drz*sn*sn)/Math.max(.04,Math.hypot(rx,rz));
      m.v([px,cy,pz],unit([nx,ny,nz]),col,j/n,i/(sections.length-1),tile);
      if(i&&j){
        const k=start+i*(n+1)+j;
        m.idx.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
      }
    }
  }
}

function snowDriftCollar(m,cx,cz,r,lobes,seed){
  // Organic wind-packed snowdrift collar and smooth glazed ice shelf around emerging sculpture.
  m.oval(cx,.04,cz,r*1.16,.24,r*1.10,0xe2ebf3,16,5);
  for(let i=0;i<lobes;i++){
    const a=i*TAU/lobes+seed;
    const dist=r*(.76+.18*Math.sin(i*2.7+seed));
    const sx=cx+Math.cos(a)*dist,sz=cz+Math.sin(a)*dist;
    const rx=.52+.28*Math.abs(Math.sin(i*1.7+seed));
    const ry=.18+.14*Math.abs(Math.cos(i*2.3+seed));
    const col=i%4===0?0xc6dce9:0xe6eff6;
    m.oval(sx,ry*.45,sz,rx,ry,rx*.82,col,8,4)
  }
}

function buildLadyLiberty(statueBatch,torchMat,lanternMat){
  const copper=0x5ca08b,copperHi=0x70b49f,copperLo=0x45806e,copperDark=0x2a5347,gold=0xc89a42;
  const {x:lx,z:lz,yaw,torchX,torchZ}=WINTER_LIBERTY;

  // Soft wind-packed snowdrift & ice collar where Lady Liberty emerges from Lake Mendota.
  snowDriftCollar(statueBatch,lx,lz,3.15,14,.4);

  statueBatch.at(lx,0,lz,yaw);

  // Broad draped neoclassical upper chest & shoulders emerging from the snow.
  loft(statueBatch,[
    [0,-.05,0,3.05,1.65,copperLo],
    [0,.36,0,2.85,1.52,copper],
    [0,.86,.02,2.45,1.32,copper],
    [0,1.38,.05,1.90,1.06,copperHi],
    [0,1.76,.06,1.26,.82,copper],
    [0,1.98,.06,.74,.64,copperLo]
  ],22,copper);

  // Smooth fluted neoclassical drapery folds sweeping across shoulders & chest.
  for(let i=-6;i<=6;i++){
    const f=i/6;
    const bx=f*2.42,bz=.86*Math.sqrt(Math.max(.08,1-f*f*.85));
    const tx=f*1.04,tz=.62*Math.sqrt(Math.max(.14,1-f*f*.72));
    statueBatch.tube([bx,.12,bz],[tx,1.78,tz],.15,.095,i%2?copperHi:copperLo,7);
    statueBatch.tube([bx,.12,-bz*.92],[tx,1.76,-tz*.9],.14,.09,i%2?copper:copperLo,6)
  }
  // Draped V-collar hem framing the base of the neck cleanly.
  statueBatch.tube([-.88,1.66,.54],[0,1.42,.86],.10,.095,copperHi,7,0,0,true);
  statueBatch.tube([.88,1.66,.54],[0,1.42,.86],.10,.095,copperHi,7,0,0,true);

  // Graceful classical neck with subtle collar taper.
  loft(statueBatch,[
    [0,1.90,.04,.72,.64,copperLo],
    [0,2.34,.06,.57,.56,copper],
    [0,2.78,.08,.54,.54,copper],
    [0,3.12,.10,.60,.60,copperHi]
  ],16,copper);

  // Sculpted Greco-Roman head (smooth classical proportions facing +z -> Terrace).
  loft(statueBatch,[
    [0,3.04,.24,.40,.54,copperLo],
    [0,3.30,.22,.59,.74,copper],
    [0,3.66,.16,.73,.88,copper],
    [0,4.08,.10,.80,.94,copperHi],
    [0,4.48,.05,.82,.94,copperHi],
    [0,4.84,.01,.78,.90,copper],
    [0,5.16,-.03,.62,.74,copper],
    [0,5.38,-.05,.32,.40,copperHi]
  ],22,copper);

  // Classical facial plane: serene sculpted chin, lips, straight nose bridge, brow & eyes.
  statueBatch.oval(0,3.26,.82,.24,.17,.17,copperHi,9,5);
  // Sculpted classical upper & lower lips sitting cleanly on the lower face.
  statueBatch.oval(0,3.60,1.02,.20,.052,.075,copperLo,9,4);
  statueBatch.oval(0,3.53,1.01,.17,.048,.070,copperHi,9,4);
  // Classical straight Greco-Roman nose bridge & tip.
  statueBatch.tube([0,4.34,1.02],[0,3.86,1.21],.082,.105,copperHi,7,0,0,true);
  statueBatch.oval(0,3.83,1.14,.125,.072,.095,copper,8,4);
  // Continuous arched classical brow ridge.
  statueBatch.tube([-.48,4.38,.90],[0,4.41,1.02],.075,.082,copperHi,6,0,0,true);
  statueBatch.tube([.48,4.38,.90],[0,4.41,1.02],.075,.082,copperHi,6,0,0,true);
  for(const s of [-1,1]){
    // Recessed classical almond eye & sculpted upper/lower eyelids.
    statueBatch.oval(s*.29,4.20,.96,.155,.078,.055,copperDark,8,4);
    statueBatch.oval(s*.29,4.24,.99,.15,.034,.052,copperHi,7,3);
    statueBatch.oval(s*.29,4.16,.98,.13,.028,.045,copper,7,3);
    // Flowing swept-back wavy Greco-Roman hair framing temples and cheeks.
    for(let k=0;k<4;k++){
      const y=4.56-k*.30,z=.46-k*.18,rx=.85-k*.03;
      statueBatch.tube([s*(.50+k*.05),y,.64-k*.06],[s*rx,y-.15,z-.44],.16,.19,k%2?copper:copperLo,7,0,0,true)
    }
    statueBatch.tube([s*.74,3.76,-.18],[s*.34,3.56,-.86],.22,.18,copperLo,7,0,0,true)
  }
  // Classic rear chignon hair bun.
  statueBatch.oval(0,3.62,-.94,.50,.42,.40,copperLo,11,6);
  statueBatch.oval(0,4.12,-.80,.62,.50,.45,copper,11,6);

  // Iconic Seven-Spike Crown Diadem Band wrapping forehead & temples.
  const crownY=4.74,crownR=.92,tilt=.19;
  const bandPts=[];
  for(let i=0;i<=16;i++){
    const a=-PI*.68+i*PI*1.36/16;
    const bx=Math.sin(a)*crownR,bz=Math.cos(a)*crownR+.08;
    const by=crownY+.24*Math.cos(a);
    bandPts.push([bx,by,bz,a])
  }
  for(let i=0;i<bandPts.length-1;i++){
    const [x0,y0,z0,a0]=bandPts[i],[x1,y1,z1,a1]=bandPts[i+1];
    const rOut=1.08,hBand=.42;
    const p0=[x0,y0,z0],p1=[x1,y1,z1];
    const p2=[x1*rOut,y1+hBand,z1*rOut+tilt*.35],p3=[x0*rOut,y0+hBand,z0*rOut+tilt*.35];
    const n=unit([Math.sin((a0+a1)*.5),.25,Math.cos((a0+a1)*.5)]);
    statueBatch.quad(p0,p1,p2,p3,copperHi,0,1,1,0,0,n);
    statueBatch.tube(p0,p1,.058,.058,copperLo,5);
    statueBatch.tube(p3,p2,.068,.068,copperHi,5);
    if(i>=2&&i<=13){
      const wx=(x0+x1)*.52,wy=(y0+y1)*.5+hBand*.52,wz=(z0+z1)*.52+.04;
      statueBatch.box(wx,wy,wz,.092,.14,.092,copperDark)
    }
  }

  // Seven bold radiating crown spikes fanning outward & upward.
  const spikeAngles=[-64,-42.5,-21,0,21,42.5,64].map(d=>d*PI/180);
  for(const [idx,ang] of spikeAngles.entries()){
    const len=idx===3?2.32:idx===2||idx===4?2.18:idx===1||idx===5?2.04:1.92;
    const bx=Math.sin(ang)*.96,bz=Math.cos(ang)*.92+.10;
    const by=crownY+.34+.22*Math.cos(ang);
    const dir=unit([Math.sin(ang)*1.04,.82+.18*Math.cos(ang),Math.cos(ang)*.46]);
    const tip=plus([bx,by,bz],dir,len);
    const side=unit(cross(dir,[0,0,1]));
    const fwd=unit(cross(side,dir));
    const w=.165,d=.085;
    const base=[
      plus([bx,by,bz],side,w),
      plus([bx,by,bz],fwd,d),
      plus([bx,by,bz],side,-w),
      plus([bx,by,bz],fwd,-d)
    ];
    for(let k=0;k<4;k++){
      const a=base[k],b=base[(k+1)%4];
      statueBatch.tri(a,b,tip,k%2?copperHi:copper)
    }
  }
  statueBatch.at();

  // Separate emerging right forearm, draped cuff, sculpted fist & raised Torch!
  snowDriftCollar(statueBatch,torchX,torchZ,1.45,10,1.9);
  statueBatch.at(torchX,0,torchZ,yaw-.10);
  // Draped toga sleeve cuff & tapered classical forearm rising from the ice.
  loft(statueBatch,[
    [0,-.04,0,.92,.84,copperLo],
    [0,.55,0,.78,.72,copper],
    [0,1.25,0,.58,.54,copperHi],
    [0,2.15,0,.44,.42,copper],
    [0,3.15,0,.35,.33,copperHi],
    [0,3.45,0,.33,.32,copper]
  ],14,copper);
  // Draped fabric ridges along the lower sleeve cuff.
  for(let k=0;k<6;k++){
    const a=k*TAU/6;
    statueBatch.tube([Math.cos(a)*.80,.08,Math.sin(a)*.74],[Math.cos(a)*.46,1.65,Math.sin(a)*.42],.095,.055,k%2?copperHi:copperLo,5)
  }
  // Sculpted hand & wrapped fingers gripping the torch handle (elongated grip, not a ball).
  loft(statueBatch,[
    [0,3.42,0,.33,.31,copperLo],
    [0,3.62,.02,.41,.36,copper],
    [0,3.92,.03,.42,.37,copperHi],
    [0,4.22,.02,.37,.33,copper],
    [0,4.38,0,.29,.27,copperLo]
  ],12,copper);
  for(let f=0;f<4;f++){
    const fy=3.60+f*.165;
    statueBatch.tube([-.28,fy,.26],[.28,fy,.28],.075,.07,f%2?copperHi:copper,6,0,0,true)
  }
  statueBatch.tube([-.34,3.64,-.08],[-.08,4.14,.30],.085,.072,copperHi,6,0,0,true);

  // Flared fluted copper torch handle & octagonal observation balcony.
  loft(statueBatch,[
    [0,3.10,0,.20,.20,copperDark],
    [0,4.35,0,.25,.25,copper],
    [0,5.05,0,.36,.36,copperHi],
    [0,5.52,0,.82,.82,copper],
    [0,5.74,0,.98,.98,copperHi],
    [0,5.88,0,.90,.90,copperLo]
  ],12,copper);
  // Balcony railing ring & 8 corner balusters + bronze lantern mullions.
  statueBatch.ring(0,6.32,0,.92,.045,copperDark,16,5);
  for(let i=0;i<8;i++){
    const a=i*TAU/8,px=Math.cos(a)*.90,pz=Math.sin(a)*.90;
    statueBatch.cyl(px,6.08,pz,.032,.48,copperDark,5);
    const mx=Math.cos(a)*.48,mz=Math.sin(a)*.48;
    statueBatch.tube([mx,5.86,mz],[mx*1.12,7.36,mz*1.12],.034,.028,gold,5)
  }
  // Ornate upper torch crown collar below the flame.
  loft(statueBatch,[
    [0,7.22,0,.54,.54,gold],
    [0,7.40,0,.66,.66,copperHi],
    [0,7.52,0,.48,.48,gold]
  ],12,gold);
  statueBatch.at();

  // Glowing torch lantern chamber + sculpted multi-tongued golden flame.
  const flameGroup=new T.Group();
  flameGroup.name='Lady Liberty torch flame';
  flameGroup.position.set(torchX,7.42,torchZ);

  const lanternGeo=new T.CylinderGeometry(.49,.43,1.40,8);
  const lanternMesh=new T.Mesh(lanternGeo,lanternMat);
  lanternMesh.position.set(0,-.75,0);
  lanternMesh.name='Torch lantern glass';
  flameGroup.add(lanternMesh);

  const flameBatch=new Batch();
  loft(flameBatch,[
    [0,0,0,.40,.40,0xffffff],
    [0,.30,0,.54,.50,0xffffff],
    [.05,.70,.02,.46,.42,0xffffff],
    [-.04,1.12,.03,.29,.27,0xffffff],
    [.06,1.48,-.02,.13,.12,0xffffff],
    [.02,1.78,0,.02,.02,0xffffff]
  ],12,0xffffff);
  for(let i=0;i<5;i++){
    const a=i*TAU/5+.3,bx=Math.cos(a)*.27,bz=Math.sin(a)*.27;
    const h=.88+.28*(i%2);
    flameBatch.tube([bx,.12,bz],[bx*.42+.07*Math.sin(a*2),h,bz*.42],.16,.025,0xffffff,6,0,0,true)
  }
  const outerFlame=new T.Mesh(flameBatch.geometry(),torchMat.outer);
  outerFlame.name='Torch outer flame';
  flameGroup.add(outerFlame);

  const coreGeo=new T.ConeGeometry(.24,1.24,8);
  coreGeo.translate(0,.62,0);
  const innerFlame=new T.Mesh(coreGeo,torchMat.inner);
  innerFlame.name='Torch flame core';
  flameGroup.add(innerFlame);

  return {flameGroup,outerFlame,innerFlame,lanternMesh}
}

function welcomeSignTexture(){
  if(typeof document==='undefined')return null;
  const c=document.createElement('canvas');
  c.width=1024;c.height=512;
  const g=c.getContext('2d');
  g.fillStyle='#f4efe3';g.fillRect(0,0,1024,512);
  g.strokeStyle='#a81622';g.lineWidth=18;g.strokeRect(18,18,988,476);
  g.fillStyle='#b81722';g.fillRect(28,28,968,162);
  g.fillStyle='#f7f3e8';g.textAlign='center';g.textBaseline='middle';
  g.font='800 72px sans-serif';
  g.fillText('UW WINTER CARNIVAL',512,110);
  g.fillStyle='#1f3246';
  g.font='700 58px sans-serif';
  g.fillText('FROZEN LAKE MENDOTA',512,272);
  g.fillStyle='#4a6178';
  g.font='600 36px sans-serif';
  g.fillText('LADY LIBERTY  ·  KITES ON MENDOTA  ·  POND HOCKEY',512,374);
  g.fillStyle='#b81722';
  g.font='700 30px sans-serif';
  g.fillText('MEMORIAL UNION TERRACE  ·  MADISON, WI',512,442);
  const tex=new T.CanvasTexture(c);
  tex.anisotropy=4;
  return tex
}

function buildFireTongues(mat){
  // Multi-tongued irregular campfire cluster instead of a single smooth cone.
  const b=new Batch();
  const tongues=[
    [0,0,0,.22,.92,.04,-.02],
    [.18,.02,.10,.15,.68,.07,.05],
    [-.17,.02,.11,.14,.64,-.06,.04],
    [.05,.02,-.18,.15,.72,.03,-.06],
    [-.12,.02,-.14,.13,.56,-.05,-.04]
  ];
  for(const [x,y,z,r,h,tx,tz] of tongues){
    b.tube([x,y,z],[x+tx,y+h,z+tz],r,.018,0xffffff,6,0,0,true)
  }
  return new T.Mesh(b.geometry(),mat)
}

function buildCarnival(solidBatch,fireMat){
  const timber=0x7c5b3e,cedar=0x9c724c,iron=0x2c3035,steel=0xb9bec2,snow=0xe6eef5;
  const badgerRed=0xc01924,cream=0xf3eee4,gold=0xe6b132,skyBlue=0x3d7fb8;

  // 1. Festival warming canopy tents & hot-cocoa booths.
  for(const t of TENTS){
    solidBatch.at(t.x,0,t.z,t.rot);
    const half=1.72,eave=2.36,peak=3.42;
    for(const sx of [-half,half])for(const sz of [-half,half]){
      solidBatch.cyl(sx,eave*.5,sz,.042,eave,steel,6);
      solidBatch.box(sx,.11,sz,.28,.22,.28,0x373c42)
    }
    const corners=[[-half,eave,-half],[half,eave,-half],[half,eave,half],[-half,eave,half]];
    const apex=[0,peak,0];
    for(let i=0;i<4;i++){
      const a=corners[i],b=corners[(i+1)%4];
      solidBatch.tri(a,b,apex,i%2?t.trim:t.canopy);
      solidBatch.quad([a[0],eave-.34,a[2]],[b[0],eave-.34,b[2]],b,a,t.canopy)
    }
    solidBatch.box(0,.84,.72,2.45,.07,.76,cedar);
    solidBatch.box(0,.42,.72,2.32,.78,.68,t.trim);
    for(const cx of [-.68,.58]){
      solidBatch.cyl(cx,1.08,.72,.13,.42,steel,8);
      solidBatch.cyl(cx,1.31,.72,.14,.05,iron,8)
    }
    for(const cx of [-.12,.14,.32])solidBatch.cyl(cx,.95,.82,.045,.14,badgerRed,6);
    solidBatch.at()
  }

  // 2. Flanking festival posts & overhead bunting strings (leaving central Lady Liberty view open!).
  for(const [px,pz] of POSTS){
    solidBatch.cyl(px,1.82,pz,.09,3.64,timber,8);
    solidBatch.oval(px,.08,pz,.34,.14,.34,snow,8,3);
    solidBatch.oval(px,3.66,pz,.12,.14,.12,0xfff2d2,8,4)
  }
  const buntingRuns=[
    [POSTS[0],POSTS[1]],[POSTS[1],POSTS[2]],[POSTS[2],POSTS[3]],
    [POSTS[4],POSTS[5]],[POSTS[5],POSTS[6]],[POSTS[6],POSTS[7]]
  ];
  const flagColors=[badgerRed,cream,gold,skyBlue];
  for(const [ri,[[ax,az],[bx,bz]]] of buntingRuns.entries()){
    const segs=12;
    const len=Math.hypot(bx-ax,bz-az);
    const ux=(bx-ax)/len,uz=(bz-az)/len;
    let prev=[ax,3.52,az];
    for(let i=1;i<=segs;i++){
      const f=i/segs;
      const cur=[ax+(bx-ax)*f,3.52-.54*4*f*(1-f),az+(bz-az)*f];
      solidBatch.tube(prev,cur,.012,.012,iron,4);
      if(i<segs){
        const mid=[(prev[0]+cur[0])*.5,(prev[1]+cur[1])*.5,(prev[2]+cur[2])*.5];
        const tip=[mid[0]+uz*.06,mid[1]-.40,mid[2]-ux*.06];
        solidBatch.tri(prev,cur,tip,flagColors[(i+ri)%flagColors.length])
      }
      prev=cur
    }
  }

  // 3. Welcome sign frame flanking the Lakeside Steps entrance.
  solidBatch.at(35.8,0,-7.4,.34);
  for(const sx of [-1.18,1.18])solidBatch.cyl(sx,1.08,0,.065,2.16,timber,7);
  solidBatch.box(0,1.46,0,2.52,1.26,.09,timber);
  solidBatch.at();

  // 4. Two warming fire pits with cedar benches & multi-tongued animated flames.
  const fireFlames=[];
  for(const pit of FIRE_PITS){
    solidBatch.at(pit.x,0,pit.z,pit.yaw);
    solidBatch.cyl(0,.04,0,1.18,.08,0x6e553d,12);
    solidBatch.cyl(0,.28,0,.78,.28,iron,14,.58);
    solidBatch.cyl(0,.44,0,.84,.06,0x3c4147,14,.80);
    for(let k=0;k<5;k++){
      const a=k*TAU/5+.2;
      solidBatch.tube([Math.cos(a)*.46,.42,Math.sin(a)*.46],[-Math.cos(a)*.12,.70,-Math.sin(a)*.12],.07,.055,k%2?0x6d4b31:0xcdc5b8,5)
    }
    for(const a of [-1.25,0,1.25]){
      const ang=PI+a;
      solidBatch.at(pit.x+Math.sin(ang)*2.55,0,pit.z+Math.cos(ang)*2.55,pit.yaw+ang+PI);
      solidBatch.box(0,.46,0,1.76,.08,.44,cedar);
      for(const lx of [-.68,.68])solidBatch.box(lx,.22,0,.12,.44,.38,timber);
      solidBatch.at()
    }
    const g=new T.Group();
    g.position.set(pit.x,.48,pit.z);
    const embers=new T.Mesh(new T.CylinderGeometry(.50,.56,.10,12),fireMat.embers);
    const outer=buildFireTongues(fireMat.outer);
    const inner=buildFireTongues(fireMat.inner);
    inner.scale.set(.62,.68,.62);
    inner.rotation.y=.8;
    g.add(embers,outer,inner);
    fireFlames.push({g,outer,inner,phase:pit.x*.37});
    solidBatch.at()
  }

  // 5. Cleared skating & pond-hockey rink (snow berms + two red hockey goals + benches).
  const segs=36;
  for(let i=0;i<segs;i++){
    const a0=i*TAU/segs,a1=(i+1)*TAU/segs,am=(a0+a1)*.5;
    if(Math.abs(am-PI*.5)<.22||Math.abs(am-PI)<.24)continue;
    const x0=RINK.x+Math.cos(a0)*RINK.rx,z0=RINK.z+Math.sin(a0)*RINK.rz;
    const x1=RINK.x+Math.cos(a1)*RINK.rx,z1=RINK.z+Math.sin(a1)*RINK.rz;
    solidBatch.tube([x0,.16,z0],[x1,.16,z1],.42,.42,snow,6)
  }
  for(const side of [-1,1]){
    const gx=RINK.x+side*8.4;
    solidBatch.at(gx,0,RINK.z,side>0?-PI/2:PI/2);
    const hw=.92,h=1.18,d=.64;
    solidBatch.tube([-hw,0,0],[-hw,h,0],.038,.038,badgerRed,6);
    solidBatch.tube([hw,0,0],[hw,h,0],.038,.038,badgerRed,6);
    solidBatch.tube([-hw,h,0],[hw,h,0],.038,.038,badgerRed,6);
    solidBatch.tube([-hw,0,0],[-hw,0,-d],.034,.034,badgerRed,5);
    solidBatch.tube([hw,0,0],[hw,0,-d],.034,.034,badgerRed,5);
    solidBatch.tube([-hw,0,-d],[hw,0,-d],.034,.034,badgerRed,5);
    solidBatch.tube([-hw,h,0],[-hw*.82,h*.84,-d*.78],.028,.028,badgerRed,5);
    solidBatch.tube([hw,h,0],[hw*.82,h*.84,-d*.78],.028,.028,badgerRed,5);
    solidBatch.tube([-hw*.82,h*.84,-d*.78],[hw*.82,h*.84,-d*.78],.028,.028,badgerRed,5);
    for(let k=1;k<6;k++){
      const u=-hw+k*2*hw/6;
      solidBatch.tube([u,h,0],[u*.82,h*.84,-d*.78],.012,.012,cream,4);
      solidBatch.tube([u*.82,h*.84,-d*.78],[u,0,-d],.012,.012,cream,4)
    }
    solidBatch.at()
  }
  for(const bx of [RINK.x-3.2,RINK.x+3.2]){
    solidBatch.at(bx,0,RINK.z+RINK.rz+1.15,0);
    solidBatch.box(0,.46,0,2.2,.08,.44,cedar);
    for(const lx of [-.86,.86])solidBatch.box(lx,.22,0,.12,.44,.38,timber);
    solidBatch.at()
  }
  return fireFlames
}

function buildKites(group,light){
  const kites=[];
  const stringGeo=new T.CylinderGeometry(.009,.009,1,4);
  stringGeo.translate(0,.5,0);
  const stringMat=new T.MeshBasicMaterial({color:0x54606e,transparent:true,opacity:.48});
  const up=new T.Vector3(0,1,0);
  for(const spec of KITE_SPECS){
    const anchor=new T.Vector3(spec.ax,.08,spec.az);
    const kite=new T.Group();
    const b=new Batch();
    if(spec.shape==='diamond'){
      b.tri([0,0,0],[1.05,.55,0],[0,1.55,.08],spec.color);
      b.tri([0,0,0],[0,1.55,.08],[-1.05,.55,0],spec.accent);
      b.tri([0,0,0],[1.05,.55,0],[0,-1.15,.06],spec.accent);
      b.tri([0,0,0],[0,-1.15,.06],[-1.05,.55,0],spec.color);
      for(let k=1;k<=4;k++){
        const y=-1.15-k*.72,x=Math.sin(k*1.3)*.22;
        b.box(x,y,.04,.34,.12,.04,k%2?spec.color:spec.accent)
      }
      b.tube([0,-1.15,.04],[0,-4.1,.04],.014,.014,0xebe7df,4)
    }else{
      b.tri([0,1.35,.06],[1.65,-.65,0],[0,-.35,.14],spec.color);
      b.tri([0,1.35,.06],[0,-.35,.14],[-1.65,-.65,0],spec.color);
      b.tri([0,1.35,.07],[.72,-.48,.05],[-.72,-.48,.05],spec.accent);
      for(const s of [-1,1])b.tube([s*1.25,-.58,0],[s*1.4,-3.1,0],.032,.018,spec.accent,4)
    }
    const mesh=b.mesh(light.solid,false);
    mesh.name='Winter festival kite';
    kite.add(mesh);
    kite.position.set(spec.ax+spec.dx,spec.h,spec.az+spec.dz);
    kite.rotation.set(-.52,.35,0,'YXZ');
    group.add(kite);

    const stake=new Batch();
    stake.cyl(spec.ax,.22,spec.az,.04,.44,0x7c5b3e,5);
    const tether=new T.Mesh(stringGeo,stringMat);
    tether.name='Kite tether';
    tether.position.copy(anchor);
    const dir=kite.position.clone().sub(anchor);
    tether.scale.set(1,dir.length(),1);
    tether.quaternion.setFromUnitVectors(up,dir.normalize());
    group.add(stake.mesh(light.solid,false),tether);
    kites.push({kite,tether,anchor,spec})
  }
  return {kites,stringGeo,stringMat}
}

const _up=new T.Vector3(0,1,0),_dir=new T.Vector3();

export class WinterLake{
  constructor(scene,world,light){
    this.world=world;
    this.light=light;
    this.group=new T.Group();
    this.group.name='Winter Lake Mendota Carnival';
    this.group.visible=!!world.lakeFrozen;
    scene.add(this.group);

    // Emissive-driven torch & fire materials ensure identical gleaming gold by day
    // and luminous blazing flames at dusk/night across both WebGL 2 and WebGPU.
    this.torchMat={
      outer:new T.MeshStandardMaterial({
        color:0x4a310a,emissive:0xe69f24,emissiveIntensity:.82,
        roughness:.36,metalness:.25,side:T.DoubleSide
      }),
      inner:new T.MeshStandardMaterial({
        color:0x664912,emissive:0xffe48a,emissiveIntensity:.95,
        roughness:.24,metalness:.15,side:T.DoubleSide
      })
    };
    this.lanternMat=new T.MeshStandardMaterial({
      color:0x443214,emissive:0xe0a83e,emissiveIntensity:.65,
      roughness:.28,metalness:.15,side:T.DoubleSide
    });
    this.fireMat={
      embers:new T.MeshStandardMaterial({
        color:0x2b1005,emissive:0xd9420e,emissiveIntensity:.95,
        roughness:.85,metalness:0
      }),
      outer:new T.MeshStandardMaterial({
        color:0x3d1806,emissive:0xff6a14,emissiveIntensity:1.15,
        roughness:.4,metalness:0,side:T.DoubleSide
      }),
      inner:new T.MeshStandardMaterial({
        color:0x55360a,emissive:0xffdf70,emissiveIntensity:1.5,
        roughness:.3,metalness:0,side:T.DoubleSide
      })
    };

    const solid=new Batch();
    this.torch=buildLadyLiberty(solid,this.torchMat,this.lanternMat);
    this.fires=buildCarnival(solid,this.fireMat);
    const monument=solid.mesh(light.solid,true);
    monument.name='Lady Liberty and Winter Carnival';
    this.group.add(monument,this.torch.flameGroup);
    for(const f of this.fires)this.group.add(f.g);

    // Welcome sign canvas aligned flush with the timber backing board (Batch.at rotates -angle).
    const signTex=welcomeSignTexture();
    if(signTex){
      this.signTex=signTex;
      this.signMat=new T.MeshStandardMaterial({
        color:0x202020,map:signTex,emissiveMap:signTex,emissive:0xffffff,emissiveIntensity:.78,
        roughness:.7,metalness:0,side:T.DoubleSide
      });
      const signGeo=new T.PlaneGeometry(2.38,1.14);
      const signBoard=new T.Group();
      signBoard.position.set(35.8,1.46,-7.4);
      signBoard.rotation.y=-.34;
      const front=new T.Mesh(signGeo,this.signMat);front.position.z=.052;front.name='Winter Carnival sign';
      const back=new T.Mesh(signGeo,this.signMat);back.position.z=-.052;back.rotation.y=PI;back.name='Winter Carnival sign back';
      signBoard.add(front,back);
      this.group.add(signBoard)
    }

    const built=buildKites(this.group,light);
    this.kites=built.kites;
    this.kiteShared=[built.stringGeo,built.stringMat]
  }
  setVisible(frozen){
    this.group.visible=!!frozen
  }
  update(time,camera,night=0){
    const active=!!this.world.lakeFrozen;
    this.group.visible=active;
    if(!active)return;

    // Warm torch ignition at dusk/night, gleaming hammered gold in daylight.
    const duskGlow=clamp(night*1.25+(this.light?.u?.dusk?.value?.z??0)*.55);
    const flicker=1+.12*Math.sin(time*7.3)+.06*Math.sin(time*13.7)+.03*Math.cos(time*19.1);
    this.torchMat.outer.emissiveIntensity=.82+duskGlow*2.4*flicker;
    this.torchMat.inner.emissiveIntensity=.95+duskGlow*3.1*flicker;
    this.lanternMat.emissiveIntensity=.62+duskGlow*1.85*(.94+.06*flicker);
    if(this.signMat)this.signMat.emissiveIntensity=.78-.42*night;

    const sway=duskGlow>.05?.05*Math.sin(time*6.1):0;
    this.torch.outerFlame.scale.set(1+.035*Math.sin(time*8.7),1+duskGlow*.08*Math.sin(time*9.4),1+.035*Math.cos(time*7.9));
    this.torch.outerFlame.rotation.z=sway;
    this.torch.innerFlame.scale.set(1+.045*Math.cos(time*11.2),1+duskGlow*.10*Math.cos(time*12.3),1+.045*Math.sin(time*10.1));

    const firePower=1.0+duskGlow*1.6;
    this.fireMat.embers.emissiveIntensity=(.85+duskGlow*1.2)*flicker;
    this.fireMat.outer.emissiveIntensity=firePower*flicker;
    this.fireMat.inner.emissiveIntensity=(firePower*1.32)*flicker;
    for(const f of this.fires){
      const p=time*7.8+f.phase;
      f.outer.scale.set(1+.08*Math.sin(p),1+.14*Math.cos(p*1.3),1+.08*Math.cos(p));
      f.inner.scale.set(.62+.06*Math.cos(p*1.5),.68+.12*Math.sin(p*1.7),.62+.06*Math.sin(p*1.2))
    }

    for(const {kite,tether,anchor,spec} of this.kites){
      const p=time*.92+spec.phase;
      const kx=spec.ax+spec.dx+Math.sin(p)*.95+Math.cos(p*.53)*.45;
      const ky=spec.h+Math.sin(p*1.37)*.55;
      const kz=spec.az+spec.dz+Math.cos(p*.77)*.65;
      kite.position.set(kx,ky,kz);
      kite.rotation.z=.18*Math.sin(p*1.15);
      kite.rotation.y=.35+.14*Math.cos(p*.7);
      _dir.set(kx-anchor.x,ky-anchor.y,kz-anchor.z);
      const len=_dir.length();
      tether.scale.set(1,len,1);
      if(len>.001)tether.quaternion.setFromUnitVectors(_up,_dir.divideScalar(len))
    }
  }
  dispose(){
    this.group.removeFromParent();
    this.signTex?.dispose();
    for(const r of this.kiteShared||[])r.dispose?.();
    this.group.traverse(o=>{
      o.geometry?.dispose?.();
      if(o.material&&o.material!==this.light.solid)o.material.dispose?.()
    });
    this.group.clear()
  }
}
