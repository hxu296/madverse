/** McDonald's at Regent and Mills. A charcoal block with ribbed brown piers
 * stands at the southeast corner under a white canopy. The rest is gray brick
 * below a band of metal siding. The elevations are drawn by hand from the
 * photographs that are listed in tests/street-references.md. Local x runs
 * from left to right as seen from outside the wall. */
import {shade} from './mesh.js';
import {entrance,lettering} from './street-kit.js';
import {face,glazing,shelf} from './landmark-corridor-kit.js';
import {ENAMEL,SIDING,STREET_BRICK} from './landmark-surfaces.js';
import {leaf,wall} from './street-regent.js';
import {mcdonaldsId,pylon} from './street-mcdonalds-site.js';

const charcoal=0x45484b,ink=0x25272a,white=0xeeede8,gold=0xf5b921,red=0xbd2429;
const slats=0x8f6248,metal=0x8b9598,brick=[STREET_BRICK,0x8d8a84],dark=[STREET_BRICK,0x55575a];
const eave=5.1,rim=5.42,band=3.4,low=3,high=3.3,out=1.1;
// Where the charcoal block starts on Regent, and ends on the parking lot.
const west=5.7,north=6;

/** The arches: two tall loops that share the middle leg. */
function arches(m,x,y,z,w,h,depth=.1){
  const n=m.buildingLod?5:10,s=w*.15,a=(w+s)/4,inner=a-s;
  for(const side of [-1,1]){
    const c=x+side*(w-s)/4;
    const P=(i,r,top,d)=>{
      const t=Math.PI*i/n;
      return [c+Math.cos(t)*r,y+Math.sin(t)**.85*top,z+d]
    };
    for(let i=0;i<n;i++){
      m.quad(P(i,a,h,depth),P(i+1,a,h,depth),P(i+1,inner,h-s*1.1,depth),P(i,inner,h-s*1.1,depth),gold,ENAMEL);
      if(m.buildingLod)continue;
      m.quad(P(i,a,h,0),P(i+1,a,h,0),P(i+1,a,h,depth),P(i,a,h,depth),shade(gold,.8),ENAMEL);
      m.quad(P(i+1,inner,h-s*1.1,0),P(i,inner,h-s*1.1,0),P(i,inner,h-s*1.1,depth),P(i+1,inner,h-s*1.1,depth),shade(gold,.7),ENAMEL)
    }
  }
}
/** A pier of upright brown slats, with dark gaps between them. */
function pier(m,l,r,foot){
  face(m,l,r,foot,rim,slats,ENAMEL,.06);
  if(m.buildingLod===2)return;
  const n=Math.round((r-l)/(m.buildingLod?.32:.16)),w=(r-l)/n;
  for(let i=0;i<n;i++)m.panel(l+(i+.5)*w,(foot+rim)/2,.066,w*.34,rim-foot,shade(slats,.58),ENAMEL)
}
/** Charcoal panels above the canopy, with their joints. */
function fascia(m,l,r){
  face(m,l,r,low,rim,charcoal,ENAMEL,.03);
  if(m.buildingLod)return;
  for(let i=1;i<4;i++)m.panel(l+(r-l)*i/4,(high+rim)/2,.036,.03,rim-high,ink,ENAMEL)
}
function coping(m,l,r){if(m.buildingLod<2)m.box((l+r)/2,eave,0,r-l,.12,.2,0x6d7375,ENAMEL)}
/** Gray brick with metal siding above. */
function siding(m,l,r,foot,holes=[]){
  wall(m,l,r,foot,band,brick,holes);
  face(m,l,r,band,eave,metal,SIDING,.05);
  coping(m,l,r);
  if(!m.buildingLod)shelf(m,l,r,band,0,.05,shade(metal,.6),false,ENAMEL)
}
function lamps(m,at,y=3.12){
  if(!m.buildingLod)for(const x of at)m.box(x,y,.13,.5,.2,.26,0xd4d4cf,ENAMEL)
}
const pane=(l,r,y,h,c)=>({l,r,y,h,c,n:1,d:.12,trim:ink,glass:0x9ba6a8});

function regentSide(m,e,top,level,foot){
  const L=e.len,g=level(7.3),sill=g+.8,head=g+2.4;
  siding(m,0,west,foot,[pane(1,4.6,sill,head,3)]);
  wall(m,west,L,foot,low,brick,[
    {l:6.6,r:8,y:g,h:head,d:.12,draw(d){
      leaf(m,6.6,8,g,head,d,ink,.1);
      entrance(m,"McDonald's",7.3,g,d)
    }},
    pane(8.45,12.5,sill,head,3)
  ]);
  fascia(m,west+.8,12.75);
  pier(m,west,west+.8,foot);pier(m,12.75,L,foot);
  if(m.buildingLod<2)arches(m,7.5,3.98,.04,1.1,1.15);
  lamps(m,[1.6,4.2])
}
function lotSide(m,e,top,level,foot){
  const L=e.len,g=level(4.2),sill=g+.8,head=g+2.4;
  wall(m,0,north,foot,low,brick,[
    pane(.75,2.85,sill,head,2),
    {l:3.3,r:5.1,y:g,h:head,d:.12,draw(d){
      leaf(m,3.3,4.2,g,head,d,ink,.1);leaf(m,4.2,5.1,g,head,d,ink,.1);
      entrance(m,'',4.2,g,d)
    }}
  ]);
  siding(m,north,L,foot,[pane(6.2,12.8,sill,head,5)]);
  fascia(m,.6,5.3);
  pier(m,0,.6,foot);pier(m,5.3,north,foot);
  if(m.buildingLod===2)return;
  arches(m,4.35,3.98,.04,1.1,1.15);
  // Posters in the long window, as plain color.
  for(const [x,tint] of [[6.9,0x2a9c93],[8.2,red],[10.3,0x4b3a86]])
    m.panel(x,(sill+head)/2,m.buildingLod?.02:-.09,.85,head-sill-.16,tint,ENAMEL);
  lamps(m,[7.7,11.3,15.9])
}
/** The drive-thru lane runs along the dark brick at the back. */
function backSide(m,e,top,level,foot){
  const L=e.len;
  face(m,0,L,foot,eave,dark[1],STREET_BRICK);
  coping(m,0,L);
  if(m.buildingLod===2)return;
  // A yellow arm over the lane carries the name of the lane.
  const x=2.2,y=3.05,g=level(4.2,.7);
  m.box(x,y,.6,2.6,.16,1.2,gold,ENAMEL);
  lettering(m,'Drive thru',x,y+.28,1.18,2.3,.34,gold);
  for(const u of [4.4,8.4]){
    m.box(u,g+.95,.3,.12,1.9,.12,ink,ENAMEL);
    m.box(u,g+1.55,.32,1.2,1.1,.16,ink,ENAMEL);
    m.panel(u,g+1.55,.41,1.06,.94,0x5a46a8,ENAMEL)
  }
}
/** The west walls, with a booth window on the end of each bay. */
function laneSide(m,e,top,level,foot){
  const L=e.len,g=level(L/2),c=L/2,booth=e.index===3||e.index===7;
  siding(m,0,L,foot,booth?[pane(c-.65,c+.65,g+1,g+2.2,2)]:[])
}

function roof(m,b,plan,lod,w){
  const at=i=>{const e=plan.walls.find(e=>e.index===i&&!e.ring);m.at(e.x,b[3],e.z,e.angle);return e.len};
  const L=at(0);
  // The charcoal block rises a little above the rest of the roof.
  m.box((west+L)/2,(eave+rim)/2-.05,-north/2,L-west-.02,rim-eave+.1,north-.02,charcoal,ENAMEL,0,true);
  // The canopy turns the corner. Rods hold it from the panels above.
  const l=west+.8,r=L+out;
  m.box((l+r)/2,(low+high)/2,out/2+.03,r-l,high-low,out,white,ENAMEL);
  if(lod<2){
    if(!lod)for(const x of [8.6,10.4,12.2])m.tube([x,high,out-.15],[x,4.1,.04],.02,.02,ink,4);
    // Rooftop units, set back from both streets.
    m.box(4.2,eave+.5,-9.5,2.2,1,1.6,0xa9adac,ENAMEL,0,true);
    m.box(8.6,eave+.4,-12.5,1.6,.8,1.6,0x9b9f9e,ENAMEL,0,true)
  }
  at(11);
  m.box(5.2/2,(low+high)/2,out/2+.03,5.2,high-low,out,white,ENAMEL);
  if(!lod)for(const x of [1.2,2.7,4.4])m.tube([x,high,out-.15],[x,4.1,.04],.02,.02,ink,4);
  sign(m,w,lod)
}
/** The sign at the corner faces both ways along Regent Street. */
function sign(m,w,lod){
  const [x,z]=pylon,y=w.floor(x,z);
  m.at(x,y,z,Math.PI/2);
  m.box(0,1,0,.24,2.3,.24,0x8c9092,ENAMEL);
  m.box(0,2.6,0,2.2,1.35,.5,ink,ENAMEL);
  m.box(0,3.7,0,2.5,.8,.6,red,ENAMEL);
  for(const s of [1,-1]){
    m.at(x,y,z,s*Math.PI/2);
    m.panel(0,2.6,.26,2,1.15,0xe9ebe4,ENAMEL);
    if(lod<2)arches(m,0,4.1,.02,2.3,1.7,.26);
    else m.panel(0,4.8,.1,1.9,1.4,gold,ENAMEL);
    lettering(m,"McDonald's",0,3.7,.32,2.2,.38,white);
    lettering(m,'McRib',0,2.83,.28,1.3,.3,ink);
    lettering(m,'is back',0,2.4,.28,1.5,.3,ink)
  }
}

const zone=(skin,draw)=>[{h:eave,wall:skin,draw}];
export const mcdonalds=new Map([[mcdonaldsId,{
  eave,
  zones:[zone(brick,regentSide),zone(brick,lotSide),zone(dark,backSide),zone(brick,laneSide)],
  pick:e=>({0:0,11:1,10:2})[e.index]??3,
  crown:{type:'none'},roof:0x8d8b86,plant:null,extra:roof
}]]);
