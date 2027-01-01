// What is painted, bolted or poured in the Nick and never moves: lines on the
// floors, trusses, the rows of the stands, elevator doors, light strips.
// Looks are from photos by the university, the builder and the architects:
// https://news.wisc.edu/new-recreation-center-is-known-by-its-nick-name/
// https://miron-construction.com/projects/uw-madison-southeast-recreational-facility/
import {rect} from './venue-plan.js';
import {basketball} from './venue-finish.js';
import {COAL,DARK,RED,STAIN,courts,lane} from './nick-plan.js';

const INK=0x1d1d20,STEEL=0xc9ccd0,NAVY=0x123f63;
// A stripe of another color in a floor, from one point to another.
const stripe=(b,mat,paint,[a,c],[d,e],w,y=.004)=>{
  const l=Math.hypot(d-a,e-c),p=[(e-c)/l*w/2,(a-d)/l*w/2];
  b.sheet(mat,paint,{y,poly:[[a+p[0],c+p[1]],[d+p[0],e+p[1]],[d-p[0],e-p[1]],[a-p[0],c-p[1]]]})
};
function elevator(b,zone,level,doors=STEEL){
  b.in(zone,level);
  const v=15.53,u=29.79;
  b.box(0x8f949a,u,1.2,v,1.5,2.4,.03,{sides:'news+'});
  for(const k of [-.31,.31])b.box(doors,u+k,1.1,v-.03,.6,2.16,.03,{sides:'news+'});
  b.box(INK,u+1.05,1.15,v,.14,.34,.03);b.glow=2.4;b.box(0xffe2b0,u,2.52,v-.02,.5,.12,.02);b.glow=0
}
// Flat trusses across a hall: two chords and a zigzag between them.
function truss(b,u,v0,v1,y0,y1,n=10){
  const paint=0xf0f1ef,at=i=>v0+(v1-v0)*i/n;
  b.rod(paint,[u,y0,v0],[u,y0,v1],.1,{n:4,long:3});b.rod(paint,[u,y1,v0],[u,y1,v1],.1,{n:4,long:3});
  for(let i=0;i<n;i++)b.rod(paint,[u,i%2?y1:y0,at(i)],[u,i%2?y0:y1,at(i+1)],.05,{n:3,long:9})
}
function lines(b,u,v){
  const swap=points=>points.map(([x,z])=>[u+x,v+z]);
  for(const [points,w,closed] of basketball({length:25.6}))b.line(INK,swap(points),w,.007,{closed});
  for(const s of [-1,1])b.sheet('maple',STAIN,{y:.004,poly:rect(u-1.83,v+s*9.9-2.9,u+1.83,v+s*9.9+2.9)})
}
function pool(b){
  b.in('pool');
  // The bulkhead parts the long pool. Lanes run across it and along it.
  b.box(0xf2f2ee,67,.06,41.13,1.9,.3,22.9,{sides:'news+'});
  for(let i=0;i<8;i++)for(const [a,c] of [[42.6,65],[69,91.4]])b.line(NAVY,[[a,31.1+i*2.86],[c,31.1+i*2.86]],.25,-.094);
  for(let i=0;i<5;i++)b.line(NAVY,[[100.9+i*2.75,31.2],[100.9+i*2.75,51]],.22,-.094);
  for(let i=1;i<8;i++)for(const [a,c] of [[41.1,66],[68,92.9]])for(let u=a,k=0;u<c;u+=1.6,k++)
    b.rod(k%2?0xf4f4f0:RED,[u,-.05,29.67+i*2.86],[Math.min(c,u+1.6),-.05,29.67+i*2.86],.055,{n:3});
  // Thin gray and red planks in the white deck.
  for(let i=0;i<170;i++){
    const u=38.5+(i*53.7)%81,north=i%3,v=north?26.2+(i*1.37)%3.1:53.2+(i*1.73)%4.2;
    b.line(i%4?0x9a9da0:RED,[[u,v],[u+1+i%3*.6,v]],.05,.004)
  }
  // Gray piers between the tall windows.
  for(const u of [50.1,58.9,67.7,76.5,85.4,94.2,103,112])b.box(0xaeb1b4,u,7,57.84,4.3,14,.16,{sides:'new',cell:1.9});
  for(let u=41;u<120;u+=8.8)truss(b,u,15.9+(u>74?.6:0)+(u>98?2.9:0)+(u>109?6:0),57.8,11.9,14,14);
  // Five rows of red pads step down toward the water.
  b.in('pool',1);
  const a=37.4,z=109.5,w=z-a,m=(a+z)/2;
  for(let i=0;i<5;i++){
    const v=20.9+i*.84,y=-.32*(i+1);
    b.sheet('stone',0xd6d4cf,{y,poly:rect(a,v,z,v+.84)});
    b.box(0xc4c2bc,m,y+.16,v,w,.32,.02,{sides:'s',cell:3});
    for(let j=0;j<6;j++)b.box(RED,a+6+j*11.8,y+.36,v+.24,10.2,.09,.42,{sides:'news+',cell:3.4})
  }
  b.box(RED,m,-1.75,25.16,w,.5,.1,{sides:'s-',cell:3});
  b.sheet(null,0xdcdad4,{y:-1.775,poly:rect(a,24.1,z,25.1),step:3},false);
  b.rail([[a,-1.6,25.1],[z,-1.6,25.1]],{paint:STEEL,top:STEEL,post:2.4})
}
export function furnish(b){
  for(const [zone,level] of [['lower',0],['hall',1],['cardio',2],['strength',3],['track',4]])elevator(b,zone,level);
  // Bands across the gray rubber, one wide and dark beside a narrow red one.
  const bands=(zone,level,list)=>{b.in(zone,level);for(const [p,q] of list){
    const across=p[0]===q[0],beside=([u,v])=>across?[u+1.5,v]:[u,v+1.5];
    stripe(b,'track',DARK,p,q,1.5);stripe(b,'track',RED,beside(p),beside(q),.5)
  }};
  bands('power',0,[[[.4,27],[27.3,27]],[[.4,37.5],[27.3,37.5]]]);
  bands('lower',0,[[[33,7.1],[33,15.6]]]);
  bands('fitness',1,[[[41.5,6.8],[41.5,15.2]],[[50.5,2],[50.5,15.2]],[[62,2.7],[62,15.2]],[[71,3.4],[71,15.2]],[[84,4.3],[84,10.2]],[[97,5.2],[97,10.2]]]);
  bands('cardio',2,[[[5,5],[5,12.9]],[[24,3],[24,12.9]],[[42,1.2],[42,6.6]],[[58,1.3],[58,6.6]],[[78,2.8],[78,10]],[[91,3.6],[91,10]]]);
  bands('strength',3,[[[33,2],[33,15.5]],[[45,.9],[45,24.5]],[[63,1.7],[63,24.5]],[[75.5,2.6],[75.5,10.2]],[[78.5,16],[78.5,24.5]],[[88,16],[88,24.5]]]);
  // White and red bands cross the terrazzo behind the gates.
  b.in('hall',1);for(const u of [22.6,26.4])stripe(b,'stone',u<24?0xffffff:0xe05a62,[u+1.6,7.2],[u-.9,14.7],.55);
  for(const {level,v,at} of courts){b.in(level>1?'courts3':'courts1',level);for(const u of at)lines(b,u,v)}
  b.in('courts1',1);for(let u=5;u<36;u+=6.2)truss(b,u,25.1,57.8,8.6,10.1);
  b.in('courts3',3);
  for(let u=4.2;u<36;u+=6.2)truss(b,u,28.3,57.8,9.1,10.7);
  for(let u=51;u<117;u+=5.9)truss(b,u,24.9,53.9,9.1,10.7);
  // Three lanes, red, gray and red.
  b.in('track',4);
  for(const [i,paint] of [RED,0xa9abaf,RED].entries())b.line(paint,lane(.55+1.05*i),.98,.004,{mat:null,closed:true});
  // A white line down the middle of the sprint ramp, a red one on the turf.
  b.in('strength',3);
  stripe(b,null,0xf4f4f0,[-3.5,8.4],[12,7.6],.09);
  for(let u=-2;u<26;u+=2.3)stripe(b,null,0xf4f4f0,[u,8.6],[u,9.5],.07);
  b.rod(0xf4f4f0,[12.4,.02,5.15],[36.6,5.5,3.16],.035,{n:4});
  // Gold slats and thin lights cross the dark wall on the inside of the track.
  b.in('track',4);
  for(let i=0;i<13;i++)for(let k=0;k<3;k++){
    const v=17.5+k*11.2+(i*3.7+k)%3.4,w=5.4+(i*2.9+k*1.7)%3.2,y=.7+i*.25;
    b.box(0xb48a3c,41.02,y,v+w/2,.05,.07,w,{sides:'w+-',cell:4});
    if(i%5===2){b.glow=2;b.box([0xffd9d9,0xffffff,0xdfe8ff][k],41,y+.12,v+w/2+.8,.03,.035,w*.7,{sides:'w',cell:4});b.glow=0}
  }
  // Lights between the slats beside the stair, and the dark wall of the track.
  b.in('stair');b.glow=2.6;
  for(const v of [17,19.4,21.8])b.box(0xfff6e8,31.72,13.2,v,.03,26,.05,{sides:'e',cell:4});
  b.glow=0;
  b.in('fitness',1);
  // The end wall: diamonds in gray, black and red, and a field of gold slats.
  b.box(COAL,74.08,4.7,12.9,.06,9.3,4.9,{sides:'w'});
  const wall=(paint,points)=>{
    const [p,q,r,s]=points.map(([v,y])=>[74.04,y,v]),d=(a,c)=>c.map((x,i)=>x-a[i]),l=Math.hypot(...d(p,q)),h=Math.hypot(...d(p,s));
    b.face(null,paint,p,d(p,q).map(x=>x/l),d(p,s).map(x=>x/h),[0,l],[0,h])
  };
  for(const [v,y,paint] of [[12.2,7.6,RED],[11.6,5.5,0x6b6e75],[13.3,5.6,0x8f9196],[12.5,3.6,0xa81d2a]])wall(paint,[[v,y-1.5],[v+1,y],[v,y+1.5],[v-1,y]]);
  for(let i=0;i<14;i++)b.box(0xb48a3c,74.03,3.3+i*.02,13.5+i*.14,.05,2.2+i*.35,.06,{sides:'wns+'});
  pool(b)
}
