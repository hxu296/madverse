// The Bakke as plan data for the hall kit: floors, ceilings, walls, glass,
// balconies, stairs and lamps. Outlines are in bakke-shape.js, everything that
// is drawn by hand in bakke-fixtures.js. Heights are estimates, see docs/bakke.md.
import * as S from './bakke-shape.js';
import {LEVELS as Y,angle,floor,origin} from './bakke-place.js';
import {solids as equipment} from './bakke-people.js';
import {arc,covers,spans} from './venue-plan.js';

const ROOF=20.4,LOW=4.3,SLAB=Y[1]-LOW,TOP=ROOF-Y[2],ATTIC=ROOF-Y[3],UNDER=4.5;
export const TINT={white:0xf0eeea,dark:0x54565e,tan:0xe3d9c6,stone:0xc4b38f,gray:0x9a9692,ink:0x707075,carpet:0x857a73,
  track:0x8f2f3a,mat:0x6d7177,steel:0xc9ccd0,oak:0xc49a68,light:0xd4d4d0};
const {white,dark,tan,stone,gray,ink,carpet,mat,steel}=TINT;
const [cu,cv,cr]=S.DRUM;

// [level, zone, name on screen, outline, finish, more]
const floors=[
  [0,'lobby','Entrance',S.vestibule,'track',{paint:carpet}],
  [0,'lobby','Lobby',S.mat,'track',{paint:carpet}],
  [0,'lobby','Lobby',S.lobby,'terrazzo'],
  [0,'lobby','Shake Smart',S.stall,'terrazzo'],
  [0,'lobby','Atrium',S.atrium,'terrazzo'],
  [0,'hall','West hall',S.westHall,'terrazzo'],
  [0,'hall','East hall',S.eastHall,'terrazzo'],
  [0,'strength','Strength floor',S.strength,'track',{paint:gray}],
  [0,'strength','Powerlifting',S.lifting,'track',{paint:dark}],[0,'strength','',S.adapted,'track',{walk:false,paint:dark}],
  [0,'pool','Cove Pool',S.pool,'deck',{holes:[S.basin],slab:.3,edge:0xe9efee}],
  [0,'pool','',S.basin,'water',{y:-.1,walk:false}],
  [0,'courts34','Courts 3 and 4',S.courts34,'maple'],
  [0,'courts12','Courts 1 and 2',S.courts12,'maple'],
  [0,'rink','Ice rink lobby',S.skates,'track',{paint:dark}],
  [0,'rink','Sub-Zero Ice Center',S.rink,'track',{paint:dark,holes:[S.ice],slab:.02}],
  [0,'rink','Sub-Zero Ice Center',S.ice,'ice'],
  [1,'second','Floor 2 gallery',S.floor2,'track',{paint:carpet,holes:[S.well2],slab:SLAB}],
  [2,'third','Fitness floor',S.fitness3,'track',{paint:ink,holes:[S.well3,S.circle(...S.DRUM)],slab:SLAB}],
  [2,'third','Turf',S.turf,'turf'],
  [2,'climb','Mt. Mendota climbing wall',S.climb,'track',{paint:mat}],
  // Mats below both climbing walls, one step high.
  [2,'climb','Mt. Mendota climbing wall',S.mats,'track',{paint:0x4d6a86,y:.2,slab:.2,edge:0x3c566e}],
  [2,'drum','Halo',S.circle(...S.DRUM),'track',{paint:dark}],
  [2,'courts58','Courts 5 to 8',S.courts58,'maple'],
  [3,'fourth','Track and lake view',S.deck4,'track',{paint:ink,holes:[S.well4,S.core4],slab:Y[3]-Y[2]-UNDER}],
  [3,'courts58','Running track',S.trackDeck,'track',{paint:ink,holes:[S.courtWell],slab:.7}],
  [3,'drum','Orbit',S.circle(...S.DRUM),'track',{paint:gray}]
].map(([level,zone,area,poly,finish,more])=>({level,zone,area,poly,finish,...more}));

// Heights above the level. Two floors high where a balcony looks down.
// The round ceilings end inside the oak bands around them.
const disk=S.circle(cu,cv,cr+.06,36);
const ceilings=[
  [0,'lobby',S.vestibule,3,null],[0,'lobby',S.porch,4.2,'wood',0xd8cabb],[0,'lobby',S.eaves,LOW],[0,'lobby',S.ledge,LOW],
  [0,'lobby',S.high,Y[1]+LOW],[0,'strength',S.ceiling1,LOW,null,white,[S.well2]],[0,'strength',S.adapted,LOW],
  [0,'hall',S.westHall,3.6],[0,'hall',S.eastHall,3.6],[0,'pool',S.pool,7.5,null,0xf4f7f6],
  [0,'courts34',S.courts34,8.7,'metal'],[0,'courts12',S.courts12,8.8,'metal'],[0,'rink',S.rink,8,'metal'],[0,'rink',S.skates,3.6],
  [1,'second',S.floor2,LOW,null,white,[S.well3]],
  [2,'third',S.ceiling3,UNDER,null,dark,[S.well4]],[2,'drum',disk,3.7],
  [2,'courts58',S.courts58,Y[3]-Y[2]-.7,null,white,[S.courtWell]],
  [3,'fourth',S.roof4,ATTIC,'metal',white,[S.core4]],[3,'courts58',S.trackDeck,ATTIC,'metal',white],[3,'drum',disk,2.9]
].map(([level,zone,poly,y,finish=null,paint=finish?undefined:white,holes])=>({level,zone,poly,y,finish,paint,holes}));

// Rooms on either side of a wall. A side that nobody sees is not built.
const open=[
  [S.vestibule,S.lobby,S.mat,S.stall,S.atrium,S.westHall,S.eastHall,S.strength,S.lifting,S.adapted,S.pool,S.courts34,S.courts12,S.rink,S.skates],
  [S.floor2,S.high],[S.fitness3,S.turf,S.climb,S.courts58],[S.roof4,S.trackDeck]
].map((list,i)=>list.map(poly=>({poly,holes:i===3?[S.core4]:[]})));
// To the left of a path, where the kit puts the front of a wall.
const normal=({d})=>[d[1],-d[0]];
function sides(w,level){
  const s=spans(w).sort((a,b)=>b.length-a.length)[0],n=normal(s),t=(w.t??.2)/2+.2;
  return [1,-1].map(k=>open[level].some(r=>covers(r,(s.a[0]+s.b[0])/2+n[0]*t*k,(s.a[1]+s.b[1])/2+n[1]*t*k)))
}
const wall=(level,zone,path,h,more)=>{
  const w={level,zone,path,h,paint:more?.finish?undefined:white,...more},[front,back]=sides(w,level);
  return {...w,open:[],...!front&&{front:false},...!back&&!w.back&&{back:false}}
};
const line=(...n)=>n.flatMap((x,i)=>i%2?[]:[[x,n[i+1]]]);
const court={finish:'block',paint:tan},tile={finish:'tile'};
const walls=[
  wall(0,'lobby',line(12.5,-6.6,12.5,-24.2,10.85,-24.2,10.85,-17.8,6.48,-17.8,6,-20.32,5.8,-21.52),LOW,{finish:'block',paint:stone,t:.2}),
  wall(0,'lobby',line(-9.61,-11,-13.01,-10.58,-12.4,-6.58),4.2,{finish:'block',paint:stone}),
  wall(0,'lobby',line(-12.9,-10.5,-14.95,-21.4,-12.4,-21.45),LOW,tile),
  wall(0,'lobby',line(5.72,-21.38,7.64,-21.68,9.27,-22.49,10.29,-23.31,11.04,-24.11),LOW,{finish:'battens'}),
  wall(0,'lobby',line(10.95,-24.1,13.9,-24.1,13.9,-30.25,14.8,-30.25),LOW),
  wall(0,'lobby',line(14.9,-33.1,14.9,-36,7.2,-36,7.2,-40.4,3.1,-40.4),LOW),
  wall(0,'lobby',line(-18.91,-29.5,-20.9,-29.3,-21.4,-29.3),LOW),
  wall(0,'lobby',line(-21.5,-24.8,-21.5,-16.4,-16.8,-16.4,-16.8,-25.2),LOW),
  wall(0,'lobby',line(-17,-25.13,-16.4,-24.22,-15.28,-23.01,-13.66,-21.89,-12.34,-21.38,-11.69,-20.25),LOW,{finish:'battens'}),
  // From the hall ceilings up to the white ones of the atrium.
  {level:0,zone:'lobby',path:line(14.85,-30.35,14.85,-33.1),y:3.6,h:LOW-3.6,paint:white},
  {level:0,zone:'lobby',path:line(-21.45,-29.2,-21.45,-24.8),y:3.6,h:LOW-3.6,paint:white},
  wall(0,'hall',line(-21.4,-29.3,-43.4,-29.3,-43.4,-40.7,-46.4,-40.7,-46.4,-29.3,-50.8,-29.3,-50.8,-26.7,-23.23,-26.7,-22.08,-26.03,-21.49,-24.76),3.6),
  wall(0,'hall',line(14.8,-30.25,82.6,-30.25,82.6,-33.4,56.6,-33.4,56.6,-47.8,53.5,-47.8,53.5,-33.2,31.6,-33.2,31.6,-38.7,28.7,-38.7,28.7,-33.2,14.8,-33.2),3.6),
  wall(0,'strength',line(-43.3,-48.4,-43.3,-29.4,-19.1,-29.4),LOW),wall(0,'strength',line(1.3,-68.5,1.35,-50.01,3.2,-40.32),LOW),
  wall(0,'pool',line(7.5,-68,17.4,-68,17.4,-65.7,31.5,-65.7,31.5,-38.8,28.7,-38.8,28.7,-39.7,24.2,-39.7,24.2,-40.4,3.85,-40.4,3.31,-41.06,2,-49.99,2,-68),7.5,tile),
  wall(0,'courts34',[[94.72,-65.4],[96.12,-64.82],[96.7,-63.42],[96.7,-35.58],[96.12,-34.18],[94.72,-33.6],[58.78,-33.6],[57.38,-34.18],[56.8,-35.58],[56.8,-63.42],[57.38,-64.82],[58.78,-65.4]],8.7,{closed:true,...court}),
  wall(0,'courts12',line(-10.4,-5.49,-12.66,-5.5,-14.01,-16.1,-52.3,-16.1,-52.3,16.4,-17.49,16.4),8.8,court),
  wall(0,'courts12',line(-17.49,16.4,-16.26,16.2,-14.13,14.87,-12.81,12.54,-12.2,9.52,-10.4,-5.49),8.8,{...court,back:{zone:'outside',finish:'block',paint:stone},base:false}),
  // One wall with a window between the rink and its lobby.
  {level:0,zone:'rink',path:line(21.5,-2.9,21.5,-11),h:8,t:.4,paint:white,back:court},
  wall(0,'rink',line(21.6,-11,21.6,-20.5,81.63,-20.5,89,-16.06,89,9.8,75.5,9.8,75.5,13.8,35.2,13.8,35.2,9.8,21.6,9.8,21.6,-2.9),8,court),
  wall(0,'rink',line(21.3,-2.8,12.6,-2.8,12.6,-11.1,21.3,-11.1),3.6),
  // The upper half of the lobby: offices to the east, game room to the west.
  {level:0,zone:'lobby',path:line(7.4,-13.1,6.5,-17.7,6,-20.3,5.8,-21.5,4,-33.7),y:LOW,h:Y[1],paint:white,back:false,base:false},
  {level:0,zone:'lobby',path:line(-10.1,-14.9,-9.8,-13.1,7.4,-13.1),y:4.2,h:Y[1]+.1,paint:white,t:.2,back:false,base:false,
    open:[{span:1,at:8.6,w:16.4,y0:1.4,y1:5.2,kind:'glass',frame:steel,mull:1.8}]},
  wall(1,'second',line(1.3,-67.5,1.35,-50.01,3.09,-41.05,3.84,-40.4,7.2,-40.4,7.2,-36,12.4,-36,12.4,-33.6,3.9,-33.6),LOW),
  wall(1,'second',line(-10,-14.8,-13.7,-14.8,-13.7,-16.3,-15.1,-16.3,-15.1,-23.6,-20.6,-23.6,-20.6,-26.5,-20.4,-28.49),LOW),
  wall(1,'second',line(-20.4,-28.49,-21.09,-30.46,-24.59,-36.95,-25.57,-38.32,-26.92,-39,-28.18,-38.9,-34.97,-37.1,-42.16,-35.01,-43.21,-34.24,-43.5,-32.99),LOW,{finish:'wood'}),
  wall(1,'second',line(-43.5,-32.99,-43.5,-29.8,-41.1,-29.8,-41.1,-27.6,-46.1,-27.6,-46.1,-39.6),LOW),
  wall(2,'third',line(1.5,-71.5,1.6,-44.12,2.19,-42.34,2.97,-41.07,4.13,-40.3,7.2,-40.3,7.2,-36,18.3,-36,18.3,-32.8,7.5,-32.8),UNDER,{paint:dark}),
  wall(2,'third',line(-14.43,-8.21,-15.83,-8.71),TOP),
  wall(2,'third',line(-41,-5.1,-41,-16.49,-41.48,-18.2),TOP,{finish:'block',paint:stone}),
  wall(2,'third',line(-41.48,-18.2,-46.5,-18.2,-46.5,-26.4,-41.57,-26.4,-40.8,-28.92,-40.8,-34.5),UNDER,{paint:dark}),
  wall(2,'climb',line(-40.7,-34.4,-45.5,-34.4),UNDER),
  wall(2,'climb',line(-45.5,-34.4,-54.6,-34.4,-54.6,-29.1,-57.6,-29.1,-57.6,-35),TOP),
  wall(2,'courts58',line(96.7,-33.6,18.4,-33.6,18.4,-66.3),Y[3]-Y[2],court),
  wall(2,'courts58',line(18.4,-66.3,96.7,-66.3,96.7,-33.2),TOP,court),
  wall(3,'fourth',line(17.4,-72.1,17.4,-66.3,18.5,-66.3),ATTIC),
  wall(3,'fourth',line(-40.6,-20.6,-40.6,-18.1,-54.6,-18.1,-54.6,-23,-45.6,-23,-45.5,-34.4),ATTIC),
  {level:3,zone:'third',path:line(-40.6,-20.6,-40.6,-18.1),h:ATTIC,paint:white,back:false,base:false},
  wall(3,'fourth',line(18.35,-59.55,5.55,-59.55,5.55,-40.15,7.15,-40.15,7.15,-36.15,18.35,-36.15),ATTIC,{paint:dark}),
  wall(3,'courts58',line(18.35,-36.15,18.35,-59.55),ATTIC),
  wall(3,'courts58',line(96.7,-33.2,18.5,-33.2),ATTIC),
  wall(3,'fourth',line(18.5,-33.2,7.5,-33.2),ATTIC)
];
const high=(span,at,w,y0,y1,mull=1.9)=>({span,at,w,y0,y1,kind:'glass',mull,frame:steel});
const find=(u,v)=>walls.find(w=>w.path[0][0]===u&&w.path[0][1]===v);
find(-10.4,-5.49).open.push(high(4,17.4,33,4.5,8.5,2.2));
find(21.6,-11).open.push(high(6,20.1,38,5.2,7.7,2.2));
find(18.4,-66.3).open.push(high(0,39,76,6.5,9,2),high(1,16.5,31,6.5,9,2));
find(96.7,-33.2).open.push(high(0,39,77,1,3.6,2));find(18.5,-33.2).open.push(high(0,5.4,10.4,1,3.6,2));

// Walls of glass. Two floors high on the lake and toward the front court.
const glass=(level,zone,path,h,{y=0,bars,mull=1.7,frame=steel,t=.12,doors=[]}={})=>walls.push({level,zone,path,y,h,t,base:false,
  open:spans({path}).flatMap(({length:l},span)=>{
    const d=doors.find(d=>d[0]===span);
    const pane=(a,b)=>({span,at:(a+b)/2,w:b-a,y0:0,y1:h,kind:'glass',bars,mull,frame});
    return d?[pane(.01,d[1]-d[2]/2),pane(d[1]+d[2]/2,l-.01),{span,at:d[1],w:d[2],y0:0,y1:h,...d[3]&&{kind:'door',mull:1.05},frame}]:[pane(.01,l-.01)]
  })});
glass(0,'lobby',line(-5.86,-7.25,-5.86,-.74,3.86,-.74,3.86,-7.25),3,{doors:[[1,4.92,2.12,true]]});
const front=line(-12.4,-6.54,-6.04,-6.54,-6.04,-7.25,4.04,-7.25,4.04,-6.54,12.4,-6.54);
// Three ways in. The panes above them have a wall of their own.
walls.push({level:0,zone:'lobby',path:front,h:2.45,t:.12,base:false,open:[...[0,1,3,4].map(span=>{
  const l=spans({path:front})[span].length;return {span,at:l/2,w:l-.02,y0:0,y1:2.45,kind:'glass',frame:steel,mull:1.7}
}),...[-3.35,-.8,1.75].map(u=>({span:2,at:u+6.04,w:1.85,y0:0,y1:2.45})),
  ...[[-6.03,-4.28],[-2.42,-1.73],[.13,.82],[2.68,4.03]].map(([a,b])=>({span:2,at:(a+b)/2+6.04,w:b-a,y0:0,y1:2.45,kind:'glass',frame:steel}))]});
glass(0,'lobby',front,1.75,{y:2.45});
glass(0,'strength',line(-18.96,-29.4,-19.11,-31.18,-27.38,-48.43),LOW,{bars:[2.5],frame:0x4a4e55});
glass(0,'strength',S.lake1,LOW,{bars:[2.9]});
glass(0,'strength',line(-43.3,-48.5,-27.5,-48.5),LOW,{bars:[2.9]});
glass(0,'pool',line(2,-68,7.5,-68),7.5,{bars:[2.5,5]});
glass(1,'second',S.lake2,LOW,{bars:[2.9]});
glass(2,'third',S.lake3,TOP,{bars:[3,5.5,7.6]});
glass(2,'climb',S.corner,TOP,{bars:[3,5.5,7.6]});
glass(2,'third',S.south3,TOP,{bars:[3,5.5,7.6]});
glass(2,'third',S.turf3,TOP,{bars:[3,5.5,7.6],doors:[[1,7,2,true],[1,21.8,2,true]]});
// Halo is a round room of glass, open to the north and south, under a drum of
// oak slats. Another one hangs above Orbit.
for(const from of [-68,112])glass(2,'drum',arc(cu,cv,cr+.1,from,from+136,12),3.05,{frame:0x6d737c,bars:[2.3]});
for(const [level,y,h] of [[2,3.05,Y[3]-Y[2]-3.05],[3,2.92,ATTIC-2.92]])
  walls.push({level,zone:'drum',path:S.circle(cu,cv,cr+.12,36),closed:true,y,h,t:.24,finish:'battens',base:false});
glass(3,'fourth',line(1.4,-71.56,5.49,-72.16,17.4,-72.16),ATTIC,{bars:[2.9]});

// Ways through: [level, u, v, width, height]. Each one cuts every wall it
// meets, and gets a frame and a threshold as deep as those walls.
export const ways=[[0,-12.84,-8.3,1.8,2.4],[0,12.55,-9,1.85,2.4],[0,21.5,-5,1.85,2.4],[0,30.1,-38.75,1.85,2.4],
  [0,60.2,-33.5,1.85,2.4],[0,80.3,-33.5,1.85,2.4],[0,56.7,-41.4,1.85,2.4],[2,18.35,-34.5,1.5,2.4]].map(([level,u,v,w,h])=>{
  const cut=walls.filter(k=>k.level===level&&!k.y).flatMap(k=>spans(k).map((s,span)=>{
    const p=[u-s.a[0],v-s.a[1]],at=p[0]*s.d[0]+p[1]*s.d[1],off=p[1]*s.d[0]-p[0]*s.d[1];
    return {k,span,at,off,d:s.d,hit:at>w/2&&at<s.length-w/2&&Math.abs(off)<.35}
  })).filter(c=>c.hit);
  for(const {k,span,at} of cut)(k.open??=[]).push({span,at,w,y0:0,y1:h});
  const deep=Math.max(...cut.map(c=>2*Math.abs(c.off)+(c.k.t??.2)))+.02,{d}=cut[0];
  const at=(s,t)=>[u+d[0]*s-d[1]*t,v+d[1]*s+d[0]*t];
  floors.push({level,zone:cut[0].k.zone,area:floors.find(f=>f.zone===cut[0].k.zone).area,y:.003,paint:0x77797c,
    poly:[at(-w/2,-deep/2),at(w/2,-deep/2),at(w/2,deep/2),at(-w/2,deep/2)]});
  return {level,zone:cut[0].k.zone,u,v,w,h,deep,turn:Math.atan2(d[1],d[0])*180/Math.PI,cuts:cut.length}
});
// Window between the skates and the ice, beside its door.
walls.find(w=>w.path[0][0]===21.5&&w.path[0][1]===-2.9).open.push({span:0,at:5.6,w:4.6,y0:.9,y1:2.9,kind:'glass',frame:0x33373d});

// Balconies. band is the look of the slab below the rail.
const rail=(level,zone,path,band,deep,more)=>({level,zone,path,band,deep,kind:'bars',top:0xdcdbd6,paint:0xc4c5c3,gap:.13,...more});
const rails=[
  rail(1,'second',S.balcony2,'white',SLAB),
  rail(1,'second',[...S.well2.slice(21),...S.well2.slice(0,19)],'oak',SLAB),
  rail(1,'second',line(-1.7,-40,-1.97,-40,-1.97,-40.5),'oak',SLAB),
  rail(2,'third',[...S.well3.slice(17),...S.well3.slice(0,17)],'oak',SLAB),
  rail(2,'third',line(.3,-39.6,.3,-40.5),'oak',SLAB),
  rail(3,'fourth',S.arcs.north,'oak',Y[3]-Y[2]-UNDER),rail(3,'fourth',S.arcs.south,'oak',Y[3]-Y[2]-UNDER),
  rail(3,'drum',[S.arcs.south.at(-1),...S.arcs.orbit,S.arcs.north[0]],null),
  rail(3,'fourth',S.lakeRail,'white',Y[3]-Y[2]-UNDER),rail(3,'fourth',line(-1.81,-68.2,-2.3,-68.7,-.4,-70.3),'white',Y[3]-Y[2]-UNDER),
  rail(3,'fourth',S.southRail,'dark',Y[3]-Y[2]-UNDER),
  rail(3,'courts58',[...S.courtWell,S.courtWell[0]],'white',.7),
  // Glass beside the gates, so the way in leads through them.
  {level:0,zone:'lobby',path:line(-5.2,-20,-4.62,-20),h:1.1},{level:0,zone:'lobby',path:line(.86,-20,1.85,-20),h:1.1},
  {level:0,zone:'lobby',path:line(2.85,-21.6,5.75,-21.4),h:1.1}
].map(r=>({...r,path:r.path.filter((p,i,a)=>!i||Math.hypot(p[0]-a[i-1][0],p[1]-a[i-1][1])>.03)}));

const landing=(v,...more)=>[[-7.2,v],[-4.77,v],[-4.77,-42.85],[-6.7,-42.85],[-7.2,-42.3],...more];
const flight=(level,runs,y,poly,more)=>({runs:runs.map(([a,b,from,to])=>({a,b,y0:from,y1:to})),landings:[{y,poly}],w:2.3,
  zone:'stair',area:'Main stair',rail:'bars',look:{paint:0xc4c5c3,top:0xdcdbd6,gap:.13},paint:0xe6e3dc,sides:0xf4f3ef,nose:0x2f3b55,...more});
const stairs=[
  flight(0,[[[-6,-34.71],[-6,-40.04],0,3.539],[[-4.77,-41.65],[-1.97,-41.65],3.539,Y[1]]],3.539,landing(-40.04)),
  flight(1,[[[-1.7,-38.45],[-4.77,-38.45],Y[1],7.61],[[-4.77,-41.65],[.3,-41.65],7.61,Y[2]]],7.61,landing(-37.25)),
  flight(2,[[[.3,-38.45],[-4.77,-38.45],Y[2],14.334],[[-4.77,-41.65],[-1.7,-41.65],14.334,Y[3]]],14.334,landing(-37.25)),
  flight(2,[[[-7.61,-59.51],[-4.74,-62.54],Y[2],13.627],[[-3.64,-63.86],[-.86,-67.52],13.627,Y[3]]],13.627,[[-5.61,-63.3],[-3.94,-61.71],[-2.7,-63.19],[-4.54,-64.59]],{zone:'third',area:'Lake stair'})
];

// Round white columns, as [u, v, from level, to height].
const columns=[...[[-16.7,-49.7],[-24.9,-45],[-8.8,-56],[-21.7,-38.5],[-12,-29.55],[-4.65,-29.55]].map(c=>[...c,0,ROOF]),[-12.7,-43.75,0,ROOF],
  [-5.5,-64.7,0,Y[3]],[-11.2,-58.6,0,Y[3]],[-2.7,-62.3,0,Y[2]],[-3.95,-50.65,0,Y[2]],[5.4,-29.6,0,LOW],[9.1,-29.6,0,LOW],[4.7,-33,0,LOW],[9,-33.2,0,LOW],[-12,-21.1,1,Y[2]-SLAB],
  ...[[-31.4,-34.55],[-18.7,-52.5],[-26.4,-47.9],[-34.7,-44.5],[-42.8,-39.1],[-51.8,-38.2],[-43.4,-42.3],[-13.7,-16.7]].map(c=>[...c,2,ROOF]),
  ...[[-31.1,-28.8],[-23.6,-28.8],[-31.9,-16.7],[-22.9,-16.7]].map(c=>[...c,2,ROOF]),...[[1.9,-70.6],[9,-70.6],[1.9,-65.9],[1.9,-57.7],[1.9,-49.6],[3.3,-41.4]].map(c=>[...c,3,ROOF])
].flatMap(([u,v,from,to])=>Y.flatMap((y,i)=>{
  // One piece for each floor it passes, in the zone of that floor.
  const top=Math.min(to,Y[i+1]??ROOF);
  return i<from||top<=y+.1?[]:[{level:i,u,v,r:.3,h:top-y,zone:Math.hypot(u-cu,v-cv)<cr?'drum':['strength','second','third','fourth'][i],paint:0xf3f2ee}]
}));
columns.push({u:-4.4,v:-40.05,w:.4,d:.4,h:Y[3],zone:'stair',paint:0xf3f2ee});

// A grid of lamps, as far as it falls on the given floors.
const grid=(level,zone,y,[a,b,c,d],step,room,more)=>{
  const out=[],fits=(u,v)=>[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].every(([p,q])=>covers(room,u+p,v+q));
  for(let u=a;u<=c+.01;u+=step)for(let v=b;v<=d+.01;v+=step)if(!room||fits(u,v))out.push({level,zone,y,u,v,...more});
  return out
};
const disc={kind:'disc',w:.62,d:.62,power:2.6},bay={kind:'bay',w:.6,d:1.3,power:3.6,up:.5,tint:0xfffaf0};
const strip=(level,zone,y,a,b,more)=>{
  const turned=Math.abs(b[1]-a[1])>Math.abs(b[0]-a[0]),n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3.2);
  return Array.from({length:n},(_,i)=>{
    const k=(i+.5)/n,l=Math.max(Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1]))/n-.25;
    return {level,zone,y,u:a[0]+(b[0]-a[0])*k,v:a[1]+(b[1]-a[1])*k,w:turned?.09:l,d:turned?l:.09,power:3.2,...more}
  })
};
const lamps=[
  ...[-8,-9.5,-11,-12.4].flatMap(v=>strip(0,'lobby',4.18,[-11,v],[11.8,v])),
  {level:0,zone:'lobby',y:2.98,u:-1,v:-4,w:3,d:.3,power:1.2},
  ...grid(0,'lobby',Y[1]+LOW-.02,[-9,-32.5,7,-14],2.3,{poly:S.high},{...disc,power:5}),
  ...grid(0,'strength',LOW-.02,[-26,-67,13,-17.3],2.35,{poly:S.ceiling1,holes:[S.well2]},disc),...grid(0,'strength',LOW-.02,[-41,-46,-22,-31],3,{poly:S.adapted},disc),
  ...grid(0,'lobby',LOW-.02,[7.8,-23.5,12,-14],2.1,{poly:S.eaves},disc),...strip(0,'lobby',LOW-.02,[-12.8,-20],[-11.3,-13.6],{w:.3}),
  ...strip(0,'hall',3.58,[16,-31.8],[81,-31.8]),...strip(0,'hall',3.58,[-49,-28],[-23,-28]),
  ...strip(0,'hall',3.58,[30.1,-38],[30.1,-34]),...strip(0,'hall',3.58,[55,-47],[55,-34]),...strip(0,'hall',3.58,[-44.9,-40],[-44.9,-30]),
  ...grid(0,'rink',3.58,[14.5,-9.5,20.5,-4],2.6,null,disc),
  ...grid(0,'rink',7.3,[26,-16,87,7.5],7.6,null,{...bay,power:12.5,tint:0xf6faff}),
  ...grid(0,'courts12',8,[-48,-12.5,-15.5,13],6.3,{poly:S.courts12},{...bay,power:10.5}),
  ...grid(0,'courts34',7.9,[60,-62,94,-37],6.2,null,{...bay,power:10.5}),
  ...grid(0,'pool',7.48,[5.5,-64.5,29.5,-42],3.8,null,{...disc,w:.9,d:.9,power:9.5,tint:0xf6fdff}),
  ...grid(1,'second',LOW-.02,[-45,-66,11,-15.6],2.25,{poly:S.floor2,holes:[S.well3]},disc),
  ...grid(2,'third',UNDER-.02,[-45.6,-69.7,17.6,-13.7],2.7,{poly:S.ceiling3,holes:[S.well4]},{...disc,power:3.4}),
  {level:2,zone:'drum',y:3.66,u:cu,v:cv,w:6.4,d:6.4,kind:'disc',power:.55,bright:1.5},
  ...grid(3,'fourth',ATTIC-.5,[-54,-70.6,16,-7],4.3,{poly:S.roof4,holes:[S.core4,S.circle(cu,cv,cr+.8)]},{...disc,w:.5,d:.5,power:13,drop:.5}),
  {level:3,zone:'drum',y:2.86,u:cu,v:cv,w:12.4,d:12.4,kind:'disc',power:.35,bright:1.5},
  ...grid(3,'courts58',ATTIC-.75,[23,-61.5,93,-37.5],6,null,{...bay,power:11}),
  ...strip(3,'courts58',ATTIC-.06,[24,-64.6],[91,-64.6],{w:1.2,d:.3,power:2}),...strip(3,'courts58',ATTIC-.06,[24,-34.9],[91,-34.9],{w:1.2,d:.3,power:2})
];

// What stops a visitor but is drawn in bakke-fixtures.js.
export const posts=[-4.56,-3.49,-2.42,-1.35,-.28,.79],desks=[[-8.4,-20.75,6.4,.9,0],[2.35,-20.6,1,3,0],[3.6,-16.5,2.6,.8,35],[11.7,-26.9,.9,4.2,0],[16,-4.55,5.4,.7,0]];
const counter={u:-10.95,v:-15.6,w:10,d:.9,turn:-78,h:1.1};
const solids=[...posts.map(u=>({u,v:-19.7,w:.14,d:1.3,h:1.1})),...desks.map(([u,v,w,d,turn])=>({u,v,w,d,turn,h:1.05})),counter,
  {u:-50,v:-34.75,w:9.4,d:1.2,h:9,level:2},{u:-55.3,v:-32.2,w:1.2,d:5,h:4,level:2},{level:2,u:2.3,v:-41.3,w:2.6,d:.7,turn:-55,h:1.05},...equipment];
// The boards of the rink, open at the gate by the skate benches.
const gate=S.ice.findIndex(([u,v],i)=>u<26&&S.ice[i+1]?.[1]<-9),boards=[[25.57,-4.5],...S.ice.slice(0,gate+1).reverse(),...S.ice.slice(gate+1).reverse(),[25.57,-6.1]];
walls.push({level:0,zone:'rink',path:boards,h:1.07,t:.1,paint:0xf5f6f6,base:0xd8b53a,cap:0xb03038,bands:[{y0:.1,y1:.28,paint:0xe3c04a}]});
glass(0,'rink',boards,1.3,{y:1.09,mull:1.8,t:.06});

// University Bay from west to east, by bearing, as on the campus map: Picnic
// Point across the water, then the shore that bends away behind the woods.
const water=[{from:296,to:327,near:600,color:0x56734a},{from:309,to:358,near:100,water:true},{from:358,to:52,near:190,water:true},{from:52,to:68,near:300,water:true}];
export const plan={name:'Bakke Recreation & Wellbeing Center',origin,angle,floor,
  levels:Y.map((y,i)=>({y,h:(Y[i+1]??ROOF)-y})),
  spawn:{u:-.94,v:-8.6,yaw:0,pitch:3},exits:[{u:-.94,v:-2.2,yaw:0}],
  floors,ceilings,walls,rails,stairs,columns,lamps,solids,elevators:[{u:5.9,v:-37.9,yaw:90}],
  whole:['track','battens','wood','tile'],mirror:{lobby:['second'],courts58:['courts58 gear'],rink:['rink gear'],pool:['pool gear']},light:{lamp:.84,day:1.25},
  outlook:{ground:0x6f8b4d,woods:true,areas:[{from:0,to:360,near:8,far:16,color:0x6b6c6e},...water,{from:90,to:270,near:45,far:70,color:0x9d9b93}],
    trees:Array.from({length:76},(_,i)=>{
      // Woods between the building and the lake, a few trees by the street.
      const north=i<56,k=(i*.618)%1,u=north?-95+k*190:-70+k*190;
      return [u,north?-84-(i*13%34)-Math.max(0,-u-20)*-.35:34+(i*17%26),9+(i*7)%7]
    }),
    lamps:[[-40,30],[-12,31],[16,31],[44,30],[72,30]],
    skyline:[{from:95,to:255,near:120,low:8,high:26},{from:70,to:150,near:330,low:20,high:70,color:0xa9a7a2},{from:20,to:95,near:150,low:8,high:20,color:0xb7a58d}]}};
