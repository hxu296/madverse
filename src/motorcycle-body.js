// Geometry of the motorcycle seen from outside, at three levels of detail.
// motorcycle.js moves it, motorcycle-surface.js draws it. An original design:
// a badger's blaze down the nose, one long shoulder line, a pale belly and an
// open flank that shows the frame. Axes and sizes are in motorcycle-shape.js.
import * as T from 'three';
import {Shape,shell,net,whole,bend,skin,solid,loft,block,both,rod,sweep,spun,
  wheels,fork,stem,pegs,pegRadius,paint,plastic,metal,rubber,steel,lamp,brake,amber,vinyl,fins,disc,plate,chain,
  shellPaint,clear,tread,crown,red,white,charcoal,black,cast,bright,pipe} from './motorcycle-shape.js';
import {brow,line,panels,nose,tank,screen,handlebars,mirrors,clocks} from './motorcycle-front.js';
import {TAU} from './geo.js';

// Moving groups. The vertex shader has one transform for each of them.
export const joints={body:0,front:1,rear:2,head:3};
const {front,rear}=wheels;

function wheel(m,hub,level){
  const {y,z,r,w}=hub,own=hub===front,n=[12,20,38][level],R=.2205,W=w-.012;
  const crownLine=[[-.8,.735],[-.97,.81],[-1,.875],[-.9,.935],[-.62,.978],[-.3,.996],[0,1],[.3,.996],[.62,.978],[.9,.935],[1,.875],[.97,.81],[.8,.735]];
  spun(m,0,y,z,1,(level>1?crownLine:crownLine.filter((_,i)=>i%(level?2:4)===0)).map(([d,k])=>[d*w,k*r]),n,0x232325,tread);
  const rim=[[W,R+.002],[W,R-.008],[W-.012,R-.017],[.3*W,R-.024],[-.3*W,R-.024],[-W+.012,R-.017],[-W,R-.008],[-W,R+.002]];
  spun(m,0,y,z,1,(level>1?rim:rim.filter((_,i)=>[0,2,5,7].includes(i))).map(p=>[...p,1]),n,0x36383c,shellPaint);
  // Six spokes that fork into a Y before they reach the rim.
  const arm=own?.022:.030;
  const at=(q,t,x=0)=>[x,y+q*Math.cos(t),z+q*Math.sin(t)];
  const ring=(q,t,h,k)=>[[-k,-h],[-k*.6,h],[k*.6,h],[k,-h]].map(([x,e])=>at(q,t+e/q,x));
  for(let i=0;i<6;i++){
    const a=i*TAU/6+.2;
    if(level<1){rod(m,at(.03,a),at(.2,a),.017,0x36383c,shellPaint,3,.015,false);continue}
    loft(m,[ring(.03,a,.014,arm),ring(.108,a,.0115,arm*.82)],0x36383c,shellPaint,{caps:false});
    for(const d of [-1,1])loft(m,[ring(.100,a+d*.035,.0075,arm*.80),ring(.202,a+d*.17,.0062,arm*.62)],0x36383c,shellPaint,{caps:false})
  }
  if(level)spun(m,0,y,z,1,[[-.062,.012],[-.062,.031],[-.045,.036],[.045,.036],[.062,.031],[.062,.012]],level>1?16:8,0x36383c,metal);
  const rotor=(x,outer,inner,s)=>{
    const k=[8,16,36][level];
    spun(m,x,y,z,s,[[.0025,outer],[.0025,inner]],k,0xc9cbca,disc);
    if(level>1)spun(m,x,y,z,-s,[[.0025,outer],[.0025,inner]],k,0xc9cbca,disc);
    if(level)for(let i=0;i<(level>1?6:3);i++){
      const a=i*TAU/(level>1?6:3),[,b,c]=at(inner+.004,a),[,d,e]=at(.040,a+.35);
      rod(m,[x-s*.012,d,e],[x,b,c],.010,0x26282b,metal,4,.007,false);
      if(level>1)rod(m,[x-s*.002,b,c],[x+s*.006,b,c],.0085,bright,steel,6)
    }
  };
  if(own){both(s=>rotor(s*.069,.15,.112,s));return}
  rotor(-.09,.11,.078,-1);
  // The chain runs on the left, over a sprocket on an open spider.
  const teeth=level>1?44:0;
  if(teeth)for(const s of [1,-1]){
    const points=[],faces=[];
    for(let i=0;i<teeth*2;i++){
      const a=i*TAU/teeth/2,q=i%2?.1105:.1165,j=2*i,k=(j+2)%(teeth*4);
      points.push([.09+s*.003,...at(q,a).slice(1)],[.09+s*.003,...at(.088,a).slice(1)]);
      faces.push([j,k,k+1,j+1])
    }
    shell(m,points,faces,0xb4b6b4,steel,{about:[.09-s,y,z]})
  }else spun(m,.09,y,z,1,[[.003,.1143],[.003,.088]],level?16:8,0xb4b6b4,steel);
  if(level)for(let i=0;i<(level>1?6:4);i++){
    const a=i*TAU/(level>1?6:4);
    rod(m,at(.04,a,.09),at(.09,a,.09),.008,0x8f9294,steel,4,.010,false)
  }
  spun(m,.092,y,z,1,[[.004,.05],[.018,.034],[.018,.001]],[5,8,16][level],black,metal)
}

// ---- Bodywork, left half. Rows run from front to back.
// Lamp mask: a dark visor with two round lamps under a line of light.
const mask=[brow,
  [[0,.803,.860],[.052,.807,.847],[.104,.817,.807],[.150,.829,.746],[.192,.822,.672]],
  [[0,.768,.836],[.050,.773,.823],[.100,.786,.785],[.144,.806,.732],[.186,.814,.671]]];
const chin=[mask[2],
  [[0,.748,.818],[.044,.752,.806],[.088,.763,.772],[.130,.782,.727],[.182,.803,.672]],
  [[0,.733,.782],[.040,.735,.772],[.080,.742,.747],[.126,.758,.717],[.180,.782,.674]]];
// The flank is a blade that hangs from the line in front of a dark inner
// panel with three gills. Everything behind stays open.
const lead=[[.676,.830,.196],[.684,.780,.184],[.672,.722,.187],[.640,.657,.196],[.602,.595,.202],[.556,.535,.200],[.506,.478,.192],[.455,.425,.180],[.405,.372,.168]];
const inner=[[.108,.650,.212],[.175,.656,.232],[.255,.665,.244],[.330,.660,.248],[.386,.630,.246],[.402,.578,.240],[.390,.515,.226],[.364,.448,.206],[.336,.375,.184]];
const mouth=[[.104,.622,.206],[.146,.584,.214],[.184,.528,.217],[.210,.460,.209],[.232,.380,.192]];
const flat=p=>p.map(([z,y])=>[z,y]);
const blade=[...line.map(([x,y,z])=>[z,y]),...flat(inner),...flat(lead).reverse().slice(0,-1)];
const well=[...flat(inner),...flat(mouth).reverse()];
const hang=bend([...line.map(([x,y,z])=>[z,y,x]),...lead.slice(1),...inner,...mouth,
  [.560,.700,.238],[.480,.700,.251],[.480,.590,.234],[.500,.640,.243],[.440,.500,.210]]);
const gill=k=>[[.356,.622],[.374,.624],[.348,.528],[.330,.526]].map(([z,y])=>[z-.044*k,y-.004*k]);
// Pale belly pan. Its lip meets the flank.
const pan=[[.405,.372],[.336,.375],[.232,.380],[.190,.330],[.090,.296],[-.030,.284],[-.092,.266],[-.104,.240],[-.086,.208],[.100,.180],[.290,.160],[.360,.176],[.405,.222],[.424,.300]];
const keel=bend([[.405,.372,.168],[.336,.375,.184],[.232,.380,.192],[.190,.330,.188],[.090,.296,.176],[-.030,.284,.166],[-.092,.266,.158],[-.086,.208,.130],
  [.100,.180,.128],[.290,.160,.112],[.360,.176,.106],[.405,.222,.116],[.424,.300,.140],[.250,.270,.166],[.080,.235,.160]]);

const saddle=whole([
  [[0,.808,-.178],[.040,.806,-.178],[.068,.796,-.180],[.088,.752,-.184]],
  [[0,.796,-.230],[.062,.794,-.230],[.092,.782,-.232],[.110,.732,-.234]],
  [[0,.7865,-.295],[.084,.786,-.295],[.126,.770,-.296],[.142,.716,-.300]],
  [[0,.7855,-.345],[.092,.786,-.345],[.144,.770,-.346],[.158,.716,-.350]],
  [[0,.798,-.405],[.092,.798,-.405],[.142,.784,-.405],[.158,.735,-.405]],
  [[0,.822,-.450],[.084,.822,-.450],[.130,.808,-.448],[.150,.768,-.444]],
  [[0,.840,-.474],[.076,.839,-.474],[.118,.826,-.472],[.140,.796,-.468]]]);
const pillion=whole([
  [[0,.834,-.470],[.070,.833,-.470],[.108,.824,-.470],[.130,.808,-.470]],
  [[0,.868,-.496],[.070,.866,-.497],[.100,.857,-.501],[.120,.838,-.506]],
  [[0,.888,-.538],[.066,.886,-.539],[.092,.876,-.543],[.108,.852,-.548]],
  [[0,.899,-.600],[.060,.897,-.600],[.082,.888,-.600],[.094,.872,-.600]],
  [[0,.912,-.680],[.050,.910,-.680],[.068,.902,-.680],[.077,.889,-.680]],
  [[0,.916,-.722],[.042,.914,-.722],[.056,.907,-.720],[.064,.896,-.716]]]);
// Tail: a slim wedge with one crease and a small hump behind the seat.
const wedge=[
  [[.150,.716,-.300],[.160,.700,-.300],[.152,.660,-.300]],
  [[.160,.728,-.390],[.166,.706,-.385],[.154,.668,-.380]],
  [[.150,.788,-.455],[.160,.752,-.460],[.144,.700,-.465]],
  [[.124,.846,-.520],[.142,.808,-.530],[.126,.750,-.545]],
  [[.098,.881,-.620],[.116,.852,-.630],[.098,.806,-.650]],
  [[.070,.905,-.720],[.086,.886,-.730],[.072,.855,-.745]],
  [[.048,.920,-.800],[.060,.906,-.806],[.050,.888,-.808]]];

function bodywork(m,level){
  const step=[.24,.12,.058][level],fold=level?.013:0,fine=level>1?2:1;
  const {thin,panel,middle}=panels(m,level);
  nose(m,level);
  middle(mask,0x0b0c0e,lamp,[0,.8,.5],{uv:p=>[p[0]/.19,p[2]],along:level>1?2:1,across:level>1?2:1});
  middle(chin,white,paint,[0,.86,.5],{along:level>1?2:1});
  skin(m,blade,hang,step,red,paint,{fold:level?.026:0,crease:.9});
  skin(m,well,(z,y)=>hang(z,y)-.020,step*1.3,charcoal,plastic,{fold,crease:.9});
  if(level)for(let k=0;k<3;k++)skin(m,gill(k),(z,y)=>hang(z,y)-.0182,1,0x0c0c0d,plastic,{fold:0});
  skin(m,pan,keel,level?step*1.4:.3,white,paint,{fold,crease:.8});
  middle([[[0,.173,.358],[.106,.176,.358]],[[0,.166,.20],[.121,.172,.20]],[[0,.196,-.086],[.130,.208,-.086]]],0x1b1c1e,plastic,[0,.6,.2],{along:1,across:1});
  tank(m,level);
  shell(m,...net(thin(saddle),fine,fine),0x232326,vinyl,{crease:1.2,about:[0,.72,-.33]});
  shell(m,...net(thin(pillion),fine,fine),0x232326,vinyl,{crease:1,about:[0,.82,-.60]});
  panel(wedge.map(r=>r.slice(0,2)),red,paint,[0,.75,-.5],{across:1});
  panel(wedge.map(r=>r.slice(1)),white,paint,[0,.80,-.5],{across:1});
  // The hump and the tail lamp, one flat bar from side to side.
  middle([[[0,.916,-.720],[.042,.914,-.720],[.071,.905,-.720]],[[0,.932,-.760],[.038,.930,-.760],[.060,.914,-.765]],[[0,.927,-.800],[.030,.926,-.800],[.048,.920,-.800]]],
    red,paint,[0,.8,-.7],{along:level?2:1});
  middle([[[0,.927,-.800],[.030,.926,-.800],[.048,.920,-.800],[.060,.906,-.806]],[[0,.900,-.818],[.030,.899,-.816],[.048,.895,-.811],[.050,.888,-.808]]],
    0xb3221d,brake,[0,.92,-.6],{along:1,across:1});
  middle([[[0,.655,-.30],[.152,.660,-.30]],[[0,.690,-.465],[.144,.700,-.465]],[[0,.793,-.650],[.098,.806,-.650]],[[0,.881,-.808],[.050,.888,-.808]]],
    0x17181a,plastic,[0,1.2,-.55],{along:1,across:1});
  // Bracket and a plain, invented campus plate, seven by four inches.
  loft(m,[[.834,-.700,.030,.018],[.810,-.800,.026,.013],[.768,-.905,.024,.010],[.722,-.962,.022,.009]].map(([y,z,w,h])=>[[-w,y-h,z],[-w,y+h,z+h],[w,y+h,z+h],[w,y-h,z]]),0x202124,plastic,{crease:.7});
  const c=Math.cos(.42),k=Math.sin(.42),sheet=(x,v,d=0)=>[x,.668+v*c-d*k,-.990+v*k+d*c],corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
  shell(m,corners.map(([a,b])=>sheet(a*.089,b*.051)),[[0,1,2,3]],0xffffff,plate,{about:sheet(0,0,1),uv:(p,i)=>corners[i].map(v=>v/2+.5)});
  shell(m,corners.map(([a,b])=>sheet(a*.092,b*.054,.003)),[[0,1,2,3]],0x2b2c2e,plastic,{about:sheet(0,0,-1)});
  both(s=>{
    // Slim signals on short stalks, front and rear.
    rod(m,[s*.246,.735,.505],[s*.286,.742,.498],.0065,black,plastic,level>1?6:3);
    m.oval(s*.304,.743,.497,.030,.012,.020,0xd6c9b4,level>1?10:5,level>1?5:3,amber);
    rod(m,[s*.02,.802,-.835],[s*.092,.796,-.846],.0065,black,plastic,level>1?6:3);
    m.oval(s*.114,.795,-.848,.030,.012,.020,0xd6c9b4,level>1?10:5,level>1?5:3,amber);
  });
  if(!level)return;
  block(m,[0,.736,-.964],[.060,.022,.010],.42,0x8f1c18,brake);
  // Inside of the nose, seen past the forks.
  middle([[[0,.733,.782],[.080,.742,.747],[.180,.782,.674]],[[0,.735,.60],[.08,.738,.60],[.17,.755,.60]]],0x151618,plastic,[0,.9,.68],{along:1,across:1});
  // Bolts that hold the panels.
  if(level>1)both(s=>{
    for(const [z,y] of [[.585,.772],[.115,.660],[.385,.400]])stud(m,s,hang(z,y),y,z,.0062);
    stud(m,s,keel(.02,.255),.255,.02,.0062);stud(m,s,.160,.700,-.340,.006)
  })
}
const stud=(m,s,x,y,z,r,color=0x6d7073)=>rod(m,[s*(x-.004),y,z],[s*(x+.003),y,z],r,color,steel,6);
// ---- Engine, frame and exhaust
function engine(m,level){
  const cut=v=>level>1?v:0;
  block(m,[0,.345,.012],[.296,.220,.325],0,cast,metal,cut(.02));
  block(m,[0,.545,.125],[.27,.24,.17],.26,0x2a2b2f,metal,cut(.02));
  block(m,[0,.680,.160],[.25,.07,.19],.26,0x33353a,metal,cut(.015));
  // Cooling fins on the cylinders.
  if(level>1)for(let i=0;i<5;i++)block(m,[0,.480+.032*i,.112+.0085*i],[.284,.008,.184],.26,0x34363a,metal);
  // Radiator behind the front wheel, leaning with the engine.
  block(m,[0,.560,.392],[.330,.235,.032],.30,0x4a4c4f,fins);
  block(m,[0,.560,.386],[.352,.255,.026],.30,black,plastic);
  const cap=(s,x0,x1,y,z,r,color=0x3c3e43)=>{
    const d=x1-x0,face=[[0,r],[d-.012,r*.985],[d-.012,r*.985],[d,r*.86],[d,r*.86],[d,r*.55],[d-.006,r*.5],[d-.006,0]];
    spun(m,s*x0,y,z,s,level>1&&r>.05?face:[face[0],face[1],face[1],face[3],face[3],[d,0]],level>1?r>.05?26:12:level?12:6,color,metal)
  };
  cap(1,.13,.203,.345,.095,.072);cap(-1,.13,.212,.435,.004,.090);
  if(level)cap(-1,.13,.196,.350,.108,.033);
  solid(m,[[.012,.480],[-.090,.474],[-.122,.420],[-.104,.352],[-.030,.334],[.018,.392]],.12,.174,0x34363a,metal,{bevel:cut(.01)});
  both(s=>{
    // Steel trellis from the steering head to the swingarm pivot.
    const n=level>1?8:level?5:4,tube=(a,b,r=.0150)=>rod(m,[s*a[0],a[1],a[2]],[s*b[0],b[1],b[2]],r,0x8c8f93,shellPaint,n,r,false);
    tube([.045,.860,.395],[.168,.690,.120]);tube([.168,.690,.120],[.158,.575,-.090]);tube([.158,.575,-.090],[.142,.410,-.150],.018);
    tube([.050,.760,.435],[.160,.590,.235]);tube([.160,.590,.235],[.166,.500,.010]);tube([.166,.500,.010],[.158,.575,-.090]);
    if(!level)return;
    tube([.160,.590,.235],[.168,.690,.120],.012);tube([.168,.690,.120],[.166,.500,.010],.012);
    tube([.158,.575,-.090],[.140,.690,-.380]);tube([.142,.430,-.160],[.142,.665,-.400],.013);
    if(level>1)cap(s,.10,s>0?.180:.186,.406,-.145,.028,0x2a2b2e);
    if(level<2)return;
    // Hoses that show between tank and engine.
    sweep(m,[[s*.10,.650,.20],[s*.135,.600,.25],[s*.140,.500,.24],[s*.120,.430,.18]],.011,0x18191b,rubber,10,7);
    sweep(m,[[s*.130,.560,-.05],[s*.138,.470,-.055],[s*.130,.38,-.03]],.007,0x18191b,rubber,6,5)
  });
  block(m,[0,.560,-.245],[.200,.180,.230],0,0x1a1b1d,plastic,cut(.02));
  // Footrest hangers, pegs and the folded pegs for a passenger.
  both(s=>{
    solid(m,[[-.112,.436],[-.152,.446],[-.215,.392],[-.262,.318],[-.250,.290],[-.222,.286],[-.186,.330],[-.132,.378]],s*.150,s*.166,0x909396,steel,{bevel:cut(.004)});
    const [a,b]=pegs.map(([x,y,z])=>[s*x,y,z]);
    if(level>1)rod(m,[s*.160,.301,-.232],a,.010,bright,steel,8);
    rod(m,a,b,pegRadius,0x9b9ea0,steel,[4,6,10][level]);
    if(level>1)for(let i=0;i<5;i++){const x=.214+i*.018;block(m,[s*x,.3165+(x-.2)*.04,-.235],[.007,.006,.017],0,0x7f8285,steel)}
    solid(m,[[-.360,.690],[-.405,.690],[-.500,.520],[-.520,.470],[-.500,.460],[-.470,.500]],s*.146,s*.158,0x2a2b2e,metal,{bevel:cut(.003)});
    if(level<2)return;
    rod(m,[s*.150,.480,-.498],[s*.182,.480,-.498],.009,bright,steel,6);
    block(m,[s*.186,.512,-.512],[.022,.082,.022],-.3,0x8f9294,steel,.004)
  });
  // Gear lever on the left, rear brake pedal on the right.
  if(level>1){
    sweep(m,[[.172,.303,-.225],[.186,.282,-.170],[.190,.272,-.095]],.0065,bright,steel,6,7);
    rod(m,[.186,.272,-.092],[.234,.275,-.094],.0095,0x1b1c1e,rubber,9);
    sweep(m,[[-.172,.300,-.225],[-.196,.281,-.160],[-.208,.276,-.090]],.007,bright,steel,6,7);
    block(m,[-.212,.280,-.088],[.042,.012,.034],0,bright,steel)
  }
  // A straight box swingarm on both sides, bridged behind the pivot.
  both(s=>{
    solid(m,[[-.12,.446],[-.24,.440],[-.560,.368],[-.690,.350],[-.752,.336],[-.762,.312],[-.752,.288],[-.690,.274],[-.560,.286],[-.24,.340],[-.12,.368]],
      s*.106,s*.138,0x7e8185,metal,{bevel:cut(.008)});
    rod(m,[s*.118,rear.y,rear.z],[s*.146,rear.y,rear.z],.028,0x55585c,metal,[5,8,12][level])
  });
  block(m,[0,.396,-.255],[.22,.062,.070],.1,0x7e8185,metal,cut(.01));
  if(level>1)rod(m,[-.152,rear.y,rear.z],[.152,rear.y,rear.z],.0125,0xa7aaac,steel,10);
  if(level){
    solid(m,[[-.25,.492],[-.50,.486],[-.735,.462],[-.735,.444],[-.50,.448],[-.25,.470]],.078,.104,0x232427,plastic);
    // Hugger over the rear tire.
    const arc=[],k=level>1?6:3;
    for(let i=0;i<=k;i++){const a=.42+.75*i/k;arc.push([-.062,-.04,.04,.062].map((d,j)=>{const q=j%3?.334:.318;return [d,rear.y+q*Math.sin(a),rear.z+q*Math.cos(a)]}))}
    shell(m,...net(arc),0x232427,plastic,{about:[0,rear.y,rear.z],crease:.5});
    block(m,[-.094,.420,-.690],[.040,.052,.094],-.1,0x2a2b2e,metal,level>1?.008:0);
    rod(m,[.030,.560,-.165],[.030,.500,-.360],.036,0xb5121b,shellPaint,level>1?12:6)
  }
  // Chain: two straight runs between the sprockets.
  const ribbon=(a,b,h=.011)=>block(m,[.09,(a[1]+b[1])/2,(a[0]+b[0])/2],[.011,h,Math.hypot(a[0]-b[0],a[1]-b[1])],-Math.atan2(b[1]-a[1],b[0]-a[0]),0x9d9688,chain);
  ribbon([-.690,.4275],[-.060,.452]);ribbon([-.655,.205],[-.060,.382]);
  // Exhaust: two headers, a collector and a short oval silencer on the right.
  both(s=>sweep(m,[[s*.060,.545,.235],[s*.062,.440,.300],[s*.058,.300,.292],[s*.045,.215,.225],[-.030+s*.02,.190,.140]],.0195,pipe,steel,[3,5,12][level],[4,5,9][level]));
  sweep(m,[[-.030,.190,.155],[-.038,.186,.05],[-.080,.188,-.08],[-.150,.215,-.220],[-.186,.268,-.350]],t=>.029-.004*t,pipe,steel,[3,5,10][level],[4,6,12][level]);
  const round=[6,8,16][level],oval=(z,x,y,a,b)=>Array.from({length:round},(_,i,t=i*TAU/round)=>[x+a*Math.cos(t),y+b*Math.sin(t)*.98,z-b*Math.sin(t)*.2]);
  loft(m,[oval(-.350,-.186,.268,.026,.028),oval(-.385,-.194,.288,.043,.054),oval(-.420,-.197,.300,.047,.060),oval(-.630,-.211,.366,.047,.060),oval(-.655,-.212,.373,.043,.054)],0xa9acae,steel,{crease:.5});
  loft(m,[oval(-.653,-.212,.372,.044,.056),oval(-.676,-.213,.378,.039,.048)],0x1d1e20,plastic,{crease:.5});
  if(level)loft(m,[oval(-.6755,-.213,.378,.019,.024),oval(-.6765,-.213,.3782,.019,.024)],0x050506,plastic);
  // A dark shield round its outer side.
  if(level)shell(m,...net([[-.445,-.1985,.308],[-.610,-.2100,.3605]].map(([z,x,y])=>Array.from({length:6},(_,i,t=Math.PI-.8+.32*i)=>
    [x+.0498*Math.cos(t),y+.0625*Math.sin(t),z-.0125*Math.sin(t)]))),0x232427,plastic,{crease:1,about:[-.1,.33,-.52]})
}
function stand(m,level){
  // The side stand, folded back along the swingarm.
  const n=level?8:5;
  rod(m,[.150,.262,-.075],[.168,.262,-.075],.016,black,metal,n);
  rod(m,[.160,.262,-.075],[.166,.2525,-.308],.0105,black,metal,n,.0095);
  loft(m,[[.146,-.3126,-.3073],[.198,-.3247,-.3198]].map(([x,a,b])=>[[x,.2705,a+.009],[x,.2345,b+.009],[x,.2345,b],[x,.2705,a]]),black,metal)
}

function forks(m,level){
  const n=[5,8,16][level],cut=v=>level>1?v:0;
  handlebars(m,level);
  block(m,[0,.795,stem(.795)+.014],[.262,.040,.080],-.42,0x2c2d31,metal,cut(.01));
  both(s=>{
    const x=s*.1035,at=y=>[x,y,fork(y)];
    rod(m,at(.962),at(.500),.0262,0x33353a,shellPaint,n,.0262,false);
    if(level>1)rod(m,at(.505),at(.474),.0292,0x1e1f21,metal,n);
    rod(m,at(.476),at(.360),.0186,0xd2d5d6,steel,n,.0186,false);
    rod(m,at(.385),at(.300),.0255,0x33353a,metal,n,.029);
    rod(m,[s*.084,front.y,front.z],[s*.128,front.y,front.z],.027,0x33353a,metal,n);
    if(level>1)rod(m,[s*.120,front.y,front.z],[s*.134,front.y,front.z],.013,0x9ea1a3,steel,10);
    block(m,[s*.090,.318,.580],[.050,.112,.060],-.35,0x2a2b2e,metal,cut(.012));
    if(level>1){
      block(m,[s*.098,.330,.630],[.026,.070,.050],-.3,0x2a2b2e,metal);
      sweep(m,[[s*.092,.372,.562],[s*.110,.450,.522],[s*.100,.560,.530],[s*.070,.700,.500]],.005,0x131415,rubber,10,5)
    }
  });
  // Fender: one smooth crown that hugs the tire, on a dark bridge.
  const arc=[],k=[4,8,16][level];
  for(let i=0;i<=k;i++){
    const t=i/k,a=.86+1.95*t,taper=Math.sin(Math.PI*Math.min(1,.18+t*1.05))**.5,q=.322+.012*Math.sin(Math.PI*t),w=.046+.034*taper;
    const drop=.020+.040*taper,at=(d,r)=>[d,front.y+r*Math.sin(a),front.z+r*Math.cos(a)];
    arc.push([at(0,q+.006),at(w*.55,q+.001),at(w*.92,q-.016),at(w,q-drop)])
  }
  shell(m,...net(whole(arc),level>1?2:1,1),red,paint,{crease:.9,about:[0,front.y,front.z]});
  both(s=>solid(m,[[.690,.560],[.655,.600],[.560,.575],[.590,.490],[.625,.440],[.655,.440],[.672,.490]],s*.082,s*.092,0x232427,plastic,{bevel:cut(.003)}))
}
// One batch for all solid parts and one for the see-through screen.
const reach=new T.Sphere(new T.Vector3(0,.75,-.08),1.32);
export function machine(level=2){
  const m=new Shape();
  m.on(joints.body,()=>{bodywork(m,level);engine(m,level);mirrors(m,level);clocks(m,level);forks(m,level)});
  m.on(joints.front,()=>wheel(m,front,level));
  m.on(joints.rear,()=>wheel(m,rear,level));
  m.on(joints.body,()=>stand(m,level));
  const g=m.build();g.boundingSphere=reach.clone();return g
}
export function glazing(level=2){
  const m=new Shape();
  m.on(joints.body,()=>screen(m,level));
  const g=m.build();g.boundingSphere=reach.clone();return g
}
// A full-face helmet around the head joint and its clear shield. They belong
// to the rider, so the machine alone can be shown without them.
const helm=[[-.104,.040,-.030],[-.088,.082,-.012],[-.055,.108,.002],[-.010,.124,.010],[.045,.131,.012],[.105,.132,.008],[.158,.123,.002],[.206,.096,-.006],[.236,.056,-.012],[.248,.012,-.014]];
export function helmet(level=2){
  const m=new Shape(),n=[10,16,30][level],rows=level?helm:helm.filter((_,i)=>i%2);
  // Longer front to back than across, with a chin bar that juts forward.
  const at=(y,r,z,a)=>{
    const f=Math.max(0,Math.cos(a)),chin=Math.exp(-(((y+.045)/.05)**2));
    return [r*.985*Math.sin(a),y+.012*chin*f,z+.012+r*Math.cos(a)*(Math.cos(a)>0?1.16+.20*chin*f:1.27)]
  };
  const points=[],faces=[];
  for(const [y,r,z] of rows)for(let i=0;i<n;i++)points.push(at(y,r,z,i*TAU/n));
  for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){const k=(i+1)%n;faces.push([(j-1)*n+i,(j-1)*n+k,j*n+k,j*n+i])}
  faces.push(Array.from({length:n},(_,i)=>(rows.length-1)*n+i));
  m.on(joints.head,()=>shell(m,points,faces,0xffffff,crown,{crease:1.3,about:[0,.06,.01]}));
  return m.build()
}
export function shield(level=2){
  const m=new Shape(),n=level>1?14:7,points=[],faces=[],rows=[[.028,.1335],[.060,.137],[.100,.1375],[.142,.131]];
  for(const [y,r] of rows)for(let i=0;i<=n;i++){const a=(i/n-.5)*2.5;points.push([r*.995*Math.sin(a),y,.021+r*1.175*Math.cos(a)])}
  for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){const a=(j-1)*(n+1)+i,b=a+n+1;faces.push([a,a+1,b+1,b])}
  m.on(joints.head,()=>shell(m,points,faces,0xdfe8ec,clear,{crease:2,about:[0,.06,0],uv:(p,i)=>[(i%(n+1))/n,Math.floor(i/(n+1))/3]}));
  return m.build()
}
