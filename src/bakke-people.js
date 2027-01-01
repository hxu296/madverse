// Who is at the Bakke: people on the machines, on the ice, the track, in the
// water, on the stairs and at the desks, and every place to sit. All made up.
import * as S from './bakke-shape.js';
import {gear} from './bakke-gear.js';
import {LEVELS as Y} from './bakke-place.js';
import {gearMovers,gearSeats,gearSolids} from './venue-gear.js';

// Groups who stay where they are: [level, u, v, how many, yaw].
const groups=[
  [0,-9.9,-12.3,2,20],[0,8.3,-9.4,3,60],[0,-3.4,-25.6,2,90],[0,12.9,-31.9,2,0],[0,-8.2,-42.6,2,50],[0,22.5,-30.85,2,0],[0,64,-30.85,2,0],
  [0,23.6,-4.2,2,20],[0,18.9,-9.6,2,120],[0,29.9,-58,2,0],[0,-32.1,-1.2,3,10],[0,77,-46.5,3,40],
  [1,-11.9,-26.9,2,55],[1,-25,-41.3,2,70],[1,-11.5,-17.6,1,80],[2,-15.9,-43.9,2,20],[2,-16.1,-24.5,2,80],[2,58,-50.5,3,70],[2,-47.2,-38.9,2,200],[2,-44.2,-37.2,1,200],
  [3,3.1,-61.6,2,120],[3,-20.8,-20.6,2,30]
];
const talk=groups.map(([level,u,v,count,yaw],i)=>({act:'talk',at:[u,v],yaw,count,level,seed:i*3+2}));
// Two on the auto belay, see the ropes in bakke-fixtures.js.
export const belays=[-52.05,-48.35],FACE=-35.3;
const climbers=belays.map((u,i)=>({act:'climb',at:[u,FACE-.55],yaw:180,level:2,y:undefined,high:[6.4,5.2][i],seed:i*5+1}));
const guard={act:'sit',at:[12.2,-64.63],yaw:180,level:0,h:1.58,drop:-.72,wear:['m09',undefined,{pants:[.24,.05,.07],hem:.56,calf:[.5,.34,.25]}],seed:4};

// Ways with a height climb the stairs.
const up=(...n)=>n.flatMap((u,i)=>i%3?[]:[[u,n[i+1],n[i+2]]]);
const y1=3.539,y2=7.61,y3=14.334;
const stairs=[
  // From the front door through a gate and up to the gallery.
  {act:'walk',path:up(-1.885,-12,0,-1.885,-26,0,-2.2,-30.6,0,-6,-33.3,0,-6,-34.71,0,-6,-40.04,y1,-5.9,-41.5,y1,-4.77,-41.65,y1,-1.97,-41.65,Y[1],-.7,-41.4,Y[1],.9,-37.5,Y[1],1,-35.6,Y[1]),width:.24,count:1,seed:12},
  {act:'walk',path:up(1,-38.45,Y[1],-1.7,-38.45,Y[1],-4.77,-38.45,y2,-6,-38.7,y2,-6,-41.4,y2,-4.77,-41.65,y2,.3,-41.65,Y[2],1.1,-41.3,Y[2]),count:2,width:.84,seed:5},
  {act:'walk',path:up(1.1,-38.45,Y[2],.3,-38.45,Y[2],-4.77,-38.45,y3,-6,-38.7,y3,-6,-41.4,y3,-4.77,-41.65,y3,-1.7,-41.65,Y[3],1.6,-41.4,Y[3],2.6,-44,Y[3]),count:2,width:.84,seed:9}
];
const loop=(u0,v0,u1,v1,r)=>[[u0+r,v0],[u1-r,v0],[u1,v0+r],[u1,v1-r],[u1-r,v1],[u0+r,v1],[u0,v1-r],[u0,v0+r]];
const moving=[
  {act:'walk',path:[[-6.5,-25.5],[2.6,-26.8],[3.2,-31.2],[13,-31.6]],count:2,level:0,seed:3},{act:'walk',path:[[17,-31.9],[79,-31.7]],count:5,level:0,seed:8},{act:'walk',path:[[-46,-28],[-23.5,-28.2]],count:2,level:0,seed:6},
  {act:'walk',path:[[-12.4,-47],[-13.6,-44.7],[-13.8,-43],[-13.4,-41.8],[-12.2,-38.4]],count:1,width:.2,level:0,seed:4},
  // Seven go round the ice, two of them closer to the middle.
  {act:'skate',path:loop(31.6,-15.6,80.5,4.9,7),loop:true,count:6,lanes:2,width:1.7,level:0,seed:2},{act:'skate',path:loop(40,-10.5,72,-.2,4.5),loop:true,count:2,level:0,seed:7},
  ...[1,3,4,6].map((lane,i)=>({act:'swim',path:[[6.4,-63.79+2.285*lane],[27.5,-63.79+2.285*lane]],y:-.1,count:i%2?1:2,width:.8,seed:20+i})),
  {act:'walk',path:[[-37.5,-38.1],[-29.5,-40.9],[-25,-43.2],[-22,-46.1],[-17.6,-48.2],[-16,-48.9],[-13,-51.9]],count:3,width:.5,level:1,seed:5},
  {act:'walk',path:[[-36,-40.2],[-32,-41.6],[-28.5,-43],[-25.3,-43.9],[-23.6,-45],[-21.8,-46.3],[-20,-47.3],[-17.2,-48.5],[-15.8,-49],[-15,-50.8],[-11.5,-54]],count:2,width:.3,level:2,seed:10},{act:'walk',path:[[-17.6,-19.5],[-16.3,-24.5],[-13.4,-28.6]],count:1,level:2,seed:1},
  {act:'jog',path:S.longLoop,loop:true,count:7,lanes:2,width:.84,level:3,seed:3},{act:'jog',path:S.shortLoop,loop:true,count:4,level:3,speed:3.1,seed:6}
];
const campus=({y,...o},walk)=>({...o,...y!==undefined&&{y:walk.floor+y}});
export const people=[...gearMovers(gear),...talk,...climbers,guard,...stairs,...moving];
export const movers=walk=>people.map(o=>campus(o,walk));

// Staff in dark red polos: [level, u, v, yaw, height of the counter, face].
const shirt=(r,g,b)=>[r,g,b].flatMap(c=>[.9*c,1.65*c,.45*c]),crew=shirt(.42,.07,.09),green=shirt(.16,.34,.12);
export const counters=[[0,3.32,-20.5,270,1.06,'f14',crew],[0,-7.1,-21.66,180,1.06,'m20',crew],[0,12.62,-26.4,270,1.06,'f09',crew],
  [0,-11.58,-17.1,102,1.1,'f07',green],[0,-12.17,-14.3,102,1.1,'m07',green],[0,15.4,-3.66,0,1.06,'m06',crew]];
export const staff=walk=>counters.map(([level,u,v,yaw,top,character,dye])=>({look:{character,dye},...walk.pose(u,v,yaw,0,level),tableY:walk.levels[level].y+top,reach:.42}));

// --- Places to sit
const places=gearSeats(gear);
// Pairs at the tables: both chairs face each other. Two looks of guests.
const pairs=[['lobby',-13.3,-24.6,7,13],['lobby',7,-25.6,3,10],['fourth',4.15,-51.8,12,6]].map(([,u,v,a,b])=>{
  const own=places.flatMap((p,i)=>p.type==='cafe'&&Math.hypot(p.u-u,p.v-v)<1?[i]:[]);return [own[0],own[own.length/2],a,b]
});
export const tables=pairs;
export const seats=walk=>places.map(({u,v,y,foot,yaw,level,type})=>{
  const p=walk.pose(u,v,yaw,0,level,y),table=type==='cafe';
  return {...p,foot:walk.levels[level].y+foot,tableY:table?walk.levels[level].y+.75:p.y+.27,back:!['seat','cafe','bleacher'].includes(type)}
});

// Nobody walks through those who stand around or work behind a counter.
const around=(count,i,yaw)=>{const a=yaw*Math.PI/180+2*Math.PI*i/count,r=count<2?0:.43+.06*count;return [r*Math.cos(a),r*Math.sin(a)]};
export const solids=[...gearSolids(gear),
  ...groups.flatMap(([level,u,v,count,yaw])=>Array.from({length:count},(_,i)=>{const [a,b]=around(count,i,yaw);return {level,u:u+a,v:v+b,r:.24,h:1.75}})),
  ...belays.map(u=>({level:2,u,v:FACE-.5,r:.3,h:1.8})),...counters.map(([level,u,v])=>({level,u,v,r:.26,h:1.8}))];
