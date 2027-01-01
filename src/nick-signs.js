// Desks, doors, lanterns, graphics and names on the walls of the Nick. Room
// names are those of the official floor maps. No logos and no donor walls.
import {COAL,DARK,RED,WHITE} from './nick-plan.js';

const INK='#1d1d20',BRAND='#a81d2a',STEEL=0xc9ccd0,GOLD=0xb48a3c;
const floors=[['4','Track · Racquetball · Elevation'],['3','Courts 3–8 · Turf · Spark · Balance'],['2','Cardio · Flex Deck · Momentum'],['1','Lobby · Fitness · Courts 1–2'],['LL','Pool · Power House · Revolution']];
// The list of floors beside each elevator. Its own floor stands out.
const list=mark=>(c,w,h)=>{
  c.fillStyle='#24262b';c.fillRect(0,0,w,h);c.textBaseline='middle';
  floors.forEach(([m,t],i)=>{
    const y=h*(i+.5)/5;
    if(m===mark){c.fillStyle=BRAND;c.fillRect(0,h*i/5,w,h/5)}
    c.fillStyle='#fff';c.textAlign='center';c.font=`800 ${h*.1}px "DM Sans Variable",sans-serif`;c.fillText(m,w*.12,y);
    c.textAlign='left';c.font=`600 ${h*.05}px "DM Sans Variable",sans-serif`;c.fillText(t,w*.25,y,w*.72)
  })
};
const plate=(b,u,y,v,w,h,yaw,text,more)=>b.sign(u,y,v,w,h,yaw,{text,bg:BRAND,px:180,...more});
// A closed door, u and v on the face of the wall.
function door(b,u,v,yaw,text,wide=1){
  const a=yaw*Math.PI/180,at=(x,z)=>[u+x*Math.cos(a)+z*Math.sin(a),v+x*Math.sin(a)-z*Math.cos(a)],put=(paint,x,y,z,w,h,d,sides='news+')=>{const [p,q]=at(x,z);b.box(paint,p,y,q,w,h,d,{turn:yaw,sides})};
  put(0x6b6f76,0,1.1,.012,wide+.16,2.2,.024);put(0xb07a4c,0,1.06,.026,wide,2.08,.02);
  put(STEEL,wide/2-.12,1.02,.06,.03,.3,.03);put(0x2a2d32,-wide*.18,1.55,.04,.16,.6,.012);
  const [p,q]=at(wide/2+.4,.016);b.sign(p,1.55,q,.5,.2,yaw,{text,bg:INK,px:320})
}
// Slanted stripes over a wall. dir is 1 along u or v, the wall lies at c.
function stripes(b,axis,c,face,from,list,h,y=.35){
  let s=from;
  for(const [w,paint,gap=.16] of list){
    const d=face>0===(axis==='u')?1:-1,p=axis==='u'?[d>0?s:s+w,y,c]:[c,y,d>0?s:s+w],a=axis==='u'?[d,0,0]:[0,0,d],l=Math.hypot(h,h*.45);
    const up=axis==='u'?[h*.45/l,h/l,0]:[0,h/l,h*.45/l];
    const n=Math.max(1,Math.round(l/1.2));
    b.face(null,paint,p,a,up,[0,w],Array.from({length:n+1},(_,i)=>l*i/n));s+=w+gap
  }
}
function globe(b,u,y,v,r,top){
  const n=6,at=i=>-r*.94+1.88*r*i/n,size=i=>Math.max(.12*r,Math.sqrt(Math.max(0,r*r-at(i)**2)));
  b.glow=1.35;
  for(let i=0;i<n;i++)b.rod(i%2?0xfff3df:0xf3e2c4,[u,y+at(i),v],[u,y+at(i+1),v],size(i),{n:11,r2:size(i+1),caps:!i});
  b.glow=0;b.rod(0x3a3d42,[u,y+r*.94,v],[u,top,v],.01,{n:3})
}
export function dress(b){
  for(const [zone,level,mark] of [['lower',0,'LL'],['hall',1,'1'],['cardio',2,'2'],['strength',3,'3'],['track',4,'4']]){
    b.in(zone,level);b.sign(31.21,1.84,15.53,.72,.94,0,{draw:list(mark),px:300})
  }
  // --- Level 1
  b.in('lobby',1);
  // Oak slats, a white top that steps down toward the doors, and two screens.
  for(const [u,w,y,h] of [[13,3.2,-.5,1.0],[16.5,3.6,-.3,1.06]]){
    b.box(null,u,y+h/2,13.55,w,h,.06,{mat:'slats',sides:'n'});b.box(0xb98a54,u,y+h/2-.1,14.05,w,h+.2,.96,{sides:'ews'});
    b.box(WHITE,u,y+h+.03,14.03,w+.1,.06,1.1);b.box(0x2a2c31,u,y-.02,13.5,w,.2,.03,{sides:'n'});
    for(const x of [-.75,.75]){b.box(INK2,u+x,y+h+.26,13.95,.52,.32,.03);b.box(INK2,u+x,y+h+.1,13.95,.05,.12,.05)}
  }
  b.box(0x1e2024,14.8,1.9,15.5,6.6,2.5,.06,{sides:'news+-'});
  // The same list, large, across from the sofas.
  b.sign(1.33,1.05,16.6,2.9,1.9,90,{draw:list('1'),px:180});
  b.sign(14.8,2.35,15.46,5.4,.62,0,{text:'Nicholas Recreation Center',bg:'#1e2024'});b.sign(14.8,1.72,15.46,2.4,.34,0,{text:'Welcome',bg:'#1e2024',fg:'#e6b0b4'});
  b.rail([[13.87,-.33,7.15],[13.87,-.33,7.8]],{paint:STEEL,top:STEEL});
  for(const [u,v,r,y] of [[12,9.9,.42,4.1],[13.4,11.6,.55,4.9],[15.2,10,.35,4.5],[16.2,11.9,.45,3.95],[17.6,10.4,.52,4.8]])globe(b,u,y,v,r,9.3);
  b.in('hall',1);
  plate(b,24.2,2.75,14.63,3.1,.42,0,'Member Services',{bg:'#24262b'});
  plate(b,20.7,3.1,24.78,2,.4,0,'Courts 1 and 2');
  stripes(b,'v',37.24,-1,19.9,[[.5,RED],[.25,DARK],[.5,RED]],3,.3);
  b.in('fitness',1);
  for(const [u,v,r,y] of [[46,11.6,.5,6.3],[51,10.2,.36,7.2],[55.4,12.2,.56,6.6],[60,10.4,.42,6.1],[64,12,.5,7],[68.4,10.6,.38,6.4],[71,12.4,.46,6.9]])globe(b,u,y,v,r,9.3);
  plate(b,44.7,1.55,15.26,1.7,.42,0,'Pool stands',{bg:'#24262b'});
  plate(b,40.8,2.6,4.92,2.4,.4,180,'Wellbeing');door(b,38.55,4.91,180,'Massage');door(b,43,4.91,180,'Consultation');
  for(const u of [76.2,79.2])door(b,u,10.24,0,u<78?'Restroom':'Office');
  // Mirrors on the red wall, and two screens.
  for(let i=0;i<6;i++)b.box([0xb4bfc3,0xc0cacd][i%2],47.7+i*2.02+.5,1.25,15.27,1.98,1.5,.03,{sides:'news+'});
  stripes(b,'u',10.24,-1,86.4,[[.9,RED],[.35,0x8f9196],[.9,DARK],[.35,0x8f9196],[.9,RED]],3,.4);
  stripes(b,'u',9.39,-1,99.4,[[.8,DARK],[.3,RED],[.8,0x8f9196],[.3,RED],[.8,DARK],[.3,RED],[.8,0x8f9196]],2.9,.5);
  b.in('courts1',1);
  for(const [u,n] of [[10.27,'1–2'],[27.92,'1–2']])plate(b,u,1.5,57.86,1.7,.46,0,'Courts '+n,{bg:BRAND});
  // --- Lower Level
  b.in('lower',0);
  plate(b,25.87,3.15,19.13,2.6,.36,0,'Power House');
  plate(b,37.23,2.75,19.4,1.9,.34,270,'Pool');
  door(b,37.24,16.6,270,'Locker room');door(b,37.24,9.2,270,'Locker room');
  door(b,20,9.64,0,'Changing');door(b,31.4,7.06,180,'Classroom');
  stripes(b,'v',24.32,1,12.6,[[.5,RED],[.25,DARK],[.5,0x8f9196],[.25,DARK],[.5,RED]],2.6,.45);
  stripes(b,'u',7.07,1,21,[[.7,RED],[.3,DARK],[.7,0x8f9196],[.3,DARK],[.7,RED]],2.4,.45);
  b.in('power',0);
  plate(b,27.28,3.3,38.84,3.3,.44,270,'Revolution Studio');
  plate(b,29.3,2.62,36.72,1.9,.32,180,'Revolution');
  const glass=i=>[0xb4bfc3,0xc0cacd][i%2];
  for(let i=0;i<8;i++)b.box(glass(i),.42,1.5,27.2+i*2.02,.03,2.1,1.98,{sides:'ewns+'});
  for(let i=0;i<11;i++)b.box(glass(i),2.6+i*2.3,1.5,45.93,2.26,2.1,.03,{sides:'news+'});
  b.sign(8.5,2.6,19.37,6.4,.95,180,{text:'Power House',bg:BRAND,font:800,px:130});
  b.box(DARK,13.8,3.15,45.92,26,.5,.04,{sides:'n',cell:3});b.box(RED,13.8,2.83,45.91,26,.1,.05,{sides:'n+',cell:3});
  b.box(DARK,.43,3.15,35,.04,.5,21.5,{sides:'e',cell:3});b.box(RED,.44,2.83,35,.05,.1,21.5,{sides:'e+',cell:3});
  // Lines of light in the dark studio, red and blue like its bikes at night.
  b.in('ride',0);b.glow=2.2;
  for(const [y,paint] of [[2.95,0xff3b46],[.5,0x4a6cff]]){b.box(paint,28.13,y,30.4,.03,.05,11.6,{sides:'e',cell:3});b.box(paint,32.7,y,24.33,8.6,.05,.03,{sides:'s',cell:3})}
  for(const u of [30.4,35.2])b.box(0xff3b46,u,3.57,30.3,.07,.03,10.4,{sides:'-',cell:3});
  b.glow=0;b.box(0x23252a,33.1,.11,25.5,2.6,.22,1.9);
  b.glow=1;b.sign(33.1,2.1,24.33,2.6,.6,180,{text:'Ride',bg:'#17181b',fg:'#ff6b73',font:800,px:130});b.glow=0;
  // --- Level 2
  b.in('cardio',2);
  plate(b,99.78,2.68,6.5,1.7,.34,270,'Momentum');plate(b,3.4,3.1,12.93,2.6,.46,0,'Flex Deck');
  door(b,80.4,10.09,0,'Restroom');door(b,90.9,10.09,0,'Restroom');
  for(let i=0;i<3;i++)b.box(glass(i),1.2+i*2.02+.2,1.45,12.93,1.98,1.5,.03,{sides:'news+'});
  stripes(b,'u',12.94,-1,20.2,[[.8,RED],[.3,DARK],[.8,0x8f9196],[.3,DARK],[.8,RED]],2.9,.5);
  b.in('momentum',2);
  // A plain red square with two bars on the walnut. Made up.
  b.box(0xe9e5da,103.25,6.4,11.5,.06,2.6,2.6,{sides:'news+-'});b.box(RED,103.29,6.4,11.5,.06,2.3,2.3,{sides:'news+-'});for(const y of [6.1,6.7])b.box(0xe9e5da,103.33,y,11.5,.05,.22,2.3,{sides:'news+-'});
  // --- Level 3
  b.in('strength',3);
  plate(b,43.14,2.68,24.58,3.4,.5,0,'Courts 3–8');plate(b,86.21,2.68,24.58,1.9,.4,0,'Courts 3–6');
  plate(b,91.58,3.1,17.45,2.1,.42,270,'Spark');plate(b,80.78,2.66,4.6,1.5,.34,270,'Balance');
  b.sign(14.5,2.75,11.08,3.2,.8,0,{text:'Turf',bg:BRAND,font:800,px:130});
  door(b,67.6,10.29,0,'Restroom');door(b,77.1,10.29,0,'Restroom');
  for(let i=0;i<5;i++)b.box(glass(i),47.9+i*2.02,1.55,24.58,1.98,1.6,.03,{sides:'news+'});
  stripes(b,'u',16.02,1,81,[[.8,RED],[.3,DARK],[.8,0x8f9196],[.3,DARK],[.8,RED]],3,.5);
  // A curved red band hangs under the ceiling above the racks.
  for(let i=0;i<16;i++){const u=41+i*1.5,z=8.2+1.1*Math.sin(i*.42),q=8.2+1.1*Math.sin((i+1)*.42),l=Math.hypot(1.5,q-z);b.box(RED,u+.75,3.82,(z+q)/2,l+.03,.5,.09,{turn:Math.atan2(q-z,1.5)*180/Math.PI,sides:'ns-'})}
  b.in('courts3',3);
  plate(b,10.2,1.5,57.86,1.5,.46,0,'Court 8');plate(b,27.88,1.5,57.86,1.5,.46,0,'Court 7');
  plate(b,42.45,2.95,28.98,3.4,.5,0,'Gym Services');
  b.box(0x8d9298,42.45,1.65,28.97,4.4,1.4,.04,{sides:'news+-'});for(let i=0;i<7;i++)b.box(0xa3a8ae,42.45,1.08+i*.19,28.945,4.3,.13,.02,{sides:'n+-'});b.box(WHITE,42.45,.92,28.9,4.6,.06,.3);
  door(b,48.02,33,90,'Restroom');door(b,48.02,36.5,90,'Restroom');door(b,36.88,38,270,'Storage');
  b.sign(48.03,2.5,45,7,1.1,90,{text:'Courts 3–6',bg:BRAND,font:800,px:130});
  b.sign(36.87,2.5,46,6,1,270,{text:'Courts 7–8',bg:BRAND,font:800,px:130});
  b.in('spark',3);
  // A rail of steel carries the bags.
  b.box(0x3a3d42,107.5,3.9,21.6,14,.12,.12,{sides:'ns-',cell:3});
  b.sign(117.27,2.5,20.5,3.4,.8,270,{text:'Spark',bg:BRAND,font:800,px:130});
  stripes(b,'u',24.59,-1,111.2,[[.5,RED],[.25,DARK],[.5,0x8f9196],[.25,DARK],[.5,RED]],3,.4);
  b.in('balance',3);b.sign(102.38,2.5,9.3,2.4,.65,270,{text:'Balance',bg:'#3d6f86',font:800,px:130});
  // --- Level 4
  // Red lines of the racquetball courts: short line, service line, boxes.
  b.in('racket',4);
  for(const [front,k] of [[47.6,1],[74.9,-1]]){
    for(const d of [4.57,6.1])b.line(0xc8202f,[[front+k*d,9.2],[front+k*d,15.1]],.05,.004);
    for(const v of [9.66,14.64])b.line(0xc8202f,[[front+k*4.57,v],[front+k*6.1,v]],.05,.005)
  }
  b.in('track',4);
  plate(b,61.3,3.1,8.87,2.4,.44,0,'Racquetball');plate(b,28.32,2.68,10.3,1.7,.36,90,'Elevation');
  stripes(b,'v',28.31,1,12.2,[[.5,RED],[.25,DARK],[.5,0x8f9196],[.25,DARK],[.5,RED]],2.9,.5);
  // Gold slats run along the dark inner wall, as they do above the stair.
  for(const [u0,v0,u1,v1,n] of [[75.4,10.18,97.8,11.07,26],[98.6,11.1,114,11.28,18]]){
    const l=u1-u0,a=(v1-v0)/l,turn=Math.atan(a)*180/Math.PI;
    for(let i=0;i<n;i++){const w=3+(i*2.3)%3.4,u=Math.min(u1-w/2,u0+w/2+(i*4.7)%(l-3)),y=.8+(i*7%n)*2.9/n;b.box(i%6===4?RED:GOLD,u,y,v0+a*(u-u0)-.03,w,.07,.05,{turn,sides:'ns+-',cell:3})}
  }
  for(const [u0,u1,v0,v1] of [[47.9,59.5,8.88,8.88]])for(let i=0;i<9;i++){const w=3.2+(i*2.3)%4;b.box(GOLD,u0+.5+(i*3.1)%5+w/2,.7+i*.26,v0,w,.07,.05,{sides:'ns+-',cell:3})}
  b.in('elevation',4);b.sign(12,2.9,20.58,5.2,.95,0,{text:'Elevation',bg:BRAND,font:800,px:130});
  stripes(b,'u',20.59,-1,19.4,[[.6,RED],[.25,COAL],[.6,0x8f9196],[.25,COAL],[.6,RED]],3,.4)
}
const INK2=0x1d1e22;
