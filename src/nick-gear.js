// Machines, furniture, signs and people of the Nicholas Recreation Center, as
// plain rows for src/venue-gear.js. Kinds and places follow the floor maps and
// photos, and these counts are published (https://recwell.wisc.edu/accessibility/):
// 12 racks and 6 cable machines in the Power House, 9 racks and 4 cable machines
// on Level 3, 4 benches, 2 cranks and a stretching cage on Level 2. The other
// counts, and where each machine stands, are estimates.
import {gearMovers,gearSeats,gearSolids} from './venue-gear.js';
import {standing} from './venue-people.js';
import {courts,lane} from './nick-plan.js';
import {floor,heights,street} from './nick-site.js';

const [LL]=heights,DEG=180/Math.PI,BLACK=0x25272c,STEEL=0x8d9299;
const shirt=(r,g,b)=>[r,g,b].flatMap(c=>[.9*c,1.65*c,.45*c]),crew=shirt(.5,.07,.09);
export const staffWear=who=>[who,crew];
// Rows along the street stand as the glass does.
const level1=u=>[1.13+(u-43.9)*.0704,4.03],above=u=>u<47.62?[5.38-(u+4.04)*.0995,-5.68]:[.24+(u-47.62)*.0676,3.87];
const along=(glass,level,zone,type,u,off,n,pitch,more)=>{const [v,yaw]=glass(u);return {type,level,zone,u,v:v+off,yaw,n,pitch,...more}};
const at=(level,zone,type,u,v,yaw,n=1,pitch,more)=>({level,zone,type,u,v,yaw,n,...pitch&&{pitch},...more});
const busy=(fraction,seed)=>({act:{fraction,seed}});

// --- Lower Level
const power=(...a)=>at(0,'power',...a),ride=(...a)=>at(0,'ride',...a),lower=(...a)=>at(0,'lower',...a),pool=(...a)=>at(0,'pool',...a);
const lowerGear=[
  power('rack',13.85,44.45,180,12,2.15,busy(.42,4)),
  power('dumbbells',.78,35.2,90,6,2.4,busy(.34,7)),
  power('fitbench',3.5,35.2,270,6,2.4),
  power('bench',7.2,35.2,270,5,2.6,busy(.5,3)),
  power('leverage',13.1,33,270,5,2.25),power('leverage',15.9,33,90,5,2.25,{accent:0xd8b13a}),
  power('machine',21.6,31,90,6,2),
  power('cable',26.5,30.4,90,6,2.05,busy(.34,5)),
  power('kettlebells',12,19.75,180,2,1.9,busy(.5,2)),power('ballrack',16,19.72,180),power('plates',20.3,40.9,0,1),power('plates',8.6,41.3,0,1),
  power('bin',23.4,19.72,180),
  ...[[22.5,23.6],[22.5,25.6]].map(([u,v],i)=>power('mat',u,v,90,1,0,i?{}:busy(1,6))),
  // Bikes in the dark face their teacher.
  ...[27.9,29.7,31.5,33.3].map((v,i)=>ride('spin-bike',33.1,v,0,6,1.25,busy([.67,.5,.5,.34][i],11+i))),
  ride('spin-bike',33.1,25.55,180,1,0,busy(1,8)),
  lower('locker',26.3,12.24,180,2,1.72,{w:1.68,tiers:3}),lower('seat',21.4,9.2,0,2,2.2,{w:1.8}),lower('fountain',36.95,13,270),
  lower('sofa',33.6,7.6,180,1,0,{w:2.6}),lower('plant',36.7,7.6,0,1,0,{look:'tall'}),lower('bin',36.9,10.7,270)
];
// The pool, with its tower over the deep water.
const poolGear=[
  pool('tower',116.5,41.13,270,1,0,{w:7.4,d:8.6}),
  pool('springboard',115.2,49.6,270,2,2.2),pool('springboard',115.2,33.3,270,2,2.9,{h:3}),
  pool('block',93.5,41.13,270,8,2.86),pool('block',54.6,53.1,0,5,5),pool('block',81.4,53.1,0,4,5),
  pool('guard',67,54.2,0),pool('guard',96.7,46.5,90),pool('guard',60,27.9,180),
  pool('lift',102.4,28.7,180),pool('lift',86.4,53.6,0),pool('lift',45.2,28.7,180),
  pool('ladder',41.02,33,270),pool('ladder',41.02,49,270),pool('ladder',98.45,33,270),pool('ladder',108,52.58,180),
  pool('seat',78,26.1,180,5,7,{w:2.4,paint:0xe6e6e2}),pool('seat',119.6,55.4,270,1,0,{w:2.4,paint:0xe6e6e2}),
  pool('scoreboard',37.62,41.13,90,1,0,{y:9.3,w:8,h:2.9,text:'The Nick',sub:'50 m pool · Diving well',bg:'#131417'})
];

// --- Level 1
const lobby=(...a)=>({...at(1,'lobby',...a),y:street}),hall=(...a)=>at(1,'hall',...a),fit1=(...a)=>at(1,'fitness',...a),gym1=(...a)=>at(1,'courts1',...a);
// A hoop hangs at each end of every court.
const hoops=(make,{v,at:us},top,uses,reach)=>us.flatMap((u,i)=>[-1,1].map((s,j)=>make('hoop',u,v+s*11.2,s>0?0:180,1,0,{top,frame:0x8f949b,reach:s>0?1.3:reach,...uses.includes(2*i+j)&&busy(1,31+i*5+j*3)})));
const upperHall=[
  {...lobby('gate',13.87,10.395,90,6,1.05),y:-.33},
  lobby('sofa',3.9,16.6,270,2,2.5,{w:2.3}),lobby('sofa',5.05,16.6,90,2,2.5,{w:2.3}),
  lobby('sofa',-1.6,11.9,0,1,0,{w:2.3}),lobby('lounge',-2.2,8.3,90,2,1.3),lobby('plant',-2.5,10.3,90,1,0,{look:'tall'}),lobby('plant',6.7,13.9,0,1,0,{look:'tall'}),
  lobby('plant',1.85,13.9,0,1,0,{look:'tall'}),lobby('bin',6.6,8.35,180),
  hall('desk',24.2,13.2,0,1,0,{w:3.6,look:'white',screens:2}),hall('fountain',27.3,15.25,0),hall('plant',26.75,14.1,0,1,0,{look:'tall'}),
  hall('sofa',34.2,13.6,0,1,0,{w:2.4}),hall('plant',20.1,7.75,0,1,0,{w:1.8,d:.5,h:.55}),hall('bin',37.1,10.2,270)
];
const fitness1=[
  along(level1,1,'fitness','treadmill',52.6,2.55,6,1.3,busy(.67,3)),
  along(level1,1,'fitness','elliptical',61.45,2.55,6,1.25,busy(.5,5)),
  along(level1,1,'fitness','bike',70.3,2.45,6,1.15,busy(.5,9)),
  along(level1,1,'fitness','rower',79.2,2.35,5,1.35,busy(.6,4)),
  along(level1,1,'fitness','treadmill',88,2.3,5,1.35,busy(.4,8)),
  fit1('machine',57.6,9.15,0,8,1.75),fit1('machine',57.6,10.95,180,8,1.75,{accent:STEEL}),
  fit1('fitbench',53.2,13,180,5,2.5),fit1('dumbbells',53.2,14.97,0,5,2.5,busy(.4,6)),
  fit1('smith',63.4,13.9,180,2,2.6,busy(.5,3)),fit1('cable',69.6,14.55,180,2,2.3,busy(.5,2)),fit1('cable',73.3,9.1,90,1,0,busy(1,4)),
  fit1('lounge',39.2,5.45,180,2,1.1),fit1('lounge',42.4,7.3,270,2,1.1),fit1('plant',43.3,5.6,0,1,0,{look:'tall'}),
  fit1('mat',104.8,7.95,0,6,1.5,busy(.5,7)),fit1('ballrack',96.9,9.96,0),fit1('cage',112.6,8.2,0),fit1('bin',95.2,9.95,0),fit1('fountain',92.5,9.97,0),
  fit1('locker',82.9,9.99,0,2,1.95,{tiers:3}),fit1('seat',86.2,9.95,0,1,0,{w:1.9}),fit1('mat',115.2,7.9,0,2,1.4),
  // Seats behind the five rows of the pool.
  at(1,'pool','bleacher',56.5,17.5,180,1,0,{w:20,rows:3,d:2.1,h:1.1,aisles:2,rail:false}),at(1,'pool','bleacher',84.5,17.9,180,1,0,{w:20,rows:3,d:2.1,h:1.1,aisles:2,rail:false}),
  ...hoops(gym1,courts[0],8.6,[0,3],3),gym1('curtain',19.1,40.96,90,1,0,{w:25,h:8.55}),
  gym1('ballrack',1,30,90,2,2.2),gym1('bleacher',1.05,46,90,1,0,{w:9,rows:2,d:1.3,h:.75,aisles:0,rail:false}),gym1('scoreboard',.5,40.96,90,1,0,{y:5.6,w:3.2,h:1.5,score:['42','38']}),
  gym1('seat',34.5,25.4,180,2,2.4,{w:2})
];

// --- Level 2
const cardio=(...a)=>at(2,'cardio',...a),studio=(...a)=>at(2,'momentum',...a);
const level2=[
  along(above,2,'cardio','treadmill',14.6,1.75,6,1.3,busy(.5,3)),along(above,2,'cardio','treadmill',23.5,1.75,6,1.3,busy(.5,13)),
  along(above,2,'cardio','stepper',32.7,1.75,6,1.25,busy(.5,5)),
  along(above,2,'cardio','elliptical',43,2.2,6,1.25,busy(.5,6)),along(above,2,'cardio','treadmill',52.6,2.45,5,1.35,busy(.6,2)),
  along(above,2,'cardio','bike',61.4,2.4,6,1.2,busy(.5,7)),along(above,2,'cardio','elliptical',70.3,2.4,5,1.3,busy(.4,8)),
  along(above,2,'cardio','treadmill',79.1,2.45,5,1.35,busy(.4,9)),along(above,2,'cardio','bike',87.9,2.4,5,1.25,busy(.4,4)),
  cardio('bike',57,5.75,0,6,1.7,busy(.34,12)),
  // The Flex Deck.
  along(above,2,'cardio','curved-treadmill',4.4,1.85,3,1.35,busy(.34,4)),
  cardio('fitbench',-1.5,11.2,180,1),cardio('fitbench',3.4,11.1,180,3,1.9),cardio('dumbbells',3.4,12.58,0,2,2.4,busy(.5,2)),cardio('kettlebells',-.6,12.65,0),
  cardio('crank',8.7,10.6,90,2,1.5),cardio('cage',-2.5,8.8,0),...[[1.2,8],[3.1,8]].map(([u,v],i)=>cardio('mat',u,v,0,1,0,i?busy(1,3):{})),cardio('ballrack',7,12.7,0),
  cardio('seat',23,12.6,0,2,2.6,{w:2.2}),cardio('bin',27.3,12.68,0),
  cardio('locker',83.6,9.84,0,2,1.95,{tiers:3}),cardio('seat',87,9.84,0,1,0,{w:2}),cardio('fountain',89.3,9.83,0),cardio('mat',78,8.7,90,2,2,busy(.5,5)),
  cardio('rower',95.2,8.6,0,3,1.5,busy(.6,3)),cardio('plant',99.2,11,0,1,0,{look:'tall'}),
  cardio('plant',36.6,14.3,90,1,0,{w:1.9,d:.5,h:.55}),
  studio('mirror',110.8,15.26,0,1,0,{w:14,h:2.6}),studio('ballrack',103.6,12.2,90),studio('seat',118,12.4,270,1,0,{w:2.2}),...[[107,10.4],[109.4,10.4],[111.8,10.4],[108.2,12.4],[110.6,12.4]].map(([u,v],i)=>studio('mat',u,v,270,1,0,i%2?{}:busy(1,20+i))),studio('plant',117.6,14.6,0,1,0,{look:'tall'})
];

// --- Level 3
const iron=(...a)=>at(3,'strength',...a),gym3=(...a)=>at(3,'courts3',...a),spark=(...a)=>at(3,'spark',...a),balance=(...a)=>at(3,'balance',...a);
const level3=[
  along(above,3,'strength','treadmill',43.2,2.2,5,1.35,busy(.6,4)),along(above,3,'strength','elliptical',52.6,2.45,5,1.3,busy(.4,3)),
  along(above,3,'strength','rower',61.4,2.7,5,1.35,busy(.6,5)),along(above,3,'strength','bike',70.3,2.4,6,1.2,busy(.34,6)),
  iron('rack',51.6,10.4,0,9,2.4,busy(.45,6)),
  iron('leverage',49.6,14.6,180,6,2.3,{accent:0xd8b13a}),
  iron('machine',49.2,18,0,7,1.95),iron('machine',49.2,19.8,180,7,1.95,{accent:0xd8b13a}),
  iron('bench',51.9,22,180,4,2.5,busy(.5,5)),iron('dumbbells',51.9,24.22,0,4,2.5,busy(.5,8)),
  iron('cable',60.3,17.6,270,4,2.3,busy(.5,7)),iron('plates',57.2,14.6,0,1),iron('plates',42.1,14.6,0,1),
  iron('mat',73.5,19.5,90,4,1.7,{...busy(.5,9),along:false}),iron('mat',77.5,19.5,90,4,1.7,busy(.25,4)),iron('ballrack',70.4,16.5,180),iron('kettlebells',73.4,16.45,180,1,0,busy(1,3)),
  iron('cage',86.5,22.2,0),iron('machine',82.2,19,270,3,2),iron('seat',82.4,24.1,0,1,0,{w:2.4}),iron('bin',89.9,16.5,180),iron('fountain',88,16.3,180),
  iron('locker',72.3,10.06,0,4,2.1,{tiers:3}),iron('seat',72.3,8.6,0,3,2.6,{w:2}),
  iron('lounge',38.5,8.2,90,2,1.2),iron('plant',38.3,10.1,90,1,0,{look:'tall'}),
  // Turf
  iron('sled',22.8,10.2,270),iron('sled',20.2,10.2,270,1,0,{accent:0xd8b13a}),iron('ballrack',16.6,10.75,0,2,1.8),iron('kettlebells',13,10.78,0,1,0,busy(1,5)),
  iron('fitbench',4.2,10.1,90,4,1.9,{along:true}),iron('locker',25.6,10.82,0,2,1.85,{tiers:3}),iron('cage',-2.5,11.7,0),
  // Courts
  ...hoops(gym3,courts[1],9.1,[1],1.4),...hoops(gym3,courts[2],9.1,[0,1,3,4,6,7],3),
  gym3('curtain',19.04,41.03,90,1,0,{w:24,h:9.05}),gym3('curtain',83.49,40,90,1,0,{w:24,h:9.05}),
  gym3('scoreboard',.5,41.03,90,1,0,{y:3.35,w:3,h:1.3,score:['21','17'],time:'4:50',period:'1'}),
  gym3('ballrack',34.5,25.15,180,1),gym3('ballrack',53.5,25.15,180,2,2),gym3('bleacher',1.05,50.5,90,1,0,{w:8,rows:2,d:1.3,h:.75,aisles:0,rail:false}),
  gym3('seat',95.5,25.3,180,4,2.6,{w:2.2}),gym3('seat',119.9,41,270,3,5,{w:2.6}),gym3('bleacher',74.6,57.1,0,1,0,{w:12,rows:2,d:1.3,h:.75,aisles:0,rail:false}),gym3('bleacher',101,57.1,0,1,0,{w:12,rows:2,d:1.3,h:.75,aisles:0,rail:false}),
  ...[[101.5,21.6],[104.5,21.6],[107.5,21.6],[110.5,21.6],[113.5,21.6]].map(([u,v])=>spark('bag',u,v,0,1,0,{top:3.92})),
  spark('mirror',108,16.44,180,1,0,{w:12,h:2.3}),spark('ballrack',115.9,23.9,0),spark('kettlebells',103,24.25,0),spark('seat',107.5,24.3,0,2,2.6,{w:2.2}),spark('mat',95.6,17.6,90,1,0),
  balance('mirror',90.5,10.66,0,1,0,{w:11,h:2.3}),...[[86.3,6],[88.6,6.1],[90.9,6.3],[93.2,6.4],[95.5,6.5],[87.4,8.3],[89.7,8.4],[92,8.5],[94.3,8.6]].map(([u,v],i)=>balance('mat',u,v,180,1,0,{paint:[0x6b4f86,0x3d6f86,0x86503d][i%3],...i%4!==3&&busy(1,40+i)})),
  balance('ballrack',101.9,9.2,270,1,0,{paint:0x7fa6b8}),balance('seat',99,10.3,0,1,0,{w:2.4})
];

// --- Level 4
const top=(...a)=>at(4,'track',...a),big=(...a)=>at(4,'elevation',...a);
const level4=[
  top('mat',33,9.6,0,3,1.6,busy(.67,4)),top('ballrack',29.3,8.2,90),top('cage',36.2,13.2,0),top('seat',34.5,6.1,0,2,2.5,{w:2.2}),
  ...[[63.4,2.6],[79,3.62],[96,4.73]].map(([u,v])=>top('seat',u,v,3.7,1,0,{w:2.6})),
  top('cage',116,19.6,0),top('ballrack',115.1,14.6,90,2,1.9),top('mat',116.2,23,0,1,0,busy(1,5)),
  top('seat',70.2,57.45,0,1,0,{w:2.6}),top('seat',105.5,57.45,0,1,0,{w:2.6}),
  at(4,'racket','seat',60.45,9.95,90,1,0,{w:1.2}),at(4,'racket','seat',62.15,9.95,270,1,0,{w:1.2}),
  big('mirror',24.74,16.4,270,1,0,{w:7.4,h:2.3}),big('ballrack',.9,19.75,90),big('seat',9,20.3,0,3,2.8,{w:2.2}),big('plant',24.1,20,0,1,0,{look:'tall'}),
  ...[0,1,2].flatMap(j=>[0,1,2,3].map(i=>big('mat',8+i*2.9+(j%2),11.3+j*2.6,90,1,0,{paint:j%2?BLACK:0x8b2b36,...(i+j)%2===0&&busy(1,60+i*3+j)})))
];
export const gear=[...lowerGear,...poolGear,...upperHall,...fitness1,...level2,...level3,...level4];

// --- People who are not at a machine. Heights are those of the campus where
// a floor is not that of its level.
const water=floor+LL-.1,swim=(a,b,v,count,seed)=>({act:'swim',path:[[a,v],[b,v]],y:water,count,seed});
const places=gearSeats(gear);
// Sits on the n-th seat of a piece near u, v.
function rest(u,v,level,seed){
  const p=places.filter(s=>s.level===level&&!s.used).sort((a,b)=>Math.hypot(a.u-u,a.v-v)-Math.hypot(b.u-u,b.v-v))[0];
  p.used=true;return {act:'sit',at:[p.u,p.v],yaw:p.yaw,y:floor+heights[level]+p.foot,h:p.y-p.foot,seed}
}
const others=[
  ...[0,1,2,3,4,5,6,7].filter(i=>i!==3).map(i=>swim(43.2,64,31.1+i*2.86,1+(i%3===0),3+i*2)),...[1,2,4,6].map(i=>swim(70,90.5,31.1+i*2.86,1+(i===4),23+i*3)),
  {act:'sit',at:[67,54.25],yaw:0,y:floor+LL,h:1.58,drop:-1.11,seed:5,wear:staffWear('m09')},{act:'sit',at:[96.65,46.5],yaw:90,y:floor+LL,h:1.58,drop:-1.11,seed:8,wear:staffWear('f04')},
  {act:'talk',at:[104,26.5],level:0,count:2,yaw:30,seed:4},
  {act:'talk',at:[9.6,13.7],y:floor-.58,count:2,yaw:10,seed:6},{act:'talk',at:[32.3,12.7],level:1,count:3,yaw:50,seed:9},{act:'talk',at:[41.6,13],level:1,count:2,yaw:80,seed:12},
  {act:'walk',path:[[21,11],[37.6,11.4],[44.8,7.84],[66,7.8],[70,7.35],[75.8,7.55],[93,8.75]],level:1,count:3,seed:5,width:.5},
  {act:'talk',at:[31,45],level:1,count:3,yaw:20,seed:14},{act:'talk',at:[6.5,45.4],level:1,count:2,yaw:70,seed:15},
  {act:'walk',path:[[26.3,16.5],[26.1,20.9],[24.1,21.6],[18,22],[11.4,23.4]],level:0,count:2,seed:7},{act:'talk',at:[31,13],level:0,count:2,yaw:0,seed:22},
  {act:'walk',path:[[12,8.15],[29,8.15],[34.8,10.6],[35.2,13.2]],level:2,count:3,seed:8,width:.5},{act:'talk',at:[24,10.4],level:2,count:2,yaw:40,seed:17},
  {act:'walk',path:[[39.6,5.72],[64.6,5.72],[64.6,12.75],[39.6,12.75]],loop:true,level:3,count:3,seed:9},{act:'jog',path:[[-1.4,8.75],[25,8.75]],level:3,count:2,seed:3,width:.8},
  {act:'talk',at:[84,21.2],level:3,count:2,yaw:15,seed:19},{act:'talk',at:[74.4,43],level:3,count:3,yaw:5,seed:21},{act:'talk',at:[110,37],level:3,count:3,yaw:60,seed:24},{act:'talk',at:[9,37],level:3,count:2,yaw:100,seed:27},
  ...[101.5,107.5,110.5].map((u,i)=>({act:'punch',at:[u,22.35],yaw:0,level:3,seed:3+i*4})),
  {act:'jog',path:lane(1.6),loop:true,level:4,count:20,lanes:3,width:1.05,seed:2},
  {act:'rally',at:[54.6,10.8],yaw:270,level:4,front:7,other:[2.5,-.4],seed:2},{act:'rally',at:[55,13.3],yaw:270,level:4,front:7.4,other:[-2.5,.4],lead:.5,seed:2},
  {act:'talk',at:[36.3,9.3],level:4,count:2,yaw:30,seed:29},
  rest(3.9,15,1,3),rest(3.9,16.2,1,4),rest(-1.6,11.9,1,7),rest(34,13.6,1,6),rest(86.2,9.9,1,8),rest(1.05,44,1,5),rest(87,9.8,2,6),rest(72,8.6,3,9),rest(72.9,57,3,2),rest(74.2,57,3,11),rest(100,57,3,4),rest(1,51,3,6),rest(60.45,9.95,4,3),rest(50,17.5,1,9),rest(51,17.5,1,12),rest(88,17.9,1,10)
];
export const people=[...gearMovers(gear),...others];
export const seats=places.filter(s=>!s.used);
// Staff behind the three counters: u, v, yaw, height of their floor.
export const counters=[{u:12.9,v:14.72,yaw:0,y:-.55,top:1.16,wear:staffWear('m09')},{u:16.9,v:14.72,yaw:0,y:-.2,top:1.05,wear:staffWear('f04')},{u:24.2,v:13.92,yaw:0,y:0,top:1.09,wear:staffWear('m16')}];

// Stands for everyone on foot. Who sits is part of the furniture already.
const folk=standing({levels:heights.map(y=>({y:floor+y})),floor},others.filter(p=>p.at&&p.act!=='sit'));
const block=(u,v,w,d,h,y)=>({level:1,u,v,w,d,h,y});
export const solids=[...gearSolids(gear),...folk.map(([u,v,r,y])=>({level:1,u,v,r,h:1.75,y:y-floor})),
  // The long desk stands on the slope in two steps.
  block(13,14.03,3.3,1,1.3,-.6),block(16.5,14.03,3.7,1,1.3,-.4),block(13.87,7.45,.1,.7,1.1,-.4)];
