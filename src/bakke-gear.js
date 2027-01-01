// Equipment and furniture of the Bakke as rows for venue-gear.js, see there for
// the types. u and v in meters on the plan, yaw is where the user looks or
// where a front faces. Places follow the architects' plans of 2021, kinds the
// photos. What stands where today may differ, see docs/bakke.md.
const DARK=0x3c4047,STEEL=0x8d9299,PINK={paint:0xa8486c,soft:0xb9587d},TEAL={paint:0x46707a,soft:0x557f89},PALE={w:2.4,paint:0xe6e6e2},GOLD=0xd8b13a;
const row=(level,zone)=>(type,items,more)=>({type,level,zone,items,...more});
const one=(level,zone)=>(type,u,v,yaw,more)=>({type,level,zone,u,v,yaw,...more});
const busy=(fraction,seed,more)=>({act:{fraction,seed,...more}});
// Several in one direction: u, v, u, v.
const at=(yaw,...n)=>n.flatMap((u,i)=>i%2?[]:[[u,n[i+1],yaw]]);

// --- Floor 1
const lobby=one(0,'lobby'),iron=row(0,'strength'),hall=one(0,'hall'),pool=one(0,'pool'),ice=one(0,'rink');
const entrance=[
  {...row(0,'lobby')('locker',[[6.1,-21.86,351],[7,-22,351],[7.86,-22.24,333],[8.68,-22.66,333],[9.42,-23.14,321]]),w:.86,tiers:3,cols:3},
  lobby('cafe',-13.3,-24.6,0,{chairs:2,paint:DARK}),lobby('cafe',7,-25.6,20,{chairs:4,paint:DARK}),lobby('cafe',-7.2,-23.6,45,{chairs:2,paint:DARK}),
  lobby('sofa',8.9,-16.95,180,{w:2.2,paint:0x59616c}),lobby('plant',11.9,-18.2,0,{look:'tall'}),lobby('plant',-11.5,-7.3,0,{look:'tall'}),lobby('plant',11.6,-7.3,0,{look:'tall'}),
  lobby('bin',5.2,-7.5,0),lobby('seat',-8.9,-7.35,0,{w:2.2}),lobby('fountain',8.6,-35.6,0),lobby('bin',10.4,-35.55,0)
];
// Cages stand with their backs to the glass and to the east wall, so the
// lifters face them from the open floor.
const strength=[
  iron('rack',at(245,-25.3,-47.95,-24.3,-45.99,-23.38,-43.86,-22.42,-41.8,-21.4,-39.83,-20.43,-37.78,-19.53,-35.7,-18.6,-33.65),busy(.5,4)),
  iron('rack',at(85,-.1,-47.75,.15,-45.4,.4,-43.05),busy(.34,2)),
  iron('rack',[...at(90,-.2,-61.6,-.2,-58.3,-.2,-55),...at(315,-4.75,-61.1,-7.5,-58.1)],busy(.6,7)),
  iron('cable',at(65,-20.4,-49,-19.35,-46.75,-17.5,-42.8,-16.4,-40.4),busy(.5,3)),
  iron('cable',at(270,-3.9,-46.75,-3.9,-44.6),busy(1,5)),iron('cable',[[-13.9,-32.4,245]],busy(1,2)),
  iron('leverage',[...at(245,-16.3,-51.6,-15.05,-49.5),...at(65,-13.9,-38.9,-12.95,-36.75,-12,-34.6)],{accent:STEEL}),
  iron('bench',at(245,-12.3,-50.6,-11.2,-48.3,-10.1,-46),busy(.67,5)),iron('fitbench',[...at(20,-10.1,-37.4,-9.2,-35.2,-9.3,-43.6,-9.9,-41),...at(47,-12.3,-53.1,-10.7,-51.6)]),
  iron('dumbbells',at(229,-11.85,-56.45,-10.35,-54.75,-8.85,-53.05),busy(.34,3)),
  iron('plates',[[-2.9,-58.2,0],[-3.1,-54.2,0],[-17.3,-36.4,65],[-8.2,-50.3,30]]),iron('platform',[[-3.1,-64.9,0]]),
  iron('fountain',[[.9,-52.3,270]]),iron('bin',[[-3.4,-34.1,20]]),iron('mirror',at(270,1.16,-65.6),{w:3,h:2})
];
const corridors=[
  ...[45,50,66,73].map(u=>hall('seat',u,-32.85,180,{w:2.4})),hall('seat',-30,-27.05,0,{w:2.4}),hall('locker',35.5,-32.85,180,{w:3.2,tiers:3}),
  hall('bin',41.9,-32.8,180),hall('bin',-34.5,-27.1,0),hall('fountain',26,-32.82,180),hall('fountain',-46.02,-35,90)
];
const swim=[
  pool('guard',12.2,-64.6,180),pool('guard',21.7,-64.35,180),pool('guard',16.5,-41.4,0),pool('lift',26.2,-41.75,0),
  pool('ladder',5.25,-61.4,90),pool('ladder',28.65,-61.4,270),pool('ladder',28.65,-45.4,270),
  pool('seat',30.95,-52,270,PALE),pool('seat',30.95,-48,270,PALE),pool('seat',2.75,-56,90,PALE),pool('seat',2.75,-52.5,90,PALE),
  pool('bin',31,-44.4,270),pool('ballrack',21.8,-40.8,0,{paint:0xe0b53a})
];
const rink=[
  ice('bleacher',56.5,11.7,0,{w:26,rows:5,d:3.3,h:2,aisles:3}),ice('goal',29,-5.35,90),ice('goal',83.1,-5.35,270),
  ...[-16.2,-12.9,-9.6,-.9,2.7].map(v=>ice('seat',22.15,v,90,{w:2.2,paint:DARK})),ice('bin',22.15,5.2,90),
  ice('seat',20.95,-8.6,270,{w:3.4,paint:DARK}),ice('seat',16.9,-7.6,0,{w:2.6,paint:DARK}),
  ice('scoreboard',88.82,-5.35,270,{y:5.4,w:4.2,h:1.9,score:['3','2'],time:'12:04',period:'2'})
];

// --- Courts on floors 1 and 3
// White frames hang from the roof, as in the photos.
const hoops=(level,zone,us,v,yaw,hold,act)=>({type:'hoop',level,zone,frame:0xdedfdc,items:us.map(u=>[u,v,yaw]),...hold,...act});
const low=[-41.28,-22.98],east=[66.87,86.52],high=[30.52,48.82,67.12,85.52],SOCCER={w:3.7,h:2,d:1,paint:0xe9e9e6};
const gym=one(0,'courts12'),field=one(0,'courts34'),top=one(2,'courts58'),pads=(make,us,v,yaw)=>us.map(u=>make('pads',u,v,yaw,{w:6,paint:DARK}));
const courts=[
  hoops(0,'courts12',low,-11.48,180,{top:8},busy(1,3)),hoops(0,'courts12',low,10.98,0,{top:8},busy(1,9)),
  hoops(0,'courts34',east,-60.92,180,{top:7.9},busy(1,8)),hoops(0,'courts34',east,-38.48,0,{top:7.9},busy(.5,4)),
  // Their braces end before the rail of the track.
  hoops(2,'courts58',high,-60.72,180,{top:9.4,reach:2},busy(.75,6)),hoops(2,'courts58',high,-38.28,0,{top:9.4,reach:1.8},busy(.75,2)),
  ...pads(gym,low,-15.9,180),...pads(gym,low,16.2,0),...pads(field,east,-65.2,180),...pads(field,east,-33.8,0),...pads(top,high,-66.1,180),...pads(top,high,-33.8,0),
  gym('seat',-32.1,-15.6,180,{w:3}),gym('seat',-32.1,15.9,0,{w:3}),gym('ballrack',-46.6,-15.6,180),gym('scoreboard',-52.06,.2,90,{y:5.2,w:3.4,h:1.6}),
  // Goals for indoor soccer stand against the end walls of Courts 3 and 4.
  field('goal',58.1,-49.5,90,SOCCER),field('goal',95.4,-49.5,270,SOCCER),field('ballrack',76.7,-64.9,180),field('seat',76.7,-34.2,0,{w:2.6}),
  field('scoreboard',76.7,-65.12,180,{y:5.6,w:3.4,h:1.6,score:['21','18'],time:'4:40',period:'1'}),
  ...[-53.8,-45.7].map(v=>top('bleacher',95.45,v,270,{w:7.2,rows:4,d:2.2,h:1.9,aisles:0})),...[39.65,76.3].map(u=>top('ballrack',u,-65.7,180)),
  ...[39.65,57.95,76.3].map(u=>top('seat',u,-34.2,0,{w:2.6})),top('scoreboard',57.95,-66.05,180,{y:4.1,w:2.6,h:1.05,score:['15','11'],time:'2:31',period:'3'}),
  top('bin',19.2,-38.4,90),top('fountain',18.85,-41,90)
];

// --- Floor 2: bikes along the lake
const calm=row(1,'second'),rest=one(1,'second');
const second=[
  calm('bike',[...at(344,-39.47,-39.47,-37.81,-39.93,-36.16,-40.4),...at(340,-34.42,-40.9,-32.8,-41.48,-31.18,-42.07),...at(336,-29.48,-42.68,-27.91,-43.37,-26.33,-44.07)],busy(.4,5)),
  calm('dumbbells',at(270,.72,-60,.72,-57.3),busy(.5,4)),calm('fitbench',at(90,-2,-60,-2,-57.4)),calm('ballrack',[[.8,-54.6,270]]),calm('mirror',at(270,1.16,-60,1.16,-57.1),{w:2.7,h:2}),
  calm('mat',at(45,-4.4,-57.9,-6.2,-56.2,-7.9,-54.6),busy(.34,2)),calm('cable',[[.35,-51.3,90]],busy(1,3)),
  rest('sofa',-14.5,-19.9,90,{w:2.2,...TEAL}),rest('sofa',-14.5,-22.2,90,{w:1.9,...TEAL}),rest('plant',-14.5,-17.6,90,{look:'tall'}),
  rest('lounge',-45.35,-33.9,75,TEAL),rest('lounge',-45.35,-32,105,TEAL),rest('plant',-45.3,-30.3,0,{look:'tall'}),rest('cafe',9.2,-34.95,45,{chairs:2,paint:DARK}),
  rest('fountain',5.6,-39.98,180),rest('kettlebells',-38.6,-36.5,164)
];

// --- Floor 3
const third=row(2,'third'),near=one(2,'third'),halo=one(2,'drum'),wall=one(2,'climb');
const fitness=[
  third('treadmill',[...at(344,-38.2,-41.7,-36.65,-42.15,-35.09,-42.6),...at(339,-33.4,-43.18,-31.89,-43.75,-30.37,-44.33),...at(333,-28.69,-45.03,-27.25,-45.75,-25.8,-46.48,-24.35,-47.2),
    ...at(329,-22.81,-48.09,-21.43,-48.92,-20.04,-49.76),...at(323,-18.51,-50.73,-17.2,-51.69,-15.9,-52.65,-14.6,-53.62),...at(317,-13.17,-54.79,-11.99,-55.9,-10.8,-57.01,-9.62,-58.12)],busy(.34,8)),
  third('elliptical',[...at(339,-32.09,-39.59,-30.45,-40.21,-28.81,-40.83),...at(333,-26.65,-41.77),...at(329,-21.57,-44.36,-20.07,-45.26,-17.07,-47.06),
    ...at(323,-13.76,-49.45,-12.36,-50.49),...at(317,-10.45,-52.04,-9.18,-53.24)],busy(.3,4)),
  third('stepper',at(344,-37.4,-37.9,-35.9,-38.35),busy(.5,2)),
  // The rowers look down on the roof garden and the front court.
  third('rower',[...at(169,4.82,-33.84,3.05,-33.49,1.33,-33.14),...at(156,-.59,-32.46,-2.19,-31.75),...at(143,-4.02,-30.82,-6.8,-28.69),...at(134,-8.17,-27.29,-9.38,-26.03)],busy(.34,6)),
  near('sofa',-13,-21.3,290,{w:2,...PINK}),near('sofa',-13.7,-23.5,290,{w:1.6,...PINK}),
  third('cable',at(90,.55,-54.7,.55,-52.4),busy(.5,7)),third('machine',at(90,.45,-50,.45,-48)),
  near('fountain',13.2,-33.2,0),near('bin',10.9,-33.25,0),near('seat',8.4,-35.55,180,{w:1.8}),
  third('mat',at(90,-37.6,-33.5,-37.6,-31.2,-37.6,-28.9),busy(.67,3)),near('cage',-39.6,-24.6,90),near('kettlebells',-40.4,-22.1,90),near('ballrack',-41,-20,90),
  // Halo
  halo('dumbbells',-32.6,-19.2,55,{w:1.9}),halo('dumbbells',-33.9,-23.2,92,{w:1.9,...busy(1,3)}),halo('dumbbells',-20.5,-23.8,262,{w:1.9,...busy(1,6)}),
  {...halo('rower',-27.2,-25.1,180,busy(.67,5)),n:3,pitch:1.7},{...halo('fitbench',-27.2,-20.5,0),n:2,pitch:4}
];
// Green turf with sleds, benches and frames by the tall windows.
const turf=[
  near('sled',-35,-10.6,90),near('sled',-29.4,-7.2,270,{accent:GOLD}),third('rack',at(180,-24.6,-6.25,-22.3,-6.25),{platform:false,...busy(.5,3)}),
  third('fitbench',at(180,-36.9,-6.9,-34.6,-6.9)),near('kettlebells',-27.2,-5.75,0,busy(1,2)),near('ballrack',-31.8,-5.75,0),near('ballrack',-40.5,-13.6,90),
  near('mat',-33.3,-11.4,90,busy(1,7)),near('seat',-40.45,-8,90,{w:2}),wall('seat',-44.1,-39.4,255,{w:2.2}),wall('locker',-43.1,-34.78,0,{w:3.2,h:1.3,tiers:4,cols:8,paint:0x8c9299})
];

// --- Floor 4: treadmills before the lake, weights in Orbit
const deck=row(3,'fourth'),lake=one(3,'fourth'),orbit=row(3,'drum');
const fourth=[
  deck('treadmill',[...at(348,-41.05,-38.5,-39.47,-38.84,-37.89,-39.18,-36.31,-39.53),...at(340,-34.54,-40,-33.02,-40.57,-31.5,-41.13,-29.98,-41.69),...at(336,-28.36,-42.34,-26.89,-43.01,-25.42,-43.68,-22.47,-45.03),
    ...at(328,-20.86,-45.89,-19.49,-46.75,-18.11,-47.6,-16.8,-48.4,-15.36,-49.31),...at(322,-13.93,-50.38,-12.65,-51.37)],busy(.42,3)),
  deck('treadmill',at(0,11.5,-70.6,13.2,-70.6,14.8,-70.6,16.4,-70.6),busy(.5,5)),deck('bike',at(0,10.4,-67.9,12,-67.9,13.8,-67.9,15.5,-67.9),busy(.5,6)),
  ...[-55.5,-51.8,-48.2].map(v=>lake('cafe',4.15,v,45,{chairs:4,paint:DARK})),lake('fountain',-45.15,-26.6,90),lake('seat',-45.1,-29.3,90,{w:2}),lake('bin',-45.15,-24.5,90),
  orbit('cable',[...at(180,-29.9,-26.4,-27.2,-27.3,-24.5,-26.4),[-32.2,-21.6,90]],busy(.5,2)),orbit('dumbbells',[[-27.15,-17.2,0]],busy(1,4)),
  orbit('fitbench',at(180,-29.1,-21.8,-26.4,-21.8)),orbit('machine',[[-22.6,-21.4,270]]),orbit('kettlebells',[[-22.9,-18.4,315]])
];

// What stands upstairs, by the ice and by the pool is a zone of its own: the
// lobby sees those rooms, not their furniture, which is not drawn from there.
export const gear=[...entrance,...strength,...corridors,...swim,...rink,...courts,...second,...fitness,...turf,...fourth]
  .map(r=>['third','fourth','courts58','rink','pool'].includes(r.zone)?{...r,zone:r.zone+' gear'}:r);
