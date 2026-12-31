// Parts of the motorcycle's front end that both views share: the one from
// outside (motorcycle-body.js) and the one from the seat (motorcycle-cockpit.js).
// Each function draws into a Shape. Level 0 is the cheapest, 2 is for a machine
// close by and 3 for the parts right under the rider's eyes.
import * as T from 'three';
import {shell,net,whole,loft,solid,block,both,rod,sweep,size,fork,stem,grips,gripRadius,curve,
  paint,plastic,metal,rubber,steel,shellPaint,mirror,clear,visor,red,charcoal,black,bright} from './motorcycle-shape.js';
import {TAU,clamp} from './geo.js';

// A turn about a line through p, and the turn of the bars about the steering
// head, which leans back with the fork. Positive angles steer to the left.
const post=new T.Vector3(0,Math.cos(size.rake),-Math.sin(size.rake)),foot=new T.Vector3(0,.3,stem(.3)),turn=new T.Quaternion();
export const about=(m,p,q)=>m.makeRotationFromQuaternion(q).setPosition(p.clone().sub(p.clone().applyQuaternion(q)));
export const steering=(m,angle)=>about(m,foot,turn.setFromAxisAngle(post,clamp(angle,-size.lock,size.lock)));

const side=(s,rows)=>rows.map(r=>r.map(([x,y,z])=>[s*x,y,z]));
// Smooth panels from a few rows of points: on both sides, or across the middle.
export function panels(m,level){
  const along=level>1?3:1,across=level>1?2:1;
  // Half the rows are enough across the street.
  const thin=rows=>level?rows:rows.filter((_,i)=>i%2===0||i===rows.length-1);
  const panel=(rows,color,id,about,more={})=>both(s=>
    shell(m,...net(side(s,thin(rows)),more.across??across,more.along??along),color,id,{crease:1,...more,about:[s*about[0],about[1],about[2]]}));
  const middle=(rows,color,id,about,more={})=>shell(m,...net(whole(rows),more.across??across,more.along??along),color,id,{crease:1,...more,about});
  return {thin,panel,middle}
}

// The nose cowl, from the lamp mask up to the foot of the screen.
export const brow=[[0,.840,.872],[.052,.846,.859],[.106,.853,.820],[.154,.852,.756],[.196,.830,.676]];
const cowl=[brow,
  [[0,.892,.822],[.060,.892,.810],[.120,.884,.770],[.172,.862,.704],[.219,.822,.616]],
  [[0,.947,.742],[.066,.942,.731],[.128,.923,.697],[.186,.884,.640],[.240,.806,.556]]];
// The shoulder runs on from the cowl to a point above the engine. Its last
// column is the long line that the flank hangs from.
const shoulder=[
  [[.128,.923,.697],[.158,.907,.669],[.186,.884,.640],[.240,.806,.556]],
  [[.150,.930,.622],[.176,.917,.604],[.206,.886,.575],[.250,.790,.486]],
  [[.172,.906,.520],[.196,.894,.505],[.224,.862,.480],[.256,.768,.396]],
  [[.178,.868,.400],[.201,.856,.388],[.227,.826,.365],[.254,.742,.296]],
  [[.180,.822,.270],[.200,.811,.263],[.221,.784,.248],[.241,.713,.200]],
  [[.182,.766,.168],[.196,.757,.163],[.210,.737,.153],[.220,.692,.130]],
  [[.186,.692,.077],[.190,.688,.075],[.195,.680,.072],[.199,.670,.067]]];
export const line=[brow[4],cowl[1][4],...shoulder.map(r=>r[3])];
// Dark panel between the shoulder, the tank and the seat. It tucks in under
// the shoulder's edge.
const knee=[
  [[.183,.859,.398],[.112,.820,.342]],[[.185,.812,.268],[.142,.806,.280]],[[.186,.758,.166],[.168,.797,.150]],
  [[.187,.684,.074],[.160,.779,.040]],[[.158,.652,-.020],[.132,.762,-.046]],[[.128,.640,-.100],[.108,.750,-.106]],[[.134,.655,-.200],[.098,.740,-.170]]];
export function nose(m,level=2){
  const {panel,middle}=panels(m,level);
  middle(cowl,red,paint,[0,.72,.48]);
  panel(shoulder,red,paint,[.10,.70,.25]);
  panel(knee,charcoal,plastic,[0,.70,.10],{across:1});
  // Dark inside, seen through the screen.
  if(level)middle([[[0,.940,.730],[.066,.935,.719],[.126,.918,.688]],[[0,.935,.640],[.078,.932,.630],[.158,.921,.612]],[[0,.930,.560],[.095,.922,.545],[.183,.892,.510]],[[0,.905,.480],[.095,.892,.460],[.192,.850,.398]],
    [[0,.872,.400],[.095,.862,.385],[.194,.826,.330]],[[0,.842,.300],[.100,.832,.290],[.190,.796,.255]]],0x1c1d20,plastic,[0,.6,.50],{across:1});
}

// Tank, left half, rows from front to back: a flat top with a crisp edge, scooped below for the knees.
const deck=whole([
  [[0,.912,.338],[.046,.909,.338],[.084,.893,.336]],
  [[0,.950,.288],[.056,.947,.288],[.104,.928,.287]],
  [[0,.972,.210],[.070,.969,.210],[.130,.948,.210]],
  [[0,.982,.120],[.080,.978,.120],[.150,.953,.120]],
  [[0,.980,.030],[.086,.975,.030],[.156,.944,.030]],
  [[0,.962,-.050],[.080,.956,-.050],[.138,.920,-.048]],
  [[0,.924,-.115],[.066,.917,-.114],[.110,.880,-.112]],
  [[0,.866,-.160],[.053,.860,-.159],[.088,.832,-.157]],
  [[0,.804,-.187],[.044,.801,-.186],[.072,.788,-.184]]]);
const scoop=[
  [[.084,.893,.336],[.110,.862,.333],[.116,.805,.330]],
  [[.104,.928,.287],[.140,.888,.285],[.142,.800,.282]],
  [[.130,.948,.210],[.176,.900,.209],[.166,.796,.208]],
  [[.150,.953,.120],[.196,.900,.120],[.174,.786,.120]],
  [[.156,.944,.030],[.195,.882,.030],[.164,.770,.030]],
  [[.138,.920,-.048],[.160,.852,-.047],[.134,.756,-.046]],
  [[.110,.880,-.112],[.128,.818,-.109],[.110,.746,-.106]],
  [[.088,.832,-.157],[.103,.790,-.154],[.100,.742,-.152]],
  [[.072,.788,-.184],[.092,.766,-.181],[.096,.738,-.180]]];
export function tank(m,level=2){
  const {thin,panel}=panels(m,level),fine=level>1?2:1;
  shell(m,...net(thin(deck),fine,fine),red,paint,{crease:.9,about:[0,.80,.08]});
  panel(scoop,red,paint,[0,.86,.08],{along:fine});
  if(!level)return;
  // Filler cap and the steering lock.
  dial(m,[0,.982,.115],[0,1,.03],[[.056,.002],[.056,.005],[.048,.0075],[.030,.0075],[.029,.006],[0,.006]],level>1?22:10,0xb4b7b8,steel);
  rod(m,[0,.915,.325],[0,.948,.314],.024,black,metal,level>1?12:6)
}
// A round part about any direction: rows are [radius, height].
export function dial(m,at,axis,rows,n,color,id){
  const up=new T.Vector3(...axis).normalize(),x=new T.Vector3(1,0,0),z=x.clone().cross(up).normalize();x.copy(up).cross(z);
  const points=[],faces=[],lift=(a,h,p,q)=>new T.Vector3(...at).addScaledVector(up,h).addScaledVector(x,p).addScaledVector(z,q).toArray();
  for(const [r,h] of rows)for(let i=0;i<n;i++){const a=i*TAU/n;points.push(lift(a,h,r*Math.cos(a),r*Math.sin(a)))}
  for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){const b=(i+1)%n;faces.push([(j-1)*n+i,(j-1)*n+b,j*n+b,j*n+i])}
  shell(m,points,faces,color,id,{crease:.5,about:lift(0,-.2,0,0)})
}
export function screen(m,level=2){
  const rows=whole([
    [[0,1.140,.472],[.058,1.130,.470],[.108,1.098,.464],[.140,1.050,.456]],
    [[0,1.086,.560],[.062,1.077,.550],[.115,1.047,.525],[.149,.998,.495]],
    [[0,1.021,.646],[.066,1.013,.635],[.121,.986,.601],[.156,.954,.556]],
    [[0,.949,.737],[.066,.944,.727],[.124,.926,.694],[.151,.932,.622]]]);
  const a=level>1?3:1,b=level>1?4:1,[points,faces]=net(rows,a,b),n=6*a+1,long=3*b;
  // u and v follow the panel, so the shader can draw its polished edge.
  shell(m,points,faces,0xdfe8ec,clear,{crease:1.4,about:[0,.95,.4],uv:(p,i)=>[(i%n)/(n-1),Math.floor(i/n)/long]})
}

// The upper yoke that holds both fork legs, as [ahead of the stem, sideways].
const half=[[-.036,0],[-.034,.020],[-.024,.036],[-.008,.053],[-.001,.074],[-.0004,.0919],[-.0004,.1151],[.0145,.1329],[.0374,.1370],[.0575,.1254],[.0655,.1035],[.0575,.0816],[.046,.060],[.040,.030],[.038,0]];
const yoke=[...half,...half.slice(1,-1).reverse().map(([d,x])=>[d,-x])].map(([d,x])=>[-d,x]);
const [tall,slant]=[Math.cos(size.rake),Math.sin(size.rake)];
// A point of the steering head: up the stem, sideways and ahead of it.
const head=(h,x,d)=>[x,.946+h*tall+d*slant,stem(.946)-h*slant+d*tall];

// `levers` collects [first vertex, last, side] of each lever, for the seat view.
export function handlebars(m,level=2,levers){
  const n=[4,6,12,24][level],cut=v=>level>1?v:0,up=[0,tall,-slant];
  // Turned edges that only the rider is close enough to see.
  const fine=(rows,...keep)=>level>2?rows:keep.map(i=>rows[i]);
  if(level>1)solid(m,yoke,-.012,.012,0x3b3d42,metal,{bevel:.004,crease:.45,place:([h,x,d])=>head(h,x,-d)});
  else block(m,head(0,0,.014),[.250,.024,.074],-.42,0x3b3d42,metal);
  if(level)dial(m,head(.012,0,0),up,[[.019,0],[.019,.009],[.0165,.0115],[.009,.0115],[.0085,.007],[0,.007]].slice(level>1?0:2),6,bright,metal);
  if(level>2){
    dial(m,head(.012,0,0),up,[[.0255,0],[.0255,.002],[.018,.0025]],n,0x8f9294,metal);
    // Lightening pockets and the bolts that pinch the fork legs.
    both(s=>{
      dial(m,head(.0121,s*.052,.020),up,[[.0125,0],[.0105,.0002],[0,.0002]],18,0x0c0d0e,plastic);
      dial(m,head(0,s*.1285,.0085),[s*.62,-.30,-.72],[[.0062,0],[.0062,.006],[.0036,.006],[.0034,.003],[0,.003]],10,0x9c9fa1,metal)
    })
  }
  both(s=>{
    const x=s*.1035;
    // Clip-ons: a clamp round each fork leg and a short bar rising from it.
    rod(m,[x,.955,fork(.955)],[x,.990,fork(.990)],.031,0x2c2d31,metal,n);
    if(level>1)dial(m,[x,.990,fork(.990)],up,fine([[.0215,0],[.0215,.0055],[.0195,.0075],[.0135,.0075],[.0135,.0125],[.0115,.014],[.0045,.014],[.0042,.011],[0,.011]],1,3,5,8),level>2?28:n,0x8e1a22,shellPaint);
    sweep(m,[[x,.976,fork(.976)-.010],[s*.150,.999,.358],[s*.205,1.0015,.330],[s*.232,.995,.315]],.0125,black,shellPaint,level>1?8:3,level>2?14:n);
    const [a,b]=grips.map(([p,q,r])=>[s*p,q,r]);
    rod(m,a,b,gripRadius,0x1c1c1e,rubber,level>1?14:n);
    // End weight with a turned groove.
    if(level>1)dial(m,b,[s*.853,-.2,-.477],fine([[.0162,0],[.0162,.014],[.0140,.0155],[.0140,.0185],[.0162,.020],[.0162,.031],[.0135,.0365],[.0070,.0365],[.0062,.033],[0,.033]],0,5,6,9),level>2?20:n,0x55575c,metal);
    else rod(m,b,[s*.366,.964,.240],.0162,0x55575c,metal,n);
    if(level>1)rod(m,[s*.220,.998,.3215],[s*.231,.9955,.3155],.0225,0x1c1c1e,rubber,level>2?20:n);
    block(m,[s*.193,1.004,.336],[.058,.050,.046],-.25,0x1f2023,plastic,cut(.009));
    if(!level)return;
    // Lever with a ball end, and its perch.
    block(m,[s*.170,1.004,.366],[.030,.026,.048],-.2,0x2a2b2e,metal,cut(.005));
    const from=m.tile.length;
    sweep(m,[[s*.166,1.003,.383],[s*.200,.997,.383],[s*.260,.985,.365],[s*.325,.9735,.337]],t=>.0072-.0012*t,bright,metal,level>1?9:4,level>2?10:level>1?8:3);
    if(level>1)m.oval(s*.330,.9728,.335,.0092,.0092,.0092,bright,level>2?14:9,level>2?9:6,metal);
    levers?.push([from,m.tile.length,s])
  });
  // Brake fluid on the right, clutch cable on the left.
  rod(m,[-.143,1.018,.382],[-.143,1.046,.377],.0245,0x4a4a45,plastic,n);
  if(level>1){
    dial(m,[-.143,1.044,.3774],[0,1,-.17],fine([[.0262,0],[.0262,.007],[.0240,.009],[.0175,.009],[.0165,.0078],[0,.0078]],0,1,5),n,0x1a1b1d,plastic);
    block(m,[-.178,1.028,.340],[.020,.014,.018],-.2,0xb62a21,plastic,.004);
    const hose=(path,r)=>sweep(m,path,r,0x141516,rubber,level>2?16:8,level>2?7:5);
    hose([[.150,1.002,.386],[.105,.985,.425],[.060,.930,.430],[.055,.850,.420]],.0045);
    hose([[-.140,1.012,.392],[-.085,.985,.440],[-.060,.920,.440],[-.070,.840,.430]],.0045);
    // Wiring from the switches down to the steering head.
    if(level>2)both(s=>hose([[s*.186,.982,.340],[s*.158,.958,.330],[s*.118,.922,.335],[s*.080,.880,.365]],.0036))
  }
}
export function mirrors(m,level=2){
  both(s=>{
    sweep(m,[[s*.166,.924,.616],[s*.196,.962,.628],[s*.246,1.016,.622],[s*.296,1.044,.610]],t=>.0105-.002*t,black,plastic,level>1?7:3,level>1?7:3);
    // A slim head: glass toward the rider, a smooth shell ahead.
    const corners=[[.286,1.034],[.298,1.076],[.342,1.097],[.428,1.099],[.447,1.082],[.438,1.042],[.402,1.022],[.318,1.020]].filter((_,i)=>level||i%2);
    const n=corners.length,fine=[1,1,2,4][level],rim=corners.flatMap((p,i)=>Array.from({length:fine},(_,k)=>curve(corners[(i+n-1)%n],p,corners[(i+1)%n],corners[(i+2)%n],k/fine)));
    const at=(k,z,d=0)=>rim.map(([x,y])=>[s*(.366+(x-.366)*k+d),1.060+(y-1.060)*k,z+(.366-x)*.12]);
    loft(m,[at(1,.584),at(1.02,.598),at(.93,.622),...(level>1?[at(.76,.640,-.004)]:[]),at(.46,.654,-.012)],0x26272b,plastic,{crease:level>1?.9:.6});
    shell(m,at(.93,.5834),[rim.map((_,i)=>i)],0xb9c6cf,mirror,{about:[s*.366,1.06,.70],uv:q=>[(q[0]*s-.284)/.164,(q[1]-1.021)/.082]})
  })
}
// The display faces the rider from under a small hood: its centre, its
// upward direction and half its size.
export const display={at:[0,.997,.498],up:[0,.783,.623],w:.078,h:.045};
export function clocks(m,level=2){
  const {at:[,y,z],up:[,c,k],w,h}=display,on=(x,v,d=0)=>[x,y+c*v+k*d,z+k*v-c*d];
  block(m,on(0,0,-.019),[2*w+.028,2*h+.026,.030],Math.atan2(k,c),0x17181a,plastic,level?.008:0);
  if(!level)return;
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
  shell(m,corners.map(([a,b])=>on(a*w,b*h,-.0032)),[[0,1,2,3]],0x9fc4d4,visor,{about:on(0,0,-.1),uv:(p,i)=>[.5-corners[i][0]/2,.5+corners[i][1]/2]});
  shell(m,...net(whole([[[0,1.061,.546],[.062,1.056,.544],[.107,1.033,.538],[.121,.985,.533]],[[0,1.050,.588],[.060,1.043,.586],[.112,1.014,.578],[.133,.960,.568]],
    [[0,.990,.650],[.06,.982,.642],[.112,.958,.618],[.140,.930,.590]]]),level>1?2:1,1),0x1a1b1d,plastic,{crease:1,about:[0,.95,.56]})
}
