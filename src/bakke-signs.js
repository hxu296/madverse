// Names on doors, signs over ways and the directory by the elevator. Names of
// rooms are those of the Rec Well floor maps of 2024.
const RAD=Math.PI/180,DARK='#2b2e34',BLACK='#1d1f23',WINE='#8f2f3a';
// Beside the elevator, from the top floor down.
const FLOORS=[['4','Track · Orbit','Lake view · Skybox Suites'],['3','Fitness · Halo · Turf','Mt. Mendota · Courts 5–8'],
  ['2','Gallery · Wellbeing','Esports · Willow Room'],['1','Strength · Cove Pool · Ice','Courts 1–4 · Shake Smart']];
const directory=here=>(c,W,H)=>{
  c.textBaseline='middle';c.textAlign='left';
  c.fillStyle='#ffffff';c.font=`700 ${.075*H}px "DM Sans Variable",sans-serif`;c.fillText('The Bakke',.08*W,.08*H,.84*W);
  FLOORS.forEach(([n,a,d],i)=>{
    const y=(.16+.205*i)*H,own=+n===here+1;
    if(own){c.fillStyle='#a81d2a';c.fillRect(.04*W,y,.92*W,.19*H)}
    c.fillStyle='#ffffff';c.font=`700 ${.11*H}px "DM Sans Variable",sans-serif`;c.fillText(n,.08*W,y+.1*H);
    c.font=`600 ${.048*H}px "DM Sans Variable",sans-serif`;c.fillText(a,.22*W,y+.065*H,.7*W);
    c.fillStyle=own?'#ffffff':'#c9ccd2';c.font=`500 ${.044*H}px "DM Sans Variable",sans-serif`;c.fillText(d,.22*W,y+.13*H,.7*W)
  })
};
// Over closed doors: [level, zone, u, v, yaw, name].
const doors=[[0,'hall',-38.8,-26.8,0,'Classroom 1'],[0,'lobby',-21.4,-23.1,90,'Classroom 2'],[0,'hall',-45,-40.6,180,'Adapted Fitness'],[0,'hall',-46.3,-37.2,90,'Athletic Training'],
  [0,'hall',69,-30.35,0,'Team rooms'],[0,'lobby',12.4,-15,270,'Wolf Teaching Kitchen'],[0,'pool',31.4,-60.2,270,'Locker rooms'],
  [0,'courts12',-18.8,-16,180,'Exit only'],[0,'hall',-50.7,-28,90,'Exit'],[0,'hall',82.5,-31.8,270,'Exit'],
  [1,'second',-20.5,-25.2,90,'Wellbeing suite'],[1,'second',-12.3,-14.9,0,'Esports'],[1,'second',12.3,-34.8,270,'Rec Well offices'],[1,'second',-46,-36.2,90,'Willow Room'],
  [2,'third',-41.1,-27.57,107,'Cadence Studio'],[2,'third',-40.9,-10.5,90,'Reach Studio'],[2,'third',1.43,-62.3,270,'Locker rooms'],
  [3,'fourth',-53.2,-18.2,0,'Tempo Studio'],[3,'fourth',-43,-18.2,0,'Tempo Studio'],[3,'fourth',-50,-22.9,180,'Restrooms'],[3,'fourth',5.45,-46,270,'Skybox Suites']];
// Anywhere else: [level, zone, u, y, v, width, height, yaw, options].
const more=[
  [0,'lobby',14.73,3.95,-31.75,2.5,.52,270,{text:'Cove Pool',sub:'Courts 3 and 4',bg:'#1d4f74'}],[0,'lobby',-21.33,3.95,-27,2.5,.5,90,{text:'West hall',sub:'Classrooms, Athletic Training',bg:DARK}],
  [0,'lobby',-1.9,2.98,-7.34,2.2,.26,0,{text:'Exit to Observatory Drive',bg:DARK}],[0,'hall',30.15,2.78,-38.52,1.8,.3,180,{text:'Cove Pool',bg:'#1d4f74'}],
  [0,'hall',60.2,2.78,-33.23,2,.3,180,{text:'Courts 3 and 4',bg:WINE}],[0,'hall',80.3,2.78,-33.23,2,.3,180,{text:'Courts 3 and 4',bg:WINE}],
  [0,'hall',48.1,2.5,-33.05,3,.34,180,{text:'Honoring the history of recreation',bg:BLACK}],
  [0,'rink',16,3.05,-3.06,2.6,.42,0,{text:'Skate rental',bg:'#262b45'}],[0,'rink',21.26,2.78,-5,1.8,.28,270,{text:'To the ice',bg:'#262b45'}],
  [0,'pool',2.66,1.85,-46.42,1.5,.55,81.7,{text:'No diving',sub:'3.5 to 4.5 ft deep',bg:'#b3202c'}],[0,'pool',2.13,1.95,-59,1.4,.5,90,{text:'Please walk',bg:'#1d4f74'}],
  [0,'courts34',76.7,3.2,-65.17,3.4,.5,180,{text:'Courts 3 and 4',bg:WINE}],[0,'courts12',-32.1,3.3,-15.92,3.4,.5,180,{text:'Courts 1 and 2',bg:WINE}],
  [1,'second',-22.64,2.35,-33.59,3.6,.62,61.6,{text:'Mind   Body   Soul',bg:'#ece6da',fg:'#9c4a22'}],
  ...[30.52,48.82,67.12,85.52].map((u,i)=>[2,'courts58',u,2.55,-33.79,1.7,.42,0,{text:'Court '+(i+5),bg:WINE}]),[2,'third',18.18,2.78,-34.5,1.8,.28,270,{text:'Courts 5 to 8',bg:WINE}],
  [2,'third',2.72,2.5,-41.18,1.7,.3,237,{text:'Gym services',bg:DARK}],[2,'climb',-43.1,1.95,-34.58,3.2,.42,0,{text:'Climbing shoes and harnesses',bg:DARK}],
  [2,'third',-40.62,3.2,-31.7,4.6,.8,90,{text:'Mt. Mendota',bg:DARK}]
];
export function signs(b){
  // Tall pictures first: signs of one height fill the rows of the sheet well.
  for(let level=0;level<4;level++)b.in(['lobby','second','third','fourth'][level],level).sign(level===3?6.99:7.05,1.62,-39.35,.9,1.2,270,{draw:directory(level),bg:DARK,px:260});
  // What Shake Smart sells, on its three screens.
  for(const [v,text,sub] of [[-13.2,'Shakes','Peanut butter, berry, cold brew'],[-15.6,'Bowls','Açaí, oats, fruit'],[-18,'Toasts','And hot sandwiches']])
    b.in('lobby').sign(-12.9+(v+10.5)*.188+.16,2.55,v,1.6,.85,79.4,{text,sub,bg:'#274a1c',px:180});
  for(const [level,zone,u,y,v,w,h,yaw,o] of [...more].sort((a,b)=>b[6]-a[6]))b.in(zone,level).sign(u,y,v,w,h,yaw,{px:Math.min(190,420/w),...o});
  for(const [level,zone,u,v,yaw,text] of doors){
    const r=yaw*RAD,w=Math.max(.9,.3+text.length*.105);
    b.in(zone,level).sign(u+Math.sin(r)*.06,2.5,v-Math.cos(r)*.06,w,.27,yaw,{text,bg:text.startsWith('Exit')?'#a81d2a':DARK,px:170})
  }
}
