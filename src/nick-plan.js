// The Nicholas Recreation Center, from the Lower Level to the track.
// Walls, doors and stairs are measured on the architects' plans of each level:
// https://recwell.wisc.edu/givetothenick/ (good to about .3 m), rooms and names
// checked with the official floor maps:
// https://recwell.wisc.edu/wp-content/uploads/sites/659/2021/06/Nick-Floor-Maps.pdf
// Estimates: ceilings, window heights, the slope in the lobby, lamp places.
import {arc,rect,within} from './venue-plan.js';
import {angle,floor,heights,origin,street} from './nick-site.js';

export const RED=0xc8202f,GRAY=0xa3a4a7,DARK=0x54565c,WHITE=0xf4f3ef,COAL=0x454952,WALNUT=0xb07a52;
// Red stain on maple. The boards show through.
export const STAIN=0xe33a6c;
const [LL,,L2,L3,L4]=heights,ROOF=21.86;
const SLAB={LL:1.375,2:L2-3.9,3:L3-L2-3.9,4:L4-L3-4.1};

// A room is one polygon, clockwise on the plan. Its sides are pieces of that
// outline, [first corner, last corner, look]. Only the inner face is drawn.
// An opening tells where it is by its own u or v (c), not by a distance.
const floors=[],ceilings=[],walls=[];
function side(r,[from,to,o={}]){
  const n=r.poly.length,at=i=>r.poly[(i+n)%n],path=[];
  for(let i=from;i<=to;i++)path.push([...at(i)]);
  // A corner that points into the room stays closed between two pieces.
  const push=(i,end,a,b)=>{
    const [p,q,s]=[at(i-1),at(i),at(i+1)];
    if((q[0]-p[0])*(s[1]-q[1])-(q[1]-p[1])*(s[0]-q[0])>-1e-6)return;
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    end[0]+=(b[0]-a[0])/l*.1;end[1]+=(b[1]-a[1])/l*.1
  };
  push(from,path[0],path[1],[...path[0]]);push(to,path.at(-1),path.at(-2),[...path.at(-1)]);
  const wall={zone:r.zone,level:r.level,y:r.y,h:r.h,base:r.base,...r.look,path,...o.both?{}:{front:false},...o};
  if(o.open)wall.open=o.open.map(({c,...q})=>{
    const [a,b]=[path[q.span||0],path[(q.span||0)+1]],k=Math.abs(b[0]-a[0])>Math.abs(b[1]-a[1])?0:1;
    return {...q,at:c==null?Math.hypot(b[0]-a[0],b[1]-a[1])/2:(c-a[k])/(b[k]-a[k])*Math.hypot(b[0]-a[0],b[1]-a[1])}
  });
  walls.push(wall)
}
function room(r){
  const {level,zone,area,poly,y,holes,finish,paint,slab,edge,ceiling,turn,bare}=r;
  if(finish)floors.push({step:finish==='track'?1.35:finish==='deck'?1.6:undefined,level,zone,area,poly,y,holes,finish,paint,slab,edge,turn,bare,...ceiling&&{ceiling:{holes:[],...ceiling}}});
  for(const s of r.sides||[])side(r,s)
}
// Glass from a sill to the ceiling, with black bars about 1.5 m apart.
const glass=(y0,y1,more)=>({kind:'glass',y0,y1,mull:1.5,bars:[y0+(y1-y0)*.3],frame:0x24262a,...more});
const pane=(c,w,y0,y1,more)=>({c,w,...glass(y0,y1,more)});
// The other side of a wall that already has its lining and glass.
const bare=o=>{const {kind,...q}=o;return {...q,lining:false}};
const way=(c,w,y1=2.3)=>({c,w,y1});
const white={paint:WHITE,step:1.5},block={finish:'block',step:1.9},tile=[{y0:0,y1:3,finish:'tile'}];

// The glass on the street bends where the building does.
const bend=[47.62,.24],corner=[-4.04,5.38];
const front=u=>[u,u<bend[0]?corner[1]-(u-corner[0])*(corner[1]-bend[1])/(bend[0]-corner[0]):bend[1]+(u-bend[0])*.0676];

// --- Lower Level
const well1=rect(28.25,7.1,36.68,9.12),down=[[31.6,18.4],[34.3,18.4],[34.3,19.83],[37.35,19.83],[37.35,24.1],[31.6,24.1]];
const overPower=rect(1.2,21.4,7.34,24.9),up=rect(31.6,17.35,37.35,24.1),upper=rect(31.6,17.35,36.75,24.1);
const toPower=way(25.87,3,2.9),toAlcove=way(38.84,3.5,2.8),toRide=way(29.3,1.1),toPool=way(18.36,1.8),toDeck=way(38.65,1.8);
const rideGlass=pane(30.4,11,.3,3.2,{mull:2.7,bars:[]});
room({level:0,zone:'power',area:'Power House',poly:rect(.3,19.25,27.4,46.05),finish:'track',paint:GRAY,h:4,look:white,
  ceiling:{h:4,finish:'metal',step:1.9,holes:[overPower]},sides:[[0,4,{open:[toPower,{span:1,...toAlcove}]}]]});
room({level:0,zone:'power',area:'Power House',poly:rect(27.4,36.6,30.6,43.8),finish:'track',paint:GRAY,h:3,look:white,ceiling:{h:3,finish:'acoustic',step:1.5},
  sides:[[0,3,{open:[toRide]}],[3,4,{open:[bare(toAlcove)]}]]});
room({level:0,zone:'ride',area:'Revolution Studio',poly:rect(28,24.2,37.35,36.6),finish:'maple',paint:0x9cbbff,h:3.6,look:{paint:0x3a3c42},base:0x1c1d20,
  ceiling:{h:3.6,paint:0x17181b},sides:[[0,1],[1,2,{open:[bare(rideGlass)]}],[2,3,{open:[bare(toRide)]}],[3,4]]});
room({level:0,zone:'lower',area:'Lower Level',finish:'track',paint:GRAY,h:3.4,look:white,ceiling:{h:3.4,finish:'acoustic',step:1.5,holes:[well1,down]},
  poly:[[18,6.95],[37.35,6.95],[37.35,18.4],[37.35,24.1],[31.6,24.1],[31.6,15.65],[27.4,15.65],[27.4,19.25],[24.2,19.25],[24.2,11.85],[28.2,11.85],[28.2,9.75],[18,9.75]],
  sides:[[0,2],[2,3,{h:-LL,open:[{...toPool,c:19.4}]}],
    [5,7],[7,8,{open:[bare(toPower)]}],[8,13]]});
// The pool and its stands are one hall, as high as three floors.
const basins=[rect(41.02,29.67,92.98,52.58),rect(98.45,29.67,114.26,52.58)];
const tall=(list,w,rows,more)=>list.flatMap(c=>rows.map(([a,b])=>pane(c,w,a,b,{mull:1.3,bars:[(a+b)/2],...more})));
const band=[{y0:4.2,y1:4.75,paint:RED},...tile];
room({level:0,zone:'pool',area:'Aquatic Center',poly:rect(37.35,24.1,121.3,58),holes:basins,finish:'deck',slab:.3,edge:0xdfe9ea,h:14.4,look:block,base:0x8d9196,
  sides:[[1,4,{bands:band,open:[...tall([54.5,63.3,72.1,81,89.8,98.6,107.5],2.6,[[5.3,8.5],[9.1,12.7]],{span:1}),{span:2,...rideGlass}]}]]});
room({level:0,zone:'pool',area:'Pool entrance',poly:rect(37.35,17.25,39.9,24.1),finish:'deck',h:2.7,look:{finish:'tile'},ceiling:{h:2.7},
  sides:[[0,2],[2,3,{open:[{...toDeck,lining:false}]}],[3,4,{open:[{...bare(toPool),c:19.4}]}]]});
walls.push({zone:'pool',level:0,path:[[37.35,24.1],[109.6,24.1]],h:3,front:false,finish:'tile',open:[{...toDeck,at:1.3}]},
  {zone:'pool',level:0,path:[[109.6,24.1],[121.3,24.1]],h:14.4,front:false,...block,bands:band});
floors.push(...basins.map((poly,i)=>({zone:'pool',level:0,y:-.1,poly,finish:'water',paint:i?0x4f8fd0:0xd8f2ff,walk:false})));

// --- Level 1. The doors on the street are .7 m lower than the gates.
const inner={c:4.1,w:5.4,y1:2.45},lounge=pane(4.27,5.7,.8,4.5,{mull:1.9,bars:[]}),toCourts=way(20.7,2.2,2.7);
const gates=rect(10.56,8.97,19,13.05),low=4.611;
const entry=[[-3.05,6.6],[1,6.6],[1,7.9],[7.2,7.9],[7.2,7.1],[19.5,7.1],[19.5,15.65],[7.34,15.65],[7.34,24.9],[1.2,24.9],[1.2,13.2],[-3.05,13.2]];
room({level:1,y:street,zone:'lobby',area:'Main entrance',poly:rect(1,5.2,7.2,7.9),finish:'carpet',h:2.9,look:white,ceiling:{h:2.9},
  sides:[[0,1,{open:[{c:4.1,w:5.4,y1:2.45,kind:'door',mull:.9,frame:0x1d1f22}]}],[1,2,{open:[pane(6.5,2.2,.1,2.6)]}],
    [2,3,{open:[bare(inner)]}],[3,4,{open:[pane(6.5,2.2,.1,2.6)]}]]});
room({level:1,y:street,zone:'lobby',area:'Lobby',finish:'terrazzo',slab:.15,holes:[overPower],poly:[...entry.slice(0,5),[7.34,7.1],...entry.slice(8)]});
ceilings.push({level:1,zone:'lobby',y:3.9,poly:entry,holes:[gates]});
room({level:1,y:street,zone:'lobby',poly:entry,h:low,look:white,sides:[[0,1,{open:[pane(-1,3.7,.35,4.4)]}],[1,4,{open:[{span:1,...inner},{span:1,...pane(4.1,5.4,2.75,4.3,{bars:[]})}]}],
  [4,5,{open:[pane(13.4,12,.85,4.4)]}],[6,7,{paint:RED}],[7,8,{finish:'slats'}],[8,9,{open:[lounge]}],[9,11],[11,12,{open:[pane(9.9,6,.35,4.4)]}]]});
room({level:1,zone:'hall',area:'Level 1',finish:'terrazzo',h:3.9,look:white,slab:SLAB.LL,holes:[well1,down],ceiling:{h:3.9,holes:[up]},
  poly:[[19.5,7.1],[37.7,7.1],[37.7,15.4],[37.35,15.4],[37.35,24.1],[31.6,24.1],[31.6,15.65],[26.35,15.65],[26.35,14.75],[21.95,14.75],[21.95,24.9],[19.5,24.9],[19.5,15.65]],
  sides:[[0,1,{open:[pane(28.6,17.8,.12,3.7)]}],[2,3],[6,7],[7,9,{paint:RED}],[9,10],[10,11,{open:[toCourts]}],[11,12]]});
// The tall fitness hall looks through a red wall and white frames at the pool.
const bays=[[43.3,8.4],[52.6,7.9],[61.4,7.9],[69.9,7.4]].flatMap(([c,w])=>[[2.5,4.95],[5.6,9.1]].map(([a,b])=>pane(c,w,a,b,{mull:2,bars:a>5?[7.3]:[],frame:0xf1f1ef})));
const toStands=way(40.75,4.9,2.3),east=[[43.9,1.13],[117.75,6.33],[117.75,9.5],[98.1,9.5],[98.1,10.35],[74.2,10.35]];
room({level:1,zone:'fitness',area:'Level 1 fitness',finish:'track',paint:GRAY,h:3.9,look:white,poly:[[37.7,4.8],[43.9,4.8],...east,[74.2,15.4],[37.7,15.4],[37.7,7.1]],
  sides:[[10,11,{both:true}],[11,12,{both:true}],[1,2],[2,3,{open:[pane(80.8,73,.35,3.7)]}],[3,7],[7,8,{h:L2+3.9}],[8,9,{h:L2+3.9,bands:[{y0:0,y1:2.35,paint:RED}],open:[toStands,...bays]}]]});
ceilings.push({level:1,zone:'fitness',y:3.9,finish:'acoustic',step:1.5,poly:[[37.7,4.8],[43.9,4.8],...east,[74.2,6.77],[37.9,6.77],[37.9,15.4],[37.7,15.4]]});
// Floor behind the seats, with the glass on its north side.
const deck=[[37.35,15.4],[74.2,15.4],[74.2,15.9],[98,15.9],[98,18.7],[109.6,18.7],[109.6,20.9],[37.35,20.9]];
room({level:1,zone:'pool',area:'Pool stands',poly:deck,finish:'stone',paint:0xd6d4cf,h:-LL+4.85,look:block,sides:[[0,1,{open:[bare(toStands),...bays.map(bare)]}],[1,5]]});
for(const path of [[[37.35,24.1],[37.35,15.4]],[[109.6,18.7],[109.6,24.1]]])walls.push({zone:'pool',level:1,y:-1.8,h:11.43,path,front:false,...block});
ceilings.push({zone:'pool',level:0,y:14.4,finish:'metal',step:1.9,poly:[...deck.slice(0,6),[109.6,24.1],[121.3,24.1],[121.3,58],[37.35,58]]});
// From the street windows one sees the underside of Level 2 stand out.
ceilings.push({level:1,zone:'hall',y:L2-SLAB[2]+.03,step:3,paint:0xb9b8b3,poly:[corner,bend,front(99.9),[99.9,7.6],[74.3,7.6],[74.3,6.7],[37.8,6.7],[37.8,8.9],[-4.04,8.9]]});
const sky=[3.8,12.8,21.6].map(c=>pane(c,2.6,.9,9.4,{span:2,mull:1.3,bars:[3.1,5.3,7.4]}));
// Basketball courts, 84 by 50 feet, in a field of red. Centers of their middle.
export const courts=[{level:1,v:40.96,at:[10.27,27.92]},{level:3,v:41.03,at:[10.2,27.88]},{level:3,v:41.03,at:[56.97,74.65,92.33,109.98]}];
const court=(u,v)=>rect(u-7.62,v-12.8,u+7.62,v+12.8);
function maple(level,zone,rooms,groups,holes=[]){
  const o={level,zone,finish:'maple',slab:.02,step:1.75};
  groups.forEach(({v,at},i)=>{
    const [area,poly]=rooms[i],red=rect(at[0]-8.85,v-14.4,at.at(-1)+8.85,v+14.4);
    floors.push({...o,area,poly,holes:[red,...i?[]:holes]},{...o,area,poly:red,holes:at.map(u=>court(u,v)),paint:STAIN},...at.map(u=>({...o,area,poly:court(u,v)})))
  })
}
const pads=[{y0:0,y1:.45,paint:0xa8743a},{y0:.45,y1:2.3,paint:0x7d8087}];
room({level:1,zone:'courts1',area:'Courts 1 and 2',poly:rect(.3,24.9,37.35,58),h:10.3,look:block,
  sides:[[0,4,{bands:pads,open:[bare({...lounge,y0:.09,y1:3.79}),bare(toCourts),...sky]}]]});

maple(1,'courts1',[['Courts 1 and 2',rect(.3,24.9,37.35,58)]],[courts[0]]);
ceilings.push({level:1,zone:'courts1',y:10.3,finish:'metal',step:1.9,poly:rect(.3,24.9,37.35,58)});

// --- Level 2
const fall=rect(37.9,6.77,74.2,15.4),toMomentum=way(6.5,1.1);
room({level:2,zone:'cardio',area:'Level 2 fitness',finish:'track',paint:GRAY,h:3.9,look:white,slab:SLAB[2],holes:[gates,up,fall],bare:[[56.05,15.4]],ceiling:{h:3.9,finish:'acoustic',step:1.5,holes:[up]},
  poly:[corner,bend,front(99.9),[99.9,11.5],[95.45,11.5],[93.1,10.2],[74.2,10.2],[74.2,15.4],[37.35,15.4],[37.35,24.1],[31.6,24.1],[31.6,15.65],[28.2,15.65],[28.2,13.05],[-4.04,13.05]],
  sides:[[0,2,{open:[pane(null,51.4,.35,3.7),{span:1,...pane(null,51.9,.35,3.7)}]}],[2,3,{open:[toMomentum]}],[3,6],[11,14,{under:true}],[14,15,{open:[pane(null,7.3,.35,3.7)]}]]});
room({level:2,zone:'momentum',area:'Momentum Studio',finish:'maple',h:10.3,look:white,ceiling:{h:10.3,finish:'slats',paint:WALNUT},
  poly:[[99.9,5.08],[118.42,6.33],[118.42,15.4],[103.1,15.4],[103.1,7.6],[99.9,7.6]],
  sides:[[0,2,{open:[0,1].flatMap(span=>[[.5,4.6],[5.3,9.8]].map(([a,b])=>({span,...pane(null,span?8.6:18,a,b)})))}],
    [2,4,{finish:'slats',paint:WALNUT,bands:[{y0:0,y1:3,paint:0xdfe3e4}]}],[4,5],[5,6,{open:[bare(toMomentum)]}]]});

// --- Level 3
const turf=[corner,front(28.2),[28.2,11.2],[.8,11.2],[.8,14.1],[-4.04,14.1]];
// The sprint ramp climbs in a tall gap between the street and the studio above.
const gap=[[36.5,4.65],[28.2,5.2],[6,6.97]],toBalance=way(4.6,1.1),toSpark=way(17.45,2.3,2.7);
const looks=[way(43.14,5.6),way(86.21,1.8),pane(78.06,11,.5,2.7,{mull:2.75,bars:[]}),pane(61.9,9.5,.5,2.7,{mull:2.4,bars:[]})];
const gym3=[corner,bend,front(80.9),[80.9,6.15],[78.1,6.15],[78.1,10.4],[66.2,10.4],[66.2,15.9],[91.7,15.9],[91.7,24.7],[37.35,24.7],[37.35,24.1],[31.6,24.1],[31.6,15.65],[28.2,15.65],[28.2,11.2],[.8,11.2],[.8,14.1],[-4.04,14.1]];
room({level:3,zone:'strength',area:'Turf',poly:turf,finish:'turf',paint:0xfff8c8});
room({level:3,zone:'strength',area:'Level 3 fitness',poly:[front(28.2),...gym3.slice(1,16)],holes:[upper],slab:SLAB[3],finish:'track',paint:GRAY});
ceilings.push({level:3,zone:'strength',y:4.1,finish:'acoustic',step:1.5,holes:[upper],poly:[front(36.5),...gym3.slice(1),corner,front(6),gap[2],gap[1],gap[0]]},
  {level:4,zone:'strength',y:ROOF-L4,finish:'metal',step:1.9,poly:[front(6),front(36.5),...gap]});
room({level:3,zone:'strength',poly:gym3,h:4.1,look:white,sides:[[0,2,{open:[pane(null,51.4,.35,3.9),{span:1,...pane(null,33,.35,3.9)}]}],[2,3,{open:[toBalance]}],[3,8],
  [8,9,{open:[toSpark]}],[9,10,{open:looks}],[13,15],[15,16,{paint:COAL}],[16,18],[18,19,{open:[pane(null,8,.35,3.9)]}]]});
walls.push({zone:'strength',level:3,y:4.1,h:ROOF-L3-4.1,front:false,...white,path:[gap[2],front(6),front(36.5)],open:[{span:1,at:15.3,w:30,...glass(.3,6.3,{bars:[2.2,4.2]})}]},
  {zone:'strength',level:3,y:4.1,h:SLAB[4],path:gap,front:false,...white},
  {zone:'strength',level:4,y:4.2,h:ROOF-L4-4.2,path:gap.slice(1),front:false,...white});
room({level:3,zone:'spark',area:'Spark Studio',finish:'maple',paint:0x9cbbff,h:4,look:white,ceiling:{h:4},
  poly:[[91.7,16.3],[117.4,16.3],[117.4,24.7],[98.3,24.7],[98.3,18.7],[91.7,18.7]],sides:[[0,5],[5,6,{open:[bare(toSpark)]}]]});
room({level:3,zone:'balance',area:'Balance Studio',finish:'maple',h:4,look:white,ceiling:{h:4},
  poly:[front(80.9),front(99.7),[99.7,7.8],[102.5,7.8],[102.5,10.8],[83.8,10.8],[83.8,6.15],[80.9,6.15]],
  sides:[[0,1,{open:[pane(null,18.4,.5,3.7)]}],[1,7],[7,8,{open:[bare(toBalance)]}]]});
// Courts 3 to 8 share one hall around Gym Services. The track hangs over it.
const services=[[37,29.1],[37,55.3],[47.9,55.3],[47.9,29.1]],round=arc(114.16,50.5,3.37,0,90,8);
const over=[[48.2,24.7],[117.53,24.7],...round,[48.2,53.87]],high=ROOF-L3,LOW=4.1;
maple(3,'courts3',[['Courts 7 and 8',rect(.3,24.7,48,58)],['Courts 3 to 6',rect(48,24.7,121.3,58)]],courts.slice(1),[services.slice().reverse()]);
walls.push({zone:'courts3',level:3,path:services,closed:true,h:LOW,front:false,paint:0xd9dadc,bands:[{y0:0,y1:1.1,paint:DARK}]});
const west3={level:3,zone:'courts3',poly:[[.3,24.7],[121.3,24.7],[121.3,58],[37.35,58],[.3,58]],h:LOW,look:block};
side(west3,[0,3,{bands:pads,open:looks.map(bare)}]);
side(west3,[3,5,{h:high,bands:pads,open:[pane(14.8,28,5.4,9.3,{bars:[]}),{span:1,...pane(44.7,25.4,7.7,9.3,{bars:[]})}]}]);
ceilings.push({level:3,zone:'courts3',y:LOW,poly:rect(.3,24.7,121.3,58),holes:[over,rect(.3,28.1,37.35,58),services]},
  {level:3,zone:'courts3',y:high,finish:'metal',step:1.9,poly:over},{level:3,zone:'courts3',y:high,finish:'metal',step:1.9,poly:rect(.3,28.1,37.35,58)});
// Red edge of the track, then the white walls above it.
walls.push({zone:'courts3',level:3,y:LOW,h:SLAB[4],path:[[48.2,53.87],[48.2,24.7],[117.53,24.7],...round,[48.2,53.87]],front:false,paint:RED},
  {zone:'courts3',level:3,y:LOW,h:SLAB[4],path:[[.3,28.1],[37.35,28.1],[37.35,58]],front:false,paint:RED},
  {zone:'courts3',level:4,path:[[48.2,53.87],[48.2,24.7],[117.53,24.7]],h:ROOF-L4,front:false,...block},
  {zone:'courts3',level:4,path:[[.3,28.1],[31.6,28.1]],h:ROOF-L4,front:false,...block});

// --- Level 4
const lanes=[[114.16,50.5,3.37,0,90],[44.46,50.5,3.37,90,180],[51.36,15.82,10.27,180,273.8],[112.03,15.14,5.5,273.8,360]];
// A closed line around the track, so far outside its inner edge.
export const lane=out=>lanes.flatMap(([u,v,r,from,to])=>arc(u,v,r+out,from,to,r>9?14:10));
const core=[[114.5,24.7],[114.5,11.4],[98.2,11.2],[75,10.3],[75,9],[47.4,9],[47.4,15.7],[41.16,15.7],[41.16,50.5],...arc(44.46,50.5,3.3,180,90,8).slice(1)];
const top=ROOF-L4,toRacket=way(61.3,2.2,2.7),toElevation=way(10.3,1.8,2.3);
const well=[...over.slice(1,-1),[48.2,53.87],...core.slice().reverse()];
const outer=[gap[1],gap[0],front(36.5),bend,[60.67,1.12],[60.67,2],[121.3,5.96],[121.3,58],[37.35,58],[37.35,28.1],[31.6,28.1],[31.6,24.1],[31.6,15.65],[28.2,15.65]];
room({level:4,zone:'track',area:'Level 4 track',poly:outer,holes:[well,upper],bare:well.map((p,i)=>p.map((x,k)=>(x+well[(i+1)%well.length][k])/2)),slab:SLAB[4],finish:'track',paint:GRAY,
  h:top,look:white,ceiling:{h:top,finish:'metal',step:1.9,holes:[well]},
  sides:[[2,8,{open:[pane(null,10.7,.35,5),{span:1,...pane(null,12.6,.35,5)},{span:3,...pane(null,60,.35,5)},{span:4,...pane(null,51.4,.35,5)},{span:5,...pane(82.5,74,.35,5)}]}],
    [10,11],[12,13],[13,14,{open:[toElevation,pane(7.1,3.3,.3,3)]}]]});
walls.push({zone:'track',level:4,h:top,front:false,paint:COAL,step:1.7,path:[[117.53,24.7],...core,[48.2,53.87]],open:[{span:5,at:75-61.3,w:2.2,y1:2.7}]});
const glassy=v=>[{c:11.3,w:1,y1:2.3},{c:10.25,w:1,...glass(.02,2.9,{bars:[],mull:2})},{c:12,w:.3,...glass(.02,2.9,{bars:[],mull:2})}].filter(o=>o.c<v);
room({level:4,zone:'racket',area:'Racquetball',poly:rect(60.05,9,62.55,12.2),finish:'maple',h:3,look:white,ceiling:{h:3},
  sides:[[0,1,{open:[{...toRacket,lining:false}]}],[1,4,{open:glassy(13).flatMap(o=>[o,{span:2,...o}])}]]});
for(const [name,a,b,k] of [['west',47.5,60.05,1],['east',62.55,75,3]]){
  const sides=[0,1,2,3].map(i=>[i,i+1,i===k?{open:glassy(13).map(bare)}:{}]);
  room({level:4,zone:'racket',area:'Racquetball, '+name,poly:rect(a,9.1,b,15.2),finish:'maple',h:5.3,look:white,ceiling:{h:5.3},sides})
}
room({level:4,zone:'elevation',area:'Elevation Studio',finish:'maple',h:4.2,look:white,ceiling:{h:4.2,finish:'slats',paint:WALNUT},
  poly:[[.3,7.42],gap[1],[28.2,11.9],[24.9,11.9],[24.9,20.7],[.3,20.7]],
  sides:[[0,1,{both:true,open:[pane(null,27.3,.4,3.8)]}],[1,2,{open:[bare(toElevation),bare(pane(7.1,3.3,.3,3))]}],[2,5],[5,6,{open:[pane(null,12.6,.4,3.8)]}]]});

// --- The main stair, one shaft through all five levels
walls.push({zone:'stair',y:0,level:0,path:[[31.6,24.1],[31.6,15.65]],h:ROOF-LL,front:false,finish:'slats'},
  {zone:'stair',level:0,path:[[37.35,24.1],[31.6,24.1]],h:L4-LL-.1,front:false,...white},
  {zone:'stair',level:1,path:[[37.35,15.4],[37.35,24.1]],h:L3-.1,front:false,...white});
const flight=(a,b,y0,mid,y1,end)=>({zone:'stair',area:'Main stair',w:1.97,finish:'stone',paint:0xe9e8e4,top:0xb9bcc0,
  runs:[{a:[32.94,a],b:[32.94,21.93],y0,y1:mid},{a:[35.73,21.63],b:[35.73,b],y0:mid,y1}],landings:[{y:mid,poly:[[31.9,21.93],[34.3,21.93],[34.3,21.63],[36.72,21.63],[36.72,24],[31.9,24]]}]});
const stairs=[flight(16.14,19.8,LL,-1.238,0),...[0,L2,L3].map((y,i)=>flight(17.35,17.35,y,y+2.832,[L2,L3,L4][i])),
  {zone:'lobby',ramp:'floor',w:8.55,rail:false,area:'Lobby',finish:'stone',paint:0xffffff,runs:[{a:[7.34,11.375],b:[19.5,11.375],y0:street,y1:0}]},
  {zone:'strength',ramp:true,w:2.35,rail:1,kind:'solid',area:'Sprint ramp',finish:'turf',paint:0xfff8c8,runs:[{a:[12.33,5.16],b:[36.72,3.15],y0:L3,y1:L4}]}];
const bars={kind:'bars',paint:0xe4e5e6,top:0xb9bcc0},clear={paint:0xb9bcc0,top:0xb9bcc0};
const rails=[
  {level:1,zone:'hall',...bars,path:[[28.25,7.2],[28.25,9.12],[36.68,9.12],[36.68,7.2]]},
  {level:1,y:street,zone:'lobby',...clear,path:[[1.2,21.3],[7.34,21.3]]},
  {level:1,zone:'hall',...clear,path:[[34.33,18.4],[34.33,19.83],[34.72,19.83]]},{level:1,zone:'hall',...clear,path:[[36.75,19.83],[37.3,19.83]]},
  ...[2,3].map(level=>({level,zone:['cardio','strength'][level-2],...clear,path:[[33.95,17.35],[34.72,17.35]]})),
  {level:2,zone:'cardio',...clear,path:[[36.75,17.35],[37.3,17.35]]},
  {level:2,zone:'cardio',...bars,path:[[74.2,6.77],[37.9,6.77],[37.9,15.3]]},{level:2,zone:'cardio',...bars,path:[[10.56,12.95],[10.56,8.97],[19,8.97],[19,12.95]]},
  {level:3,zone:'strength',...clear,path:[[36.75,17.35],[36.75,24.1]]},
  {level:4,zone:'track',...clear,path:[[31.6,17.35],[34.72,17.35]]},{level:4,zone:'track',...clear,path:[[36.75,17.35],[36.75,24.1],[31.6,24.1]]},
  {level:4,zone:'track',kind:'solid',path:[[28.2,5.2],[36.5,4.5]]},
  {level:4,zone:'track',...bars,path:[[31.6,28.1],[37.35,28.1],[37.35,58]]},{level:4,zone:'track',...bars,path:over.slice(1)}
];
const post=(level,zone,h,list,o={w:.75,d:.75})=>list.map(([u,v])=>({level,zone,h,u,v,paint:0xf1f0ec,...o})),pipe={r:.35};
const columns=[
  ...post(0,'power',4,[19.07,10.2].flatMap(u=>[41.05,32.85,24.72].map(v=>[u,v]))),
  ...post(1,'fitness',L2+3.9,[[65.88,6.9],[57.01,6.9],[48.2,6.9]]),
  ...post(1,'fitness',3.9,[[110.05,6.5],[101.25,5.9],[92.37,5.3],[83.57,4.7],[74.76,4.05],[65.88,3.4],[57.01,2.8],[48.2,2.15]],pipe),
  ...post(2,'cardio',3.9,[[92.3,4.86],[83.49,4.2],[74.69,3.61],[65.81,3.03],[56.93,2.37]],pipe),
  ...post(2,'cardio',3.9,[[37.49,6.4],[27.88,5.45],[19.08,6.33],[10.2,7.14],[-2.79,7.14]]),
  ...post(2,'momentum',10.3,[[109.98,6.6],[101.3,6]],pipe),
  ...post(3,'strength',4.1,[[74.69,3.61],[65.81,2.95],[56.93,2.37],[48.13,1.71]],pipe),...post(3,'balance',4,[[92.3,4.86],[83.9,4.3]],pipe),
  ...post(3,'strength',4.1,[[65.81,16.3],[65.81,6.7],[56.93,6.7],[48.13,6.7],[37.69,6.7],[37.69,15.79],[27.88,7],[19.08,7.4],[10.2,7.5],[-2.79,7.14]]),
  ...post(4,'track',top,[109.98,101.17,92.3,83.49,74.69,65.81,56.93,48.13].map(u=>[u,57.5]),pipe),...post(4,'track',top,[[74.69,3.69],[65.81,3.03],[56.93,2.37],[48.13,1.71]],pipe),
  ...post(4,'track',top,[[37.69,6.7]])
];

// Lamps in even rows, left out where the ceiling has an opening.
const lamps=[];
function rows(level,zone,y,[a,b,nu],[c,d,nv],o,{poly,holes=[],slant=0}={}){
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
    const u=a+(b-a)*(nu>1?i/(nu-1):.5),v=c+(d-c)*(nv>1?j/(nv-1):.5)+slant*(u-a),{w=.6,d:e=.6}=o;
    const at=[[0,0],[-w/2,0],[w/2,0],[0,-e/2],[0,e/2]].map(([p,q])=>[u+p*1.1,v+q*1.1]);
    if(poly&&!at.every(p=>within(poly,...p))||holes.some(h=>at.some(p=>within(h,...p))))continue;
    lamps.push({level,zone,y,u,v,...o})
  }
}
const strip={kind:'panel',w:2.4,d:.14,power:3.2,bright:2.6},bay={kind:'bay',w:.55,d:.55,up:1.1,bright:3.4,tint:[1,.975,.94]},dot={kind:'panel',w:.24,d:.24,power:9,bright:3};
rows(0,'power',3.45,[3,24.6,7],[21.5,44,8],{...strip,kind:'line',up:.5,w:2.2,power:4.4},{holes:[overPower]});
rows(0,'power',2.98,[29,29,1],[38.5,42,2],{kind:'panel',w:.6,d:1.2});
rows(0,'ride',3.58,[30,35.4,3],[26,35,4],{...strip,w:1.6,power:1.5});
rows(0,'lower',3.38,[20,35,5],[8.3,13.5,3],{...strip,w:1.2,power:7},{poly:[[18,6.95],[37.35,6.95],[37.35,18],[24.2,18],[24.2,11.85],[28.2,11.85],[28.2,9.75],[18,9.75]],holes:[well1]});
rows(0,'lower',3.38,[25.8,25.8,1],[14,17.5,2],{...strip,w:1.2,power:7});
rows(0,'pool',13.2,[41.5,117.5,12],[18.5,55,5],{...bay,power:17,tint:[.95,.98,1],up:1},{poly:ceilings.find(c=>c.zone==='pool').poly});
rows(1,'lobby',3.88,[-1.5,18,8],[8.4,14.6,3],dot,{poly:entry,holes:[gates]});rows(1,'lobby',3.88,[2.6,6,2],[16.5,23.8,4],dot);
rows(1,'hall',3.88,[21,36.5,6],[8.3,14,3],{...strip,w:1.4},{holes:[well1]});rows(1,'hall',3.88,[20.7,20.7,1],[17,23.4,4],dot);
rows(1,'fitness',3.88,[41.5,115,18],[3.3,3.3,1],strip,{poly:[[43.9,1.5],...east.slice(1)],slant:.062});rows(1,'fitness',3.88,[76,96,6],[8.4,8.4,1],strip);rows(1,'fitness',3.88,[39.4,42,2],[5.8,5.8,1],{...strip,w:1.2});
rows(1,'courts1',8.7,[4,33.8,6],[28,55,6],{...bay,power:7,up:1.4});
const plate2=floors.find(f=>f.zone==='cardio').poly;
rows(2,'cardio',3.88,[-1.5,97,25],[4.2,14.4,4],strip,{poly:plate2,holes:[up]});
rows(2,'momentum',10.28,[105,116,4],[8.2,13.8,3],{...strip,power:9});rows(2,'momentum',10.28,[101.3,101.3,1],[6.4,6.4,1],{...strip,w:1.4,power:9});
rows(3,'strength',4.08,[30,89.5,16],[4,23,6],strip,{poly:gym3,holes:[upper,...[[front(6),front(36.5),...gap]]]});
rows(3,'strength',4.08,[-2,25.5,7],[7.9,10.1,2],strip,{poly:gym3});
rows(4,'strength',4.9,[10,34,6],[3.9,3.9,1],{...bay,power:3.2,up:.4},{slant:-.05});
// The shaft of the stair has lamps under its landings, and daylight from the top.
for(const y of [-1.238,2.832,8.318,13.805])lamps.push({zone:'stair',y:y-.27,u:34.3,v:22.8,...strip,level:1,power:4});
for(const y of [3.9,L2+3.9,L3+4.1])lamps.push({zone:'stair',level:1,y:y-.02,u:34.3,v:16.6,...strip,w:2,power:3});
rows(3,'spark',3.98,[93.5,115.5,8],[17.5,23.3,3],{...strip,w:1.6},{poly:floors.find(f=>f.zone==='spark').poly});
rows(3,'balance',3.98,[82.5,100.5,6],[4.9,9.6,3],{...strip,w:1.6},{poly:floors.find(f=>f.zone==='balance').poly});
rows(3,'courts3',9.2,[3.5,34.5,6],[31,55.5,5],{...bay,power:7.5,up:1.6});rows(3,'courts3',9.2,[50.6,115,12],[27.3,51.3,5],{...bay,power:7.5,up:1.6});
rows(3,'courts3',LOW-.02,[3,119.5,18],[26.4,26.4,1],{...strip,w:1.4},{holes:[over]});rows(3,'courts3',LOW-.02,[39,119.5,12],[56.4,56.4,1],{...strip,w:1.4});rows(3,'courts3',LOW-.02,[40.2,44.6,2],[28.3,28.3,1],{...strip,w:1.6});rows(3,'courts3',LOW-.02,[119.4,119.4,1],[30,52,5],{...strip,w:1.4});
rows(4,'track',4.5,[40.5,116,12],[4.1,4.1,1],{...bay,power:13,up:.8,w:.4,d:.4},{slant:.04});rows(4,'track',4.5,[40.5,116,12],[55.9,55.9,1],{...bay,power:13,up:.8,w:.4,d:.4});
for(const u of [39.3,119.4])rows(4,'track',4.5,[u,u,1],[11,51,8],{...bay,power:13,up:.8,w:.4,d:.4});rows(4,'track',4.5,[30,34,2],[8,26,4],{...bay,power:11,up:.8,w:.4,d:.4},{holes:[upper]});
rows(4,'racket',5.28,[50,57.6,3],[10.9,13.4,2],{...strip,w:1.2,power:5});rows(4,'racket',5.28,[65,72.6,3],[10.9,13.4,2],{...strip,w:1.2,power:5});rows(4,'racket',2.98,[61.3,61.3,1],[10.6,10.6,1],{kind:'panel'});
rows(4,'elevation',4.18,[3,26,7],[8.6,19,4],strip,{poly:floors.find(f=>f.zone==='elevation').poly});

const ring=(n,r,from,to,seed)=>Array.from({length:n},(_,i)=>{
  const a=(from+(to-from)*(i+.5)/n)*Math.PI/180,k=r*(1+.3*((i*37+seed)%11)/11);return [58.6+k*Math.sin(a)*1.25,29-k*Math.cos(a),6+(i*5+seed)%4]
});
export const plan={
  name:'Nicholas Recreation Center',origin,angle,floor,
  levels:['LL',1,2,3,4].map((mark,i)=>({y:heights[i],h:[4,3.9,3.9,4.1,4.6][i],mark,name:i?'L'+mark:mark,title:i?'Level '+mark:'Lower Level'})),
  spawn:{u:4.1,v:9.3,yaw:150,level:1,y:street,pitch:2},exits:[3.2,5.4].map(u=>({u,v:6.2,yaw:0,level:1,y:street})),
  floors,ceilings,walls,stairs,rails,columns,lamps,
  elevators:[{u:29.79,v:14.55,yaw:180}],
  light:{lamp:1,day:1.3},
  // Seen out of a street window and back in through one higher up.
  apart:{lobby:['courts3','elevation','strength','track'],fitness:['courts3','elevation','strength','track','balance','ride','power','courts1'],stair:['courts1','power','lobby'],power:['fitness'],ride:['fitness'],hall:['courts3','elevation','track','ride'],cardio:['courts3','elevation','track']},
  // Dayton Street with its halls to the north, East Campus Mall to the west,
  // the Kohl Center lawn to the south. Shapes only, no real fronts.
  outlook:{y:-.8,ground:0x74904f,
    yards:[{color:0xb9b4a9,poly:[[-4.8,-.7],[122,-.7],[122,9.4],[117.8,9.4],[117.8,6.3],[43.85,1.05],[43.85,4.75],[37.65,4.75],[37.65,7.05],[7.25,7.05],[7.25,5.15],
      [.95,5.15],[.95,6.55],[-3.1,6.55],[-3.1,13.25],[.25,13.25],[.25,58.5],[-4.8,58.5]]}],
    areas:[{from:270,to:90,near:0,far:8,color:0xb9b4a9},{from:270,to:90,near:8,far:28,color:0x55575a},{from:255,to:300,near:0,far:45,color:0xb9a58f},{from:120,to:250,near:0,far:16,color:0x77787a},{from:130,to:230,near:45,far:110,color:0xbdb9b0}],
    trees:[...ring(9,70,300,425,3),...ring(11,80,120,250,7),...ring(6,84,258,290,1)],
    lamps:[[-6,-14],[22,-17],[50,-20],[78,-18],[106,-15],[134,-12]],
    skyline:[{from:296,to:424,near:78,low:12,high:36,color:0xb58f74},{from:290,to:430,near:170,low:18,high:56,color:0xa9a7a2},{from:150,to:215,near:130,low:15,high:19,color:0xc9c4b8},{from:226,to:262,near:88,low:9,high:13,color:0xbdb5a6},{from:70,to:125,near:190,low:10,high:44,color:0xb4a99c}]}
};
