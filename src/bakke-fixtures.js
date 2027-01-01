// What the plan of the Bakke does not draw by itself: desks and gates, doors,
// courts, ice, pool, track, beams, balcony fronts and the ground outside.
import * as S from './bakke-shape.js';
import {TINT,desks,posts,ways} from './bakke-plan.js';
import {gear} from './bakke-gear.js';
import {drawGear} from './venue-gear.js';
import {climbing} from './bakke-climb.js';
import {signs} from './bakke-signs.js';
import {basketball,volleyball} from './venue-finish.js';
import {arc,covers,spans} from './venue-plan.js';

const RAD=Math.PI/180,RED=0xb3202c,NAVY=0x262b45,BLACK=0x1d1f23,{white,steel,oak,track,light}=TINT;
const ring=(u,v,r,n=32)=>arc(u,v,r,0,360,n).slice(0,-1);
// Something flat on a wall at [u, v], facing yaw: x to the side, y up, out of the wall.
function mount(b,[u,v,yaw],paint,x,y,w,h,d=.04,out=0){
  const r=yaw*RAD,f=[Math.sin(r),-Math.cos(r)],s=out+d/2;
  b.box(paint,u+f[0]*s-f[1]*x,y,v+f[1]*s+f[0]*x,w,h,d,{turn:yaw+180,sides:'sew+-'})
}
// A line beside another one, d to its right. Corners are mitered.
const beside=(path,d,closed)=>path.map((p,i)=>{
  const n=path.length,a=path[closed?(i+n-1)%n:Math.max(0,i-1)],c=path[closed?(i+1)%n:Math.min(n-1,i+1)];
  const unit=(q,r)=>{const l=Math.hypot(r[0]-q[0],r[1]-q[1])||1;return [(r[0]-q[0])/l,(r[1]-q[1])/l]};
  const e=a===p?unit(p,c):unit(a,p),f=c===p?e:unit(p,c),k=d/(1+e[0]*f[0]+e[1]*f[1]);
  return [p[0]-(e[1]+f[1])*k,p[1]+(e[0]+f[0])*k]
});
// Where the line u = c runs inside an outline.
const inside=(poly,c)=>{
  const at=poly.flatMap((p,i)=>{const q=poly[(i+1)%poly.length];return p[0]>c!==q[0]>c?[p[1]+(q[1]-p[1])*(c-p[0])/(q[0]-p[0])]:[]}).sort((a,z)=>a-z);
  return at.flatMap((a,i)=>i%2?[]:[[a,at[i+1]]])
};

function balconies(b){
  for(const {level,zone,path,band,deep} of b.plan.rails)if(band){
    b.in(zone,level);
    const on=b.plan.floors.filter(f=>f.level===level&&f.walk!==false);
    for(const {a,b:c,d,length} of spans({path})){
      // The band hangs on the side without a floor.
      const out=on.some(f=>covers(f,(a[0]+c[0])/2-d[1]*.2,(a[1]+c[1])/2+d[0]*.2))?-1:1,[p,q]=out>0?[a,c]:[c,a];
      const k=[(q[0]-p[0])/length,(q[1]-p[1])/length],n=[-k[1]*.03,k[0]*.03],steps=Math.max(1,Math.ceil(length));
      const us=Array.from({length:steps+1},(_,i)=>length*i/steps);
      b.face(band==='oak'?'battens':null,band==='oak'?null:band==='dark'?TINT.dark:white,[p[0]+n[0],-deep,p[1]+n[1]],[k[0],0,k[1]],[0,1,0],us,[0,deep/2,deep])
    }
  }
}
// A post where two panes of a glass wall meet at an angle.
function corners(b){
  for(const {level,zone,path,y=0,h,open} of b.plan.walls)if(path.length>2&&open?.length&&open.every(o=>!o.y0&&o.y1>=h-.01)){
    b.in(zone,level);
    for(const [u,v] of path.slice(1,-1))b.box(open[0].frame,u,y+h/2,v,.15,h,.15,{sides:'news',cell:2.8})
  }
}
// Closed rooms: [level, u, v, yaw, width, glass].
export const shut=[[0,-38.8,-26.8,0,1],[0,-21.4,-23.1,90,1.85],[0,-45,-40.6,180,1.85],[0,-46.3,-37.2,90,1.85],[0,-50.7,-28,90,1.85,1],[0,82.5,-31.8,270,1.85,1],
  [0,69,-30.35,0,1],[0,12.4,-15,270,1],[0,21.7,6.5,90,1],[0,31.4,-60.2,270,1.85],[0,-18.8,-16.5,0,2,1],[0,-18.8,-16,180,2,1],
  [1,-20.5,-25.2,90,1],[1,-12.3,-14.9,0,1],[1,12.3,-34.8,270,1.85],[1,-46,-36.2,90,1],[2,-41.1,-27.57,107,1],[2,-40.9,-10.5,90,1.85],[2,1.43,-62.3,270,1.8],
  ...[33.8,44.2,71.7,81.1].map(u=>[2,u,-66.2,180,1.85]),[3,-53.2,-18.2,0,1.85],[3,-43,-18.2,0,1.85],[3,-50,-22.9,180,1],[3,35.3,-66.2,180,1.85],[3,5.45,-46,270,1]];
function doors(b){
  for(const [level,u,v,yaw,w,glass] of shut){
    const at=[u,v,yaw],n=w>1.3?2:1,zone=b.walk.surface(u+Math.sin(yaw*RAD)*.5,v-Math.cos(yaw*RAD)*.5,b.plan.levels[level].y)?.zone;
    b.in(zone,level);
    mount(b,at,glass?0x3a3e45:0xd8d6d0,0,1.14,w+.14,2.28,.03);
    for(let i=0;i<n;i++){
      const x=(i-(n-1)/2)*w/n,l=w/n-.05;
      mount(b,at,glass?0x59656c:oak,x,1.09,l,2.14,.02,.03);
      if(!glass)mount(b,at,0x4d5a61,x+l*.3,1.45,.14,.8,.02,.05);
      mount(b,at,steel,x+(n>1?(i?-1:1)*(l/2-.1):-l/2+.1),1.02,glass?.04:.14,glass?.9:.03,.04,.05)
    }
  }
  for(let level=0;level<4;level++){
    const at=[level===3?7.03:7.1,-37.9,270];
    b.in(['lobby','second','third','fourth'][level],level);
    mount(b,at,0x8b9095,0,1.12,1.4,2.24,.03);
    for(const x of [-.28,.28])mount(b,at,steel,x,1.06,.54,2.1,.02,.03);
    mount(b,at,BLACK,1.05,1.15,.12,.3,.02);
    b.sign(at[0]-.02,2.55,at[1],.8,.3,270,{text:'Floor '+(level+1),bg:'#2b2e34'})
  }
  // Frames around the open ways, as deep as the walls between two rooms.
  for(const {level,zone,u,v,w,h,deep,turn} of ways){
    b.in(zone,level);
    const r=turn*RAD,c=Math.cos(r),s=Math.sin(r);
    for(const k of [-1,1])b.box(0x3a3e45,u+c*k*(w/2-.03),h/2,v+s*k*(w/2-.03),.06,h,deep+.03,{turn});
    b.box(0x3a3e45,u,h-.03,v,w,.06,deep+.03,{turn})
  }
}
function lobby(b){
  b.in('lobby');
  for(const u of posts){
    b.box(steel,u,.52,-19.7,.14,1.04,1.3);b.box(BLACK,u,1.05,-19.7,.15,.02,1.31);
    if(u<.7)for(const k of [.12,.95])b.box(0xbcd0d6,u+k,.72,-19.7,.1,.62,.03)
  }
  for(const [u,v,w,d,turn] of desks){
    b.in(v>-5?'rink':'lobby').box(0xf4f3ef,u,.5,v,w,1,d,{turn});b.box(0xd98a3a,u,1.03,v,w+.1,.06,d+.1,{turn})
  }
  // Shake Smart: a high counter in front of a wall of white tile.
  b.in('lobby').box(0xf4f3ef,-10.95,.52,-15.6,9.4,1.04,.9,{turn:-78});b.box(0x8fbf4d,-10.95,1.07,-15.6,9.5,.06,1,{turn:-78});
  for(const v of [-13.2,-15.6,-18]){
    const at=[-12.9+(v+10.5)*.188+.1,v,79.4];mount(b,at,BLACK,0,2.55,1.7,.95,.05)
  }
  // Screens face those who work here: [u, v, turn of the counter, height].
  for(const [u,v,yaw,y] of [[2.5,-21.2,270,1.06],[-8.4,-20.85,180,1.06],[-5.9,-20.85,180,1.06],[11.8,-27.6,270,1.06],[-10.95,-15.6,102,1.1],[-10.5,-17.6,102,1.1]]){
    const r=yaw*RAD;b.box(BLACK,u,y+.24,v,.5,.32,.03,{turn:yaw});b.box(BLACK,u,y+.05,v,.05,.1,.05,{turn:yaw});b.box(BLACK,u,y+.01,v,.22,.02,.16,{turn:yaw});
    b.glow=1.1;b.box(0x3f86a8,u+Math.sin(r)*-.018,y+.24,v+Math.cos(r)*.018,.46,.28,.004,{turn:yaw,sides:'s'});b.glow=0
  }
  b.sign(-10.55,3.35,-15.62,4.4,.7,101,{text:'Shake Smart',bg:'#4f7f2a',px:160});
  // Offices of floor 2 look down from the east.
  for(const [p,q] of [[[7.3,-13.6],[6.5,-17.3]],[[5.6,-22.2],[4.1,-32.4]]]){
    const l=Math.hypot(q[0]-p[0],q[1]-p[1]),yaw=Math.atan2(q[1]-p[1],q[0]-p[0])/RAD,at=[(p[0]+q[0])/2-.02,(p[1]+q[1])/2,yaw];
    mount(b,at,0x3a3e45,0,7.25,l,2.1,.03);
    for(let i=0,n=Math.round(l/1.5);i<n;i++)mount(b,at,0xa9bcc4,(i+.5-n/2)*l/n,7.25,l/n-.07,1.96,.01,.03)
  }
  mount(b,[8.7,-17.7,180],BLACK,0,2.1,4.2,4.1,.04);
  b.sign(8.7,2.75,-17.64,3.9,1.2,180,{text:'Bakke',sub:'Recreation & Wellbeing Center',bg:'#1d1f23',px:190});
  b.sign(12.37,3.05,-9,3.4,.5,270,{text:'Sub-Zero Ice Center',bg:'#262b45',px:180});
  b.sign(-12.325,3.05,-8.85,2.1,.38,98.5,{text:'Courts 1 and 2',bg:'#8f2f3a'})
}
// Framed pictures along the corridors, from the history of the place.
function frames(b){
  b.in('hall');
  const tones=[0xb9a27c,0x8f9aa3,0x9c4a3a,0x6f7f6a,0xc9b48c,0x56616d];
  const show=(u,v,yaw,w,h,i)=>{
    const at=[u,v,yaw];mount(b,at,0x24262b,0,1.62,w,h,.03,.004);mount(b,at,0xf1eee6,0,1.62,w-.08,h-.08,.004,.034);
    mount(b,at,tones[i%6],0,1.66,w-.3,h-.34,.004,.038);mount(b,at,tones[(i*3+1)%6],0,1.66-(h-.34)*.22,w-.3,(h-.34)*.5,.004,.042);mount(b,at,tones[(i+4)%6],(w-.3)*.18*(i%2?1:-1),1.66-.02,(w-.3)*.22,(h-.34)*.6,.004,.046)
  };
  for(let i=0;i<7;i++)show(43.6+i*1.5,-33.08,180,1.1,i%3?.8:1,i);
  for(let i=0;i<5;i++)show(27.5+i*1.8,-30.37,0,1.2,.84,i+2);
  for(let i=0;i<5;i++)show(-37.2+i*1.9,-29.18,180,1.2,.84,i+4);
  for(let i=0;i<4;i++){show(16.6+i*2,-33.08,180,1.3,.9,i+3);if(i)show(-23.2-i*1.9,-26.82,0,1.2,.84,i)}
  for(let i=0;i<4;i++)show(73+i*1.9,-30.37,0,1.2,.84,i+1);
  b.in('second',1);
  for(let i=0;i<3;i++)show(-14.97,-19.2-i*1.9,90,1.3,.9,i+2);
  for(let i=0;i<2;i++)show(-45.97,-33.6+i*1.9,90,1.3,.9,i+5)
}
// A loaded bar on the platform in the corner.
function barbell(b){
  b.in('strength').rod(steel,[-4.2,.25,-64.9],[-2,.25,-64.9],.014,{n:5,long:3});
  for(const k of [-1,1])for(const [x,r,w,paint] of [[.69,.225,.05,0x1b1c20],[.75,.225,.05,RED],[.8,.16,.04,0x5d626a]])b.rod(paint,[-3.1+k*x-w/2,.25,-64.9],[-3.1+k*x+w/2,.25,-64.9],r,{n:16,caps:true})
}
function courts(b){
  for(const [level,zone,cu,cv,all] of [[0,'courts12',-41.28,-.25],[0,'courts12',-22.98,-.25],[0,'courts34',66.87,-49.7],[0,'courts34',86.52,-49.7],
    ...[30.52,48.82,67.12,85.52].map(u=>[2,'courts58',u,-49.5])]){
    b.in(zone,level);
    const put=(paint,lines,y,turn)=>{for(const [p,w,closed] of lines)b.line(paint,p.map(([x,z])=>turn?[cu+z,cv+turn+x]:[cu+x,cv+z]),w,y,{closed})};
    put(0x2c2c31,basketball({length:25.6}),.004);
    for(const k of [-8.5,8.5])put(0x3c76b4,volleyball().map(([p,w,c])=>[p.map(([x,z])=>[x*.9,z*.8]),w,c]),.006,k);
    b.line(RED,ring(cu,cv,1.3,24),.5,.005,{closed:true})
  }
}
function rink(b){
  b.in('rink');
  const y=.006,cv=-5.35,width=u=>inside(S.ice,u)[0];
  const across=(paint,u,w)=>{const [p,q]=width(u);b.line(paint,[[u,p+.06],[u,q-.06]],w,y)};
  across(0xc8313c,56.05,.3);across(0x2f5fb3,48.45,.3);across(0x2f5fb3,63.65,.3);across(0xc8313c,29,.06);across(0xc8313c,83.1,.06);
  b.line(0x2f5fb3,ring(56.05,cv,4.5,36),.06,y,{closed:true});
  for(const u of [35.1,77])for(const v of [-12,1.35]){b.line(0xc8313c,ring(u,v,4.5,36),.06,y,{closed:true});b.line(0xc8313c,ring(u,v,.16,10),.3,y,{closed:true})}
  for(const [u,k] of [[29,1],[83.1,-1]])b.line(0x6fb1dd,arc(u,cv,1.5,-90,90,12).map(([p,q])=>[u+(p-u)*k,q]),.3,y);
  // Dark blue and red panels along the walls.
  for(let u=24;u<80;u+=3.7)mount(b,[u+1.8,-20.4,180],Math.round(u/3.7)%4===1?0x8b2323:NAVY,0,5.3,3.5,1.9,.05);
  for(let u=38;u<74;u+=3.7)mount(b,[u+1.1,13.7,0],Math.round(u/3.7)%4===1?0x8b2323:NAVY,0,3.9,3.5,1.7,.05);
  b.sign(56,5.35,-20.3,9,1.3,180,{text:'Sub-Zero Ice Center',bg:'#262b45',font:'800',px:90})
}
function pool(b){
  b.in('pool');
  const lanes=[-62.65,-60.36,-58.08,-55.79,-53.51,-51.22,-48.93,-46.65,-44.36];
  lanes.slice(1).forEach((v,i)=>{
    const m=(v+lanes[i])/2;
    b.line(0x1e3f78,[[7.4,m],[26.5,m]],.25,-.094);for(const u of [7.4,26.5])b.line(0x1e3f78,[[u,m-.5],[u,m+.5]],.25,-.094)
  });
  for(const v of lanes.slice(1,-1))for(let u=5.5;u<28.4;u+=1.04)b.rod(0x2f62c0,[u,-.07,v],[u+.96,-.07,v],.055,{n:5});
  // The ceiling hangs in long white waves.
  for(let u=3;u<31;u+=3.1)b.box(0xf7f9f8,u,7.2,u>17?-52:-54,1.5,.34,u>17?26.6:26.8,{sides:'ew-'});
  // Flags tell a backstroke swimmer that the wall is near.
  for(const u of [10,23.9]){
    for(const v of [-63.4,-41.7])b.rod(steel,[u,0,v],[u,2.35,v],.03,{n:6,long:3});
    b.rod(0xe8ecec,[u,2.3,-63.4],[u,2.3,-41.7],.008,{n:3,long:9});
    for(let v=-63,i=0;v<-42;v+=.42,i++)b.rod([0x2451a8,0xf4f6f6][i%2],[u,2.3,v],[u,2,v],.13,{n:4,r2:.006})
  }
  for(const v of [-60.4,-44.9]){mount(b,[2.1,v,90],0xf4f6f6,0,2.5,.7,.7,.06);mount(b,[2.1,v,90],RED,0,2.68,.03,.24,.01,.06);mount(b,[2.1,v,90],0x1d1f23,.1,2.5,.2,.03,.01,.06)}
  b.sign(20,4.6,-65.58,5,.8,180,{text:'Cove Pool',bg:'#1d4f74',px:140})
}
// Pairs of rental skates on shelves behind the counter.
function rental(b){
  b.in('rink');
  const at=[16,-2.9,0];mount(b,at,0x2b2e34,0,1.45,5.2,2.1,.03);
  for(let j=0;j<4;j++){
    mount(b,at,0xb98550,0,.62+j*.5,5.1,.04,.34);mount(b,at,steel,0,.65+j*.5,5,.02,.2);
    for(let i=0;i<20;i++)for(const k of [-.055,.055]){const x=-2.4+i*.253+k;mount(b,at,(i+j)%7===3?0xe9e6df:0x1f2024,x,.76+j*.5,.085,.2,.26)}
  }
}
// The long loop shares two lanes with the short one beside the courts.
function tracks(b){
  const n=S.longLoop.length,own=[...S.longLoop.slice(28),...S.longLoop.slice(0,20)];
  for(const [zone,path,w,lanes,closed] of [['courts58',S.shortLoop,2.55,[-1.25,-.42,.42,1.25],true],['fourth',own,1.75,[-.85,0,.85],false]]){
    b.in(zone,3).line(track,path,w,closed?.012:.009,{closed});
    for(const d of lanes)b.line(0xe9dcd6,beside(path,d,closed),.05,closed?.02:.017,{closed})
  }
  return n
}
function beams(b){
  // White steel under the roofs, one line every few meters.
  const truss=(u,[p,q],y,deep)=>{
    const l=q-p;b.box(light,u,y,(p+q)/2,.22,.16,l,{sides:'ew-'});b.box(light,u,y-deep,(p+q)/2,.18,.14,l,{sides:'ew+-'});
    for(let v=p,i=0;v<q-.8;v+=1.7,i++)b.rod(light,[u,y-(i%2)*deep,v],[u,y-(i%2?0:deep),Math.min(q,v+1.7)],.04,{n:3,long:9})
  };
  for(const [level,zone,poly,y,from,step,deep] of [[0,'rink',S.rink,7.9,26,7.6,.8],[0,'courts12',S.courts12,8.7,-49,6.3,.7],[0,'courts34',S.courts34,8.6,57.5,6.2,.7],[3,'courts58',S.trackDeck,3.84,20,6,1]]){
    b.in(zone,level);
    const end=Math.max(...poly.map(p=>p[0]));
    for(let u=from;u<end-.3;u+=step)for(const s of inside(poly,u))truss(u,s,y,deep)
  }
  b.in('fourth',3);
  for(let u=-55;u<17;u+=4.3)for(const [p,q] of inside(S.roof4,u))b.box(light,u,3.72,(p+q)/2,.28,.42,q-p-.1,{sides:'ew-'})
}
// Strips of light under the landings and flights of the main stair.
function stairLight(b){
  b.in('stair');b.glow=2.6;
  for(const {runs,landings,zone} of b.plan.stairs)if(zone==='stair'){
    for(const {poly,y} of landings)b.line(0xfff6ea,beside(poly,.3,true),.1,y-.262,{closed:true,down:true});
    for(const {a,b:c,y0,y1} of runs){
      const l=Math.hypot(c[0]-a[0],c[1]-a[1]),d=[(c[0]-a[0])/l,(c[1]-a[1])/l],up=(y1-y0)/l;
      for(const k of [-.9,.9])b.box(0xfff6ea,(a[0]+c[0])/2-d[1]*k,(y0+y1)/2-.235,(a[1]+c[1])/2+d[0]*k,Math.hypot(l,y1-y0)-.5,.02,.07,{turn:Math.atan2(d[1],d[0])/RAD,tilt:Math.atan(up)/RAD,sides:'-'})
    }
  }
  b.glow=0
}
function upstairs(b){
  // The round ceilings of Halo and Orbit: a bright disc with a thin ring.
  for(const [level,y,r] of [[2,3.655,2],[3,2.855,2.4]]){b.in('drum',level);b.line(0xd9d5cc,ring(-27.15,-22.45,r,36),.2,y-.01,{closed:true,down:true})}
  b.in('drum',3);b.sign(-27.15,3.35,-14.05,2.6,.46,180,{text:'Orbit',bg:'#1d1f23'});
  b.in('drum',2);b.glow=.8;b.sign(-27.15,3.9,-14.05,2.6,.46,180,{text:'Halo',bg:'#1d1f23'});b.glow=0;
  b.in('third',2).box(0xf4f3ef,2.3,.5,-41.3,2.6,1,.7,{turn:-55});
  for(const u of [-36,-30,-24])b.line(0xe9efe2,[[u,-12.2],[u,-5.4]],.08,.006);
  b.line(0xe9efe2,[[-40.6,-8.8],[-16.6,-8.8]],.08,.007);
}
// Ground and roofs around the building, seen through the glass.
function outside(b){
  b.in('outside').sheet('track',0x7c9655,{poly:S.lawn,y:-.25,step:5});
  b.sheet('track',0xc4bdb0,{poly:S.court,y:-.08,step:4});
  // The wings beside the court: stone below, metal with a band of windows above.
  const east=[[12.5,-13.3],[12.5,-6.5],[9.2,-2.2],[10.4,1.8],[12,9.5],[14.2,11.5],[20,14]],west=[[-15.1,17.2],[-12.8,12.5],[-12.2,9.5],[-10.3,-5.4],[-10,-13.3]];
  for(const path of [east,west])for(let i=0;i<path.length-1;i++){
    const [p,q]=[path[i],path[i+1]],l=Math.hypot(q[0]-p[0],q[1]-p[1]),a=[(q[0]-p[0])/l,0,(q[1]-p[1])/l];
    for(const [paint,y,h] of [[0xb4b6b9,4.3,1.7],[0x7f97a6,6,2.5],[0xb4b6b9,8.5,2.2]])
      b.face(null,paint,[p[0],y,p[1]],a,[0,1,0],[0,l/2,l],[0,h]);
    // Closer to the lobby there is a porch below.
    if(Math.min(p[1],q[1])>-13)b.face('block',TINT.stone,[p[0],-.1,p[1]],a,[0,1,0],[0,l/2,l],[0,2,4.4])
  }
  b.face('block',TINT.stone,[-10.3,-.1,-5.65],[-1,0,0],[0,1,0],[0,2.3],[0,2,4.4]);
  // The outer wall of Courts 5 to 8, below its high windows.
  b.face(null,0xb4b6b9,[18.4,10.5,-33],[1,0,0],[0,1,0],[0,20,40,60,78.3],[0,3.5,6.9]);
  b.sheet('track',0xa9a69c,{poly:S.porch,y:4.7,step:4});
  b.in('outside',1).sheet('wood',0xd9d2c8,{poly:S.willowDeck,y:-.12,step:3});
  b.sheet('track',0xb5b2ab,{poly:[...S.lake2.slice(5),...[...S.lake1].reverse().slice(0,8),[-23.2,-50.7]],y:-.4,step:3});
  // Floors 2 and 3 reach out over the glass below them.
  for(const poly of [S.fitness3,S.climb])b.sheet(null,0xc9cacb,{poly,holes:[S.well3],y:4.6,step:5},false);
  b.in('outside').sheet(null,0xc9cacb,{poly:S.willowDeck,y:4.9,step:4},false);
  b.in('outside',2).sheet('track',0x8d9a63,{poly:S.roofs,y:-.35,step:6});
  const terrace=[[-53.7,-5.3],[-17.4,-5.3],[-22,11],[-52.3,11]];
  b.sheet('track',0x6fa33f,{poly:terrace,y:-.06,step:5});
  b.rail([terrace[1],terrace[2],terrace[3],terrace[0]].map(([u,v])=>[u,-.06,v]),{top:0xdcdbd6,paint:0xc4c5c3,post:2.4})
}
export function furnish(b){
  for(const draw of [balconies,corners,doors,lobby,frames,barbell,courts,rink,rental,pool,tracks,beams,stairLight,climbing,upstairs,outside,signs])draw(b);
  drawGear(b,gear)
}
