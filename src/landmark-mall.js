import {PI,TAU} from './geo.js';
import {libraryWest} from './landmark-library-west.js';
import {librarySouth} from './landmark-library.js';
import {IRON_SASH,ENAMEL} from './landmark-surfaces.js';
import {upperVolumes} from './library-roof.js';
import {CIVIC_STONE} from './building-masonry.js';

const travertine=0xe2d0b3,granite=0x938f85;

export {historicalSociety} from './landmark-history.js';

function fountain(m,lod){
  if(lod===2)return;
  const X=81.55,Z=178.69,Y=4.677,n=lod===0?40:24;
  m.at(X,Y,Z);
  const p=(i,y,r)=>[Math.sin(TAU*i/n)*r,y,Math.cos(TAU*i/n)*r];
  m.cyl(0,-.682,0,4.827,1.381,0xa39986,n,4.832,0,false);
  m.cyl(0,-.159,0,4.938,.199,0xc6b9a3,n,4.938,0,false);
  // Keep a submerged dark wet-stone basin floor at LOD 0 beneath the animated
  // water shader, and a quiet distant waterline at LOD 1 when culled (>145 m).
  const floorY=lod===0?-.18:.008,floorCol=lod===0?0x344a50:0x6098a4;
  for(let i=0;i<n;i++)m.tri([0,floorY,0],p(i,floorY,4.413),p(i+1,floorY,4.413),floorCol);
  for(let i=0;i<n;i++){
    const j=i+.997;
    const co=i%2?0xd7cbb9:0xe3d8c2;
    m.quad(p(i,-.074,4.997),p(j,-.074,4.997),p(j,.132,4.997),p(i,.132,4.997),co);
    m.quad(p(i,.132,4.997),p(j,.132,4.997),p(j,.132,4.212),p(i,.132,4.212),co);
    m.quad(p(i,.132,4.212),p(j,.132,4.212),p(j,-.232,4.212),p(i,-.232,4.212),0xbeb6a2);
    m.quad(p(i,-.075,4.999),p(j,-.075,4.999),p(j,-.062,4.799),p(i,-.062,4.799),granite)
  }
  m.cyl(0,.237,0,.982,.504,0x737b70,16,.781);
  m.cyl(0,.521,0,.891,.136,0x988c76,16);
  if(lod===0){
    for(let j=0;j<16;j++){
      m.at(X,Y,Z,TAU*j/16);
      m.cyl(0,.635,.605,.073,.189,0x827562,5,.073,ENAMEL,false)
    }
  }
}

export function library(m,b,w,lod){
  librarySouth(m,b,w,lod);
  libraryWest(m,b,w,lod);
  // The original reading rooms are low. The progressively taller rear
  // stacks follow separate plateaus in the campus 3DEP roof returns.
  m.at();
  const block=(l,r,a,z,base,h,col=travertine)=>{
    const x=(l+r)/2,d=(a+z)/2;
    m.box(x,(h+base)*.5-.041,d,r-l,h-base+.082,z-a,col,CIVIC_STONE);
    m.box(x,h+.039,d,r-l+.227,.139,z-a+.226,0xbab8ad,ENAMEL)
  };
  for(const volume of upperVolumes)block(...volume);
  if(lod<2){
    m.at(137.41,0,182.418,PI/2);
    for(let j=-7;j<=7;j++)m.panel(j*2.778,24.76,.026,.792,1.51,0xc6c6c1,IRON_SASH,2,3);
    m.at(145.33,0,181.709,PI/2);
    for(let j=-2;j<=2;j++)m.panel(j*4.968,31.061,.035,2.116,2.328,0xe0ded4,IRON_SASH,3,3);
    m.at(158.16,0,199.216,PI/2);
    for(const y of [28.643,33.113]){
      m.panel(-1.421,y,.043,26.581,1.649,0x85898a,IRON_SASH,22,2)
    }
  }
  m.at();
  fountain(m,lod)
}
