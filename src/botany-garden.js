// UW Botany Garden guide, p. 19. Bed extents, plant mixes, gazebo
// finishes and bracing are estimates aligned to the mapped paths.
// https://greenhouse.botany.wisc.edu/Garden-Finalspreadsheet-20170523-print-copy.pdf#page=19
import {closest,random} from './geo.js';
import {gazeboPosts} from './botany-site.js';
import {clump} from './english-garden.js';
import {OAK,ENAMEL,CUT_STONE} from './landmark-surfaces.js';

function shelter(m,b,w,lod){
  const posts=gazeboPosts(b),y=b[3]+2.78;
  const peak=[b.x,b[3]+b[4],b.z],wood=0xaf7952;
  const eave=([x,z],h)=>[b.x+1.14*(x-b.x),h,b.z+1.14*(z-b.z)];
  for(let i=0;i<posts.length;i++){
    const p=posts[i],q=posts[(i+1)%posts.length],[x,z]=p;
    const ground=w.altitude(x,z);
    const a=eave(p,y+.18),c=eave(q,y+.18);
    m.tri(c,a,peak,0x49615b,ENAMEL);
    m.tri(eave(p,y),eave(q,y),[b.x,peak[1]-.18,b.z],wood,OAK);
    m.quad(a,c,eave(q,y),eave(p,y),0x593726,OAK);
    m.box(x,(ground+y)/2-.06,z,.21,y-ground+.12,.21,wood,OAK,1);
    if(lod===2)continue;
    m.box(x,ground+.15,z,.31,.51,.31,0xd1c3ac,CUT_STONE);
    m.tube(a,peak,.038,.038,0x283d35,4);
    m.tube([x,y-.055,z],[q[0],y-.055,q[1]],.14,.14,wood,4,OAK);
    if(!lod)for(const [u,v] of [q,posts[(i+posts.length-1)%posts.length]])
      m.tube([x,y-.82,z],[x+(u-x)*.25,y-.07,z+(v-z)*.25],.079,.079,wood,4,OAK)
  }
}

// Each ellipse follows a bank between paths. Retain the open lawn east
// of the plaza. A separate seed for the sprays keeps roots stable at LOD.
const banks=[
  [-365,385,13,2.7,1],[-342,384,12,2.5,.84],
  [-365,368,8,10,1.15],[-359,372,4.5,5.4,.82],
  [-357,355,7,4.7,1.19],[-347,358,9,4.5,.98],
  [-334,364,5,5,1.08],[-378,351,3.6,13,1.36],
  [-346,332,5,8,1.36],[-337,336,7,5,1.52],[-323,338,8,5.5,1.24],
  [-309,340,8,3.9,1.03],[-316,377,7,2,.8],[-307,386,14,2.8,1]
];
const foliage=[[41,0xb6c995],[43,0xece7cf],[72,0xf2bc72],[75,0xd5b594],[42,0xf5ddd8]];
export function botanyGarden(m,b,w,lod){
  shelter(m,b,w,lod);
  if(lod>1)return;
  const r=random(1952),spray=random(1090);
  for(const [cx,cz,rx,rz,scale] of banks){
    const roads=w.street.get(cx,cz).filter(a=>closest(a[4],cx,cz).dist<Math.max(rx,rz)+a[1]/2+2);
    for(let i=0;i<rx*rz*2.6;i++){
      const angle=i*2.39996,radius=Math.sqrt(r());
      const x=cx+rx*radius*Math.cos(angle),z=cz+rz*radius*Math.sin(angle);
      const h=scale*(.67+r()*.57)*(1.37-radius*.52);
      if(lod&&i%3)continue;
      if(roads.some(a=>closest(a[4],x,z).dist<a[1]/2+.82*h))continue;
      const zone=Math.floor(x/3)+Math.floor(z/4)*2;
      const [tile,tint]=radius<.53?foliage[0]:foliage[Math.abs(zone)%foliage.length];
      clump(m,x,w.altitude(x,z)-.09,z,h*(lod?1.18:1),tint,tile,spray,lod?2:3)
    }
  }
}
