// What people do in a gym, a pool or on a rink. Each move is a function of
// its own time only, so a picture or a pause holds it. Every pose is solved
// from contacts: soles on the floor, belt or pedals, hands on the bar or ball.
// Rig meters: x toward the wearer's left, y up, z ahead.
import {Euler,Matrix4,Quaternion,Vector3} from 'three';
import {clamp,mix,PI,TAU} from './geo.js';
import {attend} from './life-attention.js';
import {animateStudent,reachTarget,shoulderPoint} from './people.js';
import {Stride,strideLength} from './room-stride.js';

// Where the machines must be, in meters from the floor under `at` and ahead
// of it. Buildings model their equipment around these points.
export const FIT={
  treadmill:{deck:.17},
  bike:{seat:1,crank:{y:.33,z:.03,r:.17},bar:{x:.25,y:1.19,z:.42}},
  // The head lies away from where the person faces. Uprights stand at z -.72.
  bench:{top:.45,pad:[-.95,.28],bar:{low:.79,high:1.16,z:-.33}},
  mat:{top:.015},
  // Pedals ride on links from a crank ahead to a rail behind.
  elliptical:{x:.2,crank:{y:.45,z:.81,r:.19},rail:.17,link:1.46,pole:{x:.28,y:.62,z:.71,long:1.0,lean:-.3}},
  // Seat and handle move. The feet rest on plates at z .5.
  rower:{seat:.48,plate:{y:.36,z:.46,tip:.84},chain:{y:.66,z:.9}},
  // Treads of an endless stair: one top, and the way to the next one up.
  stepper:{y:.615,z:.18,rise:.2,go:.25,rail:{x:.38,y:1.44,z:.3}},
  hoop:{ahead:4.3,height:3.05}
};
export const BLADE=.07,BALL=.12;

const V=Vector3,M=Matrix4,UPPER=.31,FORE=.279,THIGH=.459,SHIN=.447;
const sides=[['l',-1],['r',1]];
const euler=new Euler(),spin=new M(),q=new Quaternion();
const ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const up=(a,b,t)=>ease((t-a)/(b-a));
const v=(x,y,z)=>new V(x,y,z);

// Hips and chest. `tip` is the share of the lean that the pelvis takes too.
function torso(a,x,y,z,pitch,yaw=0,roll=0,tip=.3){
  const m=a.matrices;
  m.body.makeRotationFromEuler(euler.set(pitch,yaw,roll,'YXZ')).setPosition(x,y,z);
  a.hips=(a.pelvis??=new M()).makeRotationFromEuler(euler.set(pitch*tip,yaw*Math.max(.5,tip),roll*Math.max(.5,tip),'YXZ')).setPosition(x,y,z)
}
function head(a,pitch,yaw=0,roll=0){
  const mood=a.u.motion.value.w*.12;
  a.matrices.head.makeRotationFromEuler(euler.set(pitch,yaw+mood,roll,'YXZ')).setPosition(shoulderPoint(a,0,a.style,a.u.motion.value.y))
}
function leg(a,i,ankle,pitch=0,yaw=0,swivel=0){
  const m=a.matrices,[s,side]=sides[i],hip=v(side*.088,0,0).applyMatrix4(a.hips);
  // Lower the hips a little before a leg would have to stretch.
  m[s+'shoe'].makeRotationFromEuler(euler.set(pitch,yaw,0,'YXZ')).setPosition(ankle);
  reachTarget(m[s+'thigh'],m[s+'shin'],hip,ankle,THIGH,SHIN,1,swivel)
}
// The sole keeps its contact point while the shoe tips about it.
function onSole(x,y,z,pitch,ball=.1){
  const c=Math.cos(pitch),s=Math.sin(pitch);
  return v(x,y+.082*c+ball*s,z+.082*s-ball*c)
}
// Fingers along `f`, the palm facing `p`.
function palm(side,f,p){
  f=f.clone().normalize();
  const x=p.clone().multiplyScalar(-side).addScaledVector(f,side*p.dot(f)).normalize();
  return new M().makeBasis(x,f,v(0,0,0).crossVectors(x,f))
}
const column=(m,i)=>v(0,0,0).setFromMatrixColumn(m,i);
// A wrist whose closed hand holds something at `at`, `r` in front of the palm.
const holding=(hand,side,at,r=.03,along=.07)=>at.clone().addScaledVector(column(hand,1),-along).addScaledVector(column(hand,0),side*r);
function arm(a,i,wrist,pole,hand,share=.5){
  const m=a.matrices,[s,side]=sides[i],A=shoulderPoint(a,side,a.style,a.u.motion.value.y);
  const d=wrist.clone().sub(A),len=clamp(d.length(),.09,UPPER+FORE-.003);d.normalize();
  const c=(UPPER*UPPER-FORE*FORE+len*len)/(2*len),h=Math.sqrt(Math.max(0,UPPER*UPPER-c*c));
  const out=pole.clone().addScaledVector(d,-pole.dot(d)).normalize();
  const elbow=A.clone().addScaledVector(d,c).addScaledVector(out,h),end=A.clone().addScaledVector(d,len);
  const bone=(o,from,to)=>{
    const y=to.clone().sub(from).normalize(),z=out.clone().addScaledVector(y,-out.dot(y)).normalize();
    o.makeBasis(v(0,0,0).crossVectors(y,z),y,z).setPosition(from)
  };
  bone(m[s+'arm'],A,elbow);bone(m[s+'fore'],elbow,end);
  const fore=m[s+'fore'],key=m[i?'rear':'front'];
  if(!hand){key.copy(fore).multiply(spin.makeRotationY(side*.2));return}
  key.copy(hand);
  // The forearm takes part of the turn of the wrist.
  const z=column(fore,2),y=column(fore,1),t=column(hand,2).addScaledVector(y,-column(hand,2).dot(y));
  if(t.lengthSq()>.04){
    const turn=Math.atan2(v(0,0,0).crossVectors(z,t).dot(y),z.dot(t));
    fore.multiply(spin.makeRotationY(clamp(turn,-2.4,2.4)*share))
  }
}
const fist=(a,l,r=l)=>{const g=a.visitor?.shader.uniforms.grasp.value;if(g){g.x=l;g.y=r}};

// The standing crowd pose, for feet and balance before anything else.
function stand(a,e,w,t){
  a.hips=null;e.travel=e.agent.start+t;
  animateStudent(a,e,w,t)
}

/** `run` is the distance covered, `speed` the pace right now and `at` where
 * the line lies some meters on, seen from here. */
export function gait(a,e,w,t,{run,speed,jog,pace=speed,shift=0,at}){
  stand(a,e,w,t);
  const s=e.stride??=new Stride(),go=clamp(speed/1.1);
  s.run=jog?.78*ease((speed-1.2)/1.1):0;s.speed=Math.max(.5,speed);s.weight=ease(go);s.z=1;s.x=s.yaw=0;
  const cycle=run/strideLength(pace,jog?.78:0)+shift;
  s.phase=cycle-Math.floor(cycle);
  a.striding=true;
  const closed=s.pose(a,e,w,.25);
  if(at)turnFeet(a,s,at);
  fist(a,closed)
}
// In a bend the body turns over a foot that stands still. Find where the line
// was halfway through this step, and where it will be in the next.
function turnFeet(a,s,at){
  const {duty,centre,width}=s.g,length=strideLength(s.speed,s.run),m=a.matrices;
  for(let i=0;i<2;i++){
    const [k,side]=sides[i],f=(s.phase+i*.5)%1;
    const plant=n=>{
      const along=(duty*.5-f+n)*length,q=at(along),c=Math.cos(q.turn),b=Math.sin(q.turn);
      return [q.x+side*width*c+centre*b-side*width,q.z-side*width*b+centre*c-centre-along,q.turn]
    };
    let p=plant(0);
    if(f>duty){const n=plant(1),u=ease((f-duty)/(1-duty));p=p.map((x,j)=>mix(x,n[j],u))}
    if(Math.abs(p[0])+Math.abs(p[1])+Math.abs(p[2])<.002)continue;
    const shoe=m[k+'shoe'],hip=column(m[k+'thigh'],3),ankle=column(shoe,3).add(v(p[0]*s.weight,0,p[1]*s.weight));
    const d=ankle.clone().sub(hip),flat=Math.hypot(d.x,d.z),most=Math.sqrt(Math.max(.01,.903**2-d.y*d.y));
    if(flat>most){ankle.x=hip.x+d.x*most/flat;ankle.z=hip.z+d.z*most/flat}
    shoe.setPosition(0,0,0).premultiply(spin.makeRotationY(p[2]*s.weight)).setPosition(ankle);
    reachTarget(m[k+'thigh'],m[k+'shin'],hip,ankle,THIGH,SHIN,1,-side*.06+p[2]*.5)
  }
}

function treadmill(a,e,w,t,o){
  const speed=o.calm?1.15:o.speed??2.8;
  gait(a,e,w,t,{run:(t+o.seed*.37)*speed,speed,jog:speed>1.9})
}

function bike(a,e,w,t,o){
  const {crank:C,bar}=FIT.bike,rate=(o.calm?.55:1.28)*(o.pace??1),c=(t*rate+o.seed*.31)*TAU;
  torso(a,.012*Math.sin(c),FIT.bike.seat+.095,-.2,.56+.012*Math.sin(2*c)+.01*a.u.motion.value.y,.02*Math.cos(c),.02*Math.sin(c),.55);
  head(a,.16+.03*Math.sin(t*.5+o.seed),.1*Math.sin(t*.31+o.seed));
  for(let i=0;i<2;i++){
    const side=sides[i][1],b=c+(i?PI:0);
    // Toes dip a little as the pedal comes up behind.
    const tip=.14-.17*Math.cos(b-.5);
    leg(a,i,onSole(side*.115,C.y+C.r*Math.sin(b)+.014,C.z+C.r*Math.cos(b),tip),tip);
    const hand=palm(side,v(side*.12,-.12,1),v(0,-1,-.15));
    arm(a,i,holding(hand,side,v(side*bar.x,bar.y,bar.z)),v(side*.5,-1,-.2),hand)
  }
  fist(a,.8);
  e.turn=c
}

/** Where one link of an elliptical is when its crank stands at `c`. */
export function glide(c){
  const {crank:C,rail,link}=FIT.elliptical,y=C.y+C.r*Math.sin(c),z=C.z+C.r*Math.cos(c),slope=Math.asin((y-rail)/link);
  return {y,z,slope,pedal:[y-link*.5*Math.sin(slope)+.045,z-link*.5*Math.cos(slope)],pole:FIT.elliptical.pole.lean-.17*Math.cos(c)}
}
function elliptical(a,e,w,t,o){
  const c=-(t*(o.calm?.5:1.05)*(o.pace??1)+o.seed*.37)*TAU,P=FIT.elliptical.pole;
  torso(a,.015*Math.sin(c),1.18+.012*Math.cos(2*c),-.03,.1+.01*a.u.motion.value.y,.07*Math.cos(c),.02*Math.sin(c),.5);
  head(a,.04,.12*Math.sin(t*.37+o.seed)-.05*Math.cos(c));
  e.links=[];
  for(let i=0;i<2;i++){
    const side=sides[i][1],g=glide(c+(i?PI:0)),k=g.slope;
    // Heels come up a little as a pedal moves back.
    const tip=-k+.1*Math.max(0,-Math.cos(c+(i?PI:0)));
    leg(a,i,onSole(side*(FIT.elliptical.x-.035),g.pedal[0]+.012,g.pedal[1]+.09,tip),tip,side*.03);
    const grip=v(side*(P.x-.01),P.y+.82*Math.cos(g.pole),P.z+.82*Math.sin(g.pole)),hand=palm(side,v(-side*.35,.25,1),v(-side,0,-.2));
    arm(a,i,holding(hand,side,grip),v(side*.5,-1,-.35),hand);
    e.links.push(g)
  }
  fist(a,.85)
}

// Legs, back, arms, and the other way round. The seat slides on its rail.
function row(a,e,w,t,o){
  const T=2.5*(o.calm?1.7:1)/(o.pace??1),k=((t+o.seed*.77)%T)/T,F=FIT.rower;
  const legs=up(0,.26,k)*(1-up(.62,1,k)),back=up(.14,.36,k)*(1-up(.5,.76,k)),pull=up(.24,.4,k)*(1-up(.44,.58,k));
  const z=mix(.03,-.37,legs),lean=mix(.46,-.26,back);
  torso(a,0,F.seat+.1,z,lean,0,0,.55);head(a,mix(.12,-.02,back));
  const S=shoulderPoint(a,1,a.style,0),grip=v(0,mix(.78,.86,back),mix(Math.min(.66,S.z+.5),z+.19,pull));
  for(let i=0;i<2;i++){
    const side=sides[i][1];
    leg(a,i,v(side*.12,F.plate.y,F.plate.z),-F.plate.tip+.25*(1-legs),side*.08,-side*.12);
    const hand=palm(side,v(0,.1,1),v(0,-1,.1));
    arm(a,i,holding(hand,side,grip.clone().add(v(side*.17,0,0))),v(side*.35,-1,-.3),hand)
  }
  e.grip=grip;e.seat=z;fist(a,.88)
}

// Each foot rides a tread down, then steps up to the next but one.
function step(a,e,w,t,o){
  const c=(t*(o.calm?.5:1.15)*(o.pace??1)+o.seed*.41)/2,F=FIT.stepper,stay=.62;
  torso(a,.03*Math.sin(c*TAU),1.315+.012*Math.cos(2*c*TAU),-.02,.16,.05*Math.cos(c*TAU),.03*Math.sin(c*TAU),.5);
  head(a,.1,.12*Math.sin(t*.33+o.seed));
  for(let i=0;i<2;i++){
    const side=sides[i][1],f=((c+(i?.5:0))%1+1)%1,u=ease((f-stay)/(1-stay)),down=f<stay?f*2:mix(stay*2,0,u),lift=f<stay?0:.13*Math.sin(PI*u);
    const tip=f<stay?.35*up(stay-.2,stay,f):.35*(1-up(0,.6,u));
    leg(a,i,onSole(side*.11,F.y-F.rise*down+lift,F.z+.03-F.go*down-.04*Math.sin(PI*u)*(f>stay),tip),tip,side*.04);
    const hand=palm(side,v(-side*.1,.15,1),v(0,-1,-.1));
    arm(a,i,holding(hand,side,v(side*F.rail.x,F.rail.y,F.rail.z)),v(side*.8,-1,-.4),hand)
  }
  e.tread=(c*2)%1;fist(a,.7)
}

// On a bench or a row of seats: `h` is the height of the seat.
function sit(a,e,w,t,o){
  const h=o.h??.45,lean=.1+.16*(.5+.5*Math.sin(o.seed*5));
  torso(a,0,h+.1,-.06,lean+.01*a.u.motion.value.y,.1*Math.sin(o.seed*3),0,.35);head(a,.02,.3*Math.sin(t*.23+o.seed*2));
  for(let i=0;i<2;i++){
    const side=sides[i][1];
    leg(a,i,v(side*.14,.083-(o.drop??0),.36+.05*Math.sin(o.seed*9+i*2)),0,side*.16,-side*.1);
    arm(a,i,v(side*.13,h+.17,.25-.04*i),v(side*.8,-.5,-.6),palm(side,v(-side*.35,-.15,1),v(0,-1,-.1)))
  }
  fist(a,.3)
}

// Three ways to lift. The bar or the dumbbells follow the same points.
function lift(a,e,w,t,o){
  const move=o.move??'squat',T=({squat:4.2,press:3.6,curl:3.4})[move]*(o.calm?1.6:1),k=((t+o.seed*.71)%T)/T;
  const breath=a.u.motion.value.y;
  if(move==='squat'){
    const d=up(.08,.44,k)*(1-up(.5,.8,k)),pitch=.1+.6*d;
    const hipY=mix(.962,.56,d),hipZ=mix(-.02,-.27,d);
    torso(a,0,hipY,hipZ,pitch,0,0,.75);
    // Eyes stay ahead.
    head(a,.06+.12*d);
    const bar=v(0,.475,-.135).applyMatrix4(a.matrices.body),back=column(a.matrices.body,1);
    for(let i=0;i<2;i++){
      const side=sides[i][1];
      leg(a,i,v(side*.2,.083,0),0,side*.42,-side*.38*(.3+.7*d));
      const hand=palm(side,back.clone().add(v(0,0,-.35)),v(0,.1,1));
      arm(a,i,holding(hand,side,bar.clone().add(v(side*.37,0,0))),v(side*.25,-1,-.55),hand,.35)
    }
    e.bar=bar;fist(a,.9);return
  }
  if(move==='press'){
    const p=up(.1,.38,k)*(1-up(.52,.84,k));
    torso(a,0,.972,-.005,-.04-.05*Math.sin(p*PI),0,0,.3);head(a,-.03-.1*Math.sin(p*PI));
    const bar=v(0,mix(1.5,2.07,p),mix(.17,.045,p));
    for(let i=0;i<2;i++){
      const side=sides[i][1];
      leg(a,i,v(side*.16,.083,.01),0,side*.2,-side*.1);
      const hand=palm(side,v(0,.92,-.4),v(0,.4,.92));
      arm(a,i,holding(hand,side,bar.clone().add(v(side*.3,0,0))),v(side*mix(.25,1,p),mix(-1,-.2,p),mix(.35,.1,p)),hand)
    }
    e.bar=bar;fist(a,.9);return
  }
  torso(a,0,.975,-.005,.02+.01*breath);head(a,.07,.1*Math.sin(t*.4+o.seed));
  e.bells=[];
  for(let i=0;i<2;i++){
    const side=sides[i][1],c=(k+(i?.5:0))%1,p=up(.02,.2,c)*(1-up(.26,.48,c)),g=mix(-.12,2.25,p);
    leg(a,i,v(side*.13,.083,.02),0,side*.18);
    const S=shoulderPoint(a,side,a.style,breath),elbow=S.clone().add(v(side*.07,-.3,.02+.05*p));
    const f=v(side*.03,-Math.cos(g),Math.sin(g));
    const wrist=elbow.clone().addScaledVector(f.clone().normalize(),FORE);
    // Palms face ahead and up.
    const hand=palm(side,f,v(-side*.25*(1-p),Math.sin(g),Math.cos(g)));
    arm(a,i,wrist,v(side*.15,-.2,-1),hand);
    e.bells.push(wrist.clone().addScaledVector(column(hand,1),.07).addScaledVector(column(hand,0),-side*.03))
  }
  fist(a,.92)
}

function bench(a,e,w,t,o){
  const {top,bar:B}=FIT.bench,T=3.5*(o.calm?1.6:1),k=((t+o.seed*.53)%T)/T;
  // Lower slowly, press faster, pause with straight arms.
  const p=1-up(.06,.46,k)*(1-up(.52,.8,k));
  torso(a,0,top+.125,0,-PI/2+.05,0,0,1);head(a,-PI/2+.16);
  const bar=v(0,mix(B.low,B.high,p),mix(B.z,B.z-.14,p));
  for(let i=0;i<2;i++){
    const side=sides[i][1];
    leg(a,i,v(side*.25,.083,.47),0,side*.3,-side*.3);
    const hand=palm(side,v(0,.93,-.36),v(0,.36,.93));
    arm(a,i,holding(hand,side,bar.clone().add(v(side*.4,0,0))),v(side,-.45,.3),hand)
  }
  e.bar=bar;fist(a,.92)
}

// Seated on a mat: reach for the toes, hold, sit up again.
function stretch(a,e,w,t,o){
  const T=10,k=((t+o.seed*.9)%T)/T,d=up(.12,.38,k)*(1-up(.7,.92,k)),y=FIT.mat.top;
  const pulse=.012*Math.sin(t*1.9);
  torso(a,0,y+.118,0,mix(.06,.86,d)+pulse,0,0,.45);head(a,mix(.08,.62,d),.12*(1-d)*Math.sin(t*.5+o.seed));
  for(let i=0;i<2;i++){
    const side=sides[i][1];
    // Heels rest on the mat with the toes up.
    leg(a,i,v(side*.1,y+.075,.886),-PI/2+.12,side*.12);
    const along=mix(.5,.79,d),hand=palm(side,v(side*.06,-.12-.14*d,1),v(-side*.25,-1,0));
    arm(a,i,v(side*mix(.15,.13,d),y+mix(.225,.205,d),along-.02),v(side,.25,-.4),hand)
  }
  fist(a,.22)
}

// A jump shot: dribble, gather, rise, release, and the ball comes back.
const G=9.81,FREE=2.35,SET=3.02,RELEASE=3.42;
const leap=k=>{const s=clamp((k-SET)/.52);return .96*s*(1-s)};
function shotPlan(ahead=FIT.hoop.ahead,height=FIT.hoop.height){
  const hand=v(-.05,2.1,.31),from=hand.clone().add(v(0,leap(RELEASE),0)),F=.72+.075*ahead,drop=.56,hops=[.8,.56,.41];
  return {ahead,height,hand,from,F,drop,hops,T:RELEASE+F+drop+hops[0]+hops[1]+hops[2]}
}
const HOLD=v(-.03,1.03,.36);
function ballAt(p,k,dribbles){
  if(k<FREE){
    const n=k-.25;if(n<0||!dribbles)return HOLD.clone();
    const beat=(FREE-.25)/3,c=n/beat,u=c-Math.floor(c),s=1-Math.abs(2*u-1);
    // Move out to the side for the first bounce, back in on the last.
    const side=up(0,.5,c)*(1-up(2.5,3,c)),top=mix(HOLD.y,.86,side);
    return v(mix(HOLD.x,-.34,side),BALL+(top-BALL)*(1-s*s),mix(HOLD.z,.33,side))
  }
  if(k<RELEASE){
    const dip=v(-.06,.9,.33),set=v(-.1,1.74,.24);
    if(k<FREE+.3)return HOLD.clone().lerp(dip,up(FREE,FREE+.3,k));
    if(k<SET+.12)return dip.lerp(set,up(FREE+.3,SET+.12,k));
    return set.lerp(p.hand,((k-SET-.12)/(RELEASE-SET-.12))**1.5)
  }
  let n=k-RELEASE;
  if(n<p.F){
    const u=n/p.F,vy=(p.height-p.from.y+.5*G*p.F*p.F)/p.F;
    return v(p.from.x*(1-u),p.from.y+vy*n-.5*G*n*n,mix(p.from.z,p.ahead,u))
  }
  n-=p.F;
  if(n<p.drop){
    // The net takes the speed out of it.
    const u=n/p.drop,v0=(p.height-BALL)/p.drop-.5*G*p.drop;
    return v(0,p.height-v0*n-.5*G*n*n,p.ahead+.05*u)
  }
  n-=p.drop;
  const all=p.hops[0]+p.hops[1]+p.hops[2],z=mix(p.ahead+.05,HOLD.z,n/all),x=HOLD.x*n/all;
  let h=n;
  for(const t of p.hops.slice(0,2)){if(h<t)return v(x,BALL+.5*G*h*(t-h),z);h-=t}
  const t=p.hops[2],vy=(HOLD.y-BALL+.5*G*t*t)/t;
  return v(x,BALL+vy*h-.5*G*h*h,z)
}
function shoot(a,e,w,t,o){
  const p=e.plan??=shotPlan(o.ahead,o.height),k=(t+o.seed*1.37)%p.T;
  // Shooters lift off just before the release.
  const s=clamp((k-SET)/.52),air=o.calm?0:leap(k);
  const crouch=up(FREE,FREE+.35,k)*(1-up(FREE+.4,SET+.05,k)),land=up(SET+.48,SET+.56,k)*(1-up(SET+.6,SET+1,k));
  const low=clamp(.35*(1-up(FREE+.4,SET,k))+crouch+.8*land);
  const ball=ballAt(p,k,!o.calm),held=k<.25||k>=FREE&&k<RELEASE||o.calm&&k<RELEASE;
  if(k>SET&&k<RELEASE)ball.y+=air;
  const watch=up(SET-.2,SET,k)*(1-up(p.T-1,p.T-.3,k));
  torso(a,0,mix(.965,.83,low)+air,-.02-.1*low,.08+.3*low-.1*watch,-.08,0,.4);
  const point=Math.sin(PI*clamp(s*1.15));
  for(let i=0;i<2;i++){
    const side=sides[i][1],tip=(o.calm?0:.75)*point;
    const foot=onSole(side*.16,0,i?.02:.13,tip*(air>.01?1:clamp(air*40)),.13);foot.y+=air;
    leg(a,i,foot,tip*(air>.01?1:clamp(air*40)),side*.12,-side*.08)
  }
  const neck=shoulderPoint(a,0,a.style,0),to=ball.clone().sub(neck.add(v(0,.13,0)));
  const look=clamp(-Math.atan2(to.y,Math.hypot(to.x,to.z)),-.6,.5);
  // Look at the rim to aim, then follow the ball.
  const aim=-Math.atan2(p.height-1.75,p.ahead);
  head(a,mix(look*.75,aim,up(FREE+.2,FREE+.5,k)*(1-up(RELEASE+.1,RELEASE+.4,k))),clamp(.5*Math.atan2(to.x,Math.abs(to.z)+.3),-.5,.5));
  // Hand on the ball: `n` points from its center to the palm.
  const on=(i,n,f)=>{
    const side=sides[i][1];n.normalize();
    const hand=palm(side,f.addScaledVector(n,-f.dot(n)),n.clone().negate());
    return {hand,wrist:ball.clone().addScaledVector(n,BALL+.022).addScaledVector(column(hand,1),-.075)}
  };
  const rest=i=>{
    const side=sides[i][1];
    return {hand:palm(side,v(-side*.1,.25,1),v(-side,.15,0)),wrist:v(side*.2,1.0,.24)}
  };
  const blend=(A,B,n)=>{
    if(n<=0)return A;if(n>=1)return B;
    q.setFromRotationMatrix(A.hand).slerp(new Quaternion().setFromRotationMatrix(B.hand),n);
    return {hand:new M().makeRotationFromQuaternion(q),wrist:A.wrist.clone().lerp(B.wrist,n)}
  };
  const lift=up(FREE+.32,SET+.1,k);
  const shotHand=n=>on(0,v(-.75,-.3,-.62).lerp(v(-.02,-.6,-.8),n),v(.1,.75,.65).lerp(v(0,.8,-.6),n));
  const guideHand=n=>on(1,v(.95,-.1,-.3).lerp(v(.98,-.1,.05),n),v(0,.6,.8).lerp(v(0,.95,.1),n));
  let R,L;
  if(held){
    R=shotHand(lift);L=guideHand(lift)
  }else if(k<FREE){
    // The palm rides down with the ball, then waits for it.
    const real=ball.y,top=.86;ball.y=Math.max(real,top-.2);
    const D=on(0,v(-.05,1,-.12),v(.12,-.1,1));ball.y=real;
    const H=shotHand(0),G2=guideHand(0);
    const go=up(.25,.5,k)*(1-up(FREE-.24,FREE,k));
    R=blend(H,D,go);L=blend(G2,rest(1),go)
  }else{
    // Hold the follow-through, then get ready for the rebound.
    const n=k-RELEASE,done=up(.55,1.1,n),reach=up(p.T-RELEASE-.35,p.T-RELEASE,n);
    const b=ball.clone(),flop=up(0,.2,n),g=mix(2.214,.2,flop);
    ball.copy(p.hand);ball.y+=air;
    const R0=shotHand(1),L0=guideHand(1);
    R0.hand=palm(-1,v(0,Math.sin(g),Math.cos(g)),v(0,-Math.cos(g),Math.sin(g)));
    R0.wrist.add(v(0,.02,.07).multiplyScalar(flop));L0.wrist.y-=.22*up(.05,.45,n);
    R=blend(R0,rest(0),done);L=blend(L0,rest(1),done);
    ball.copy(HOLD);
    R=blend(R,shotHand(0),reach);L=blend(L,guideHand(0),reach);
    ball.copy(b)
  }
  const high=up(FREE+.4,SET,k)*(1-up(RELEASE+.5,RELEASE+1,k));
  arm(a,0,R.wrist,v(-.45,-1,-.55).lerp(v(-.35,-.4,1),high),R.hand);
  arm(a,1,L.wrist,v(.6,-1,-.4).lerp(v(.8,-.3,.6),high),L.hand);
  fist(a,.3,.16);
  e.ball=ball;e.held=held;e.air=air
}

// Front crawl at the surface. `run` is the distance covered.
function swim(a,e,w,t,{run=0,calm}){
  const c=run/2.1*TAU,roll=.48*Math.sin(c);
  // The water hides all but the shoulders, the head and the arm in the air.
  torso(a,0,-.1,0,PI/2-.07,0,0,1);
  const turn=new M().makeRotationZ(-roll),low=new M().makeRotationZ(-roll*.45),place=(m,r)=>{const p=column(m,3);m.setPosition(0,0,0).premultiply(r).setPosition(p)};
  place(a.matrices.body,turn);place(a.hips,low);
  // Breathe to the right, every other stroke.
  const air=up(.5,.9,Math.cos(c*.5-.9)),neck=shoulderPoint(a,0,a.style,0);
  a.matrices.head.makeRotationFromEuler(euler.set(PI/2-.42,0,0)).premultiply(spin.makeRotationZ(-roll*.25-1.15*air)).setPosition(neck);
  const kick=c*3;
  for(let i=0;i<2;i++){
    const side=sides[i][1],s=side*Math.sin(kick);
    leg(a,i,v(side*.085,-.14+.1*s,-.86),PI/2+.95+.2*side*Math.cos(kick),0);
    // 0 is the hand entering ahead. Pull under the body, lift out at the hip.
    const f=((c/TAU+(i?.5:0))%1+1)%1,S=shoulderPoint(a,side,a.style,0);
    const keys=[[0,.0,-.02,.55],[.14,.02,-.1,.57],[.3,-.01,-.44,.3],[.45,-.06,-.46,-.08],[.6,.1,-.1,-.48],[.72,.25,.02,-.28],[.86,.26,.06,.17],[1,.0,-.02,.55]];
    let n=1;while(keys[n][0]<f)n++;
    const A=keys[n-1],B=keys[n],P=keys[Math.max(0,n-2)],N=keys[Math.min(7,n+1)],u=(f-A[0])/(B[0]-A[0]);
    const at=j=>{const m0=(B[j]-P[j])*.5,m1=(N[j]-A[j])*.5,x=u*u,y=x*u;return (2*y-3*x+1)*A[j]+(y-2*x+u)*m0+(3*x-2*y)*B[j]+(y-x)*m1};
    const wrist=S.clone().add(v(side*at(1),at(2),at(3)));
    const over=up(.55,.7,f)*(1-up(.9,1,f)),dir=wrist.clone().sub(S).normalize();
    const hand=palm(side,v(0,mix(-.25,-.55,over),1).lerp(v(0,-1,-.1),up(.15,.3,f)*(1-up(.55,.7,f))),v(0,-.6,-1).lerp(v(0,-.7,-.3),over));
    arm(a,i,wrist,v(side*mix(.9,.3,over),mix(.35,1.2,over),mix(.1,-.1,over)).addScaledVector(dir,.01),hand)
  }
  fist(a,.1);
  e.foam=c
}

// Push and glide, one skate after the other. `run` is the distance covered.
function skate(a,e,w,t,{run=0,speed=3,pace=3}){
  const go=clamp(speed/1.2),c=((run/(1.9*pace+.9)+.07)%1+1)%1,sway=-Math.cos(c*TAU-.62);
  const y=.083+BLADE,deep=mix(.95,.86,go)+BLADE-.012*Math.cos(2*TAU*c);
  torso(a,.085*sway*go,deep,-.05*go,mix(.07,.44,go),-.13*go*Math.sin(c*TAU-.3),.07*go*sway,.55);
  head(a,mix(.08,.12,go),.05*Math.sin(t*.6));
  const keys=[[0,.07,.1,0],[.3,.07,.05,0],[.44,.16,-.02,0],[.58,.4,-.3,0],[.7,.39,-.44,.12],[.86,.16,-.24,.09],[1,.07,.1,0]];
  for(let i=0;i<2;i++){
    const side=sides[i][1],f=(c+(i?.5:0))%1;let n=1;while(keys[n][0]<f)n++;
    const A=keys[n-1],B=keys[n],u=ease((f-A[0])/(B[0]-A[0])),at=j=>mix(A[j],B[j],u);
    const push=up(.32,.5,f)*(1-up(.72,.96,f)),off=up(.58,.7,f)*(1-up(.84,1,f));
    leg(a,i,v(side*mix(.11,at(1),go),y+at(3)*go,mix(0,at(2),go)),.42*off*go,side*(.1+.62*push*go),-side*.25*push*go);
    // Arms swing across against the legs.
    const s=side*Math.sin(c*TAU-.3)*go,S=shoulderPoint(a,side,a.style,0);
    arm(a,i,S.clone().add(v(side*(.15-.06*s),-.45+.05*Math.abs(s),.13+.25*s)),v(side*.55,-.2,-1))
  }
  fist(a,.5)
}

// Left, right, and a breath, at a bag .75 m ahead. The back heel turns in.
function punch(a,e,w,t,o){
  const T=2.3*(o.calm?1.8:1),k=((t+o.seed*.61)%T)/T,hit=(n,l=.13)=>Math.sin(PI*clamp((k-n)/l))**2;
  const jab=hit(.06)+hit(.36),cross=hit(.19,.15),sway=Math.sin(k*TAU*2);
  torso(a,.02*sway,.925+.012*sway,.02+.05*cross,.14+.06*(jab+cross),-.42+.3*jab*-.3+.62*cross,0,.3);
  head(a,.1,.3-.4*cross);
  leg(a,1,v(.13,.083,.2),0,.15,0);leg(a,0,onSole(-.15,0,-.24,.35+.25*cross,.1),.35+.25*cross,-.55+.35*cross,0);
  for(let i=0;i<2;i++){
    const side=sides[i][1],go=i?jab:cross,S=shoulderPoint(a,side,a.style,0);
    const guard=v(side*.1,1.38,S.z+.24),out=v(side*.03,1.33,Math.min(.5,S.z+.56)),p=guard.lerp(out,go);
    arm(a,i,p,v(side*.5,-1,-.1),palm(side,v(0,mix(.75,.05,go),1),v(-side*mix(1,.15,go),-go,0)))
  }
  fist(a,1)
}

// Racquetball: two players side by side take turns. `front` is the way to the
// wall, `other` where the partner stands, seen from here, and `lead` is .5 for
// the one who hits second. Only the first one brings the ball.
const RALLY=3.1,SWING=[[-.5,-.2,1.06,.34,.5,.8,.35,0],[-.2,-.46,1.28,-.2,-.35,.9,-.45,-.75],[-.07,-.5,1.02,-.02,-.8,.45,-.4,-.4],[0,-.44,.86,.26,-.96,-.1,.25,.1],[.09,.05,1.02,.44,.5,.25,.8,.5],[.22,.1,1.2,.34,.7,.7,.1,.45],[.5,-.2,1.06,.34,.5,.8,.35,0]];
function rally(a,e,w,t,o){
  const T=RALLY*(o.calm?1.7:1),k=(t/T+(o.lead??0))%1,p=k>.5?k-1:k;
  let n=1;while(SWING[n][0]<p)n++;
  const A=SWING[n-1],B=SWING[n],u=ease((p-A[0])/(B[0]-A[0])),at=j=>mix(A[j],B[j],u),low=up(-.25,-.03,p)*(1-up(.05,.3,p)),bob=.012*Math.sin(t*9);
  torso(a,-.05*low,.9-.09*low+bob,-.02,.22+.16*low,at(7),0,.3);head(a,.02,-.5*at(7));
  leg(a,0,v(-.2-.12*low,.083,.08+.1*low),0,-.25);leg(a,1,v(.22,.083,-.1),0,.25);
  const wrist=v(at(1),at(2),at(3)),d=v(at(4),at(5),at(6)).normalize(),hand=palm(-1,d.clone().add(v(0,-.2,.5)),v(.2,0,1));
  arm(a,0,wrist,v(-.5,-1,-.3),hand);arm(a,1,v(.3,1.05,.3),v(.7,-1,-.2));fist(a,.95,.3);
  const face=v(0,0,1).addScaledVector(d,-d.z).normalize();
  (e.racquet??=new M()).makeBasis(v(0,0,0).crossVectors(d,face),d,face).setPosition(holding(hand,-1,wrist,-.02,-.05));
  e.pellet=null;
  if(o.lead)return;
  const mine=v(-.85,.72,.42),yours=mine.clone().add(v(o.other[0],0,o.other[1])),[from,to]=k<.5?[mine,yours]:[yours,mine],f=k*2%1,wall=v((from.x+to.x)/2,1.5,o.front-.05);
  const go=.24,bounce=.66,q=(f-go)/(1-go),s=(q-bounce)/(1-bounce);
  e.pellet=f<go?from.clone().lerp(wall,f/go):wall.clone().lerp(to,q);
  if(f>=go)e.pellet.y=q<bounce?mix(wall.y,.035,(q/bounce)**1.7):.035+(to.y-.035)*s+1.5*s*(1-s)
}

// Up a wall .55 m ahead by one hold at a time, to `high` meters. At the top the
// rope takes over: down with both feet off the wall, a rest, and up again.
function climb(a,e,w,t,o){
  const H=o.high??6,pace=o.calm?.11:.22,rise=H/pace,fall=H/1.2,T=rise+fall+9,k=(t+o.seed*7.3)%T;
  const h=k<rise?pace*k:k<rise+2?H:H*clamp(1-(k-rise-2)/fall),hang=up(rise,rise+1.2,k)*(1-up(rise+1.6+fall,rise+2.4+fall,k)),rest=up(rise+1.8+fall,rise+3+fall,k)*(1-up(T-1.5,T,k));
  const c=h/.44,free=Math.max(hang,rest),sway=.05*Math.sin(c*PI)*(1-free);
  torso(a,sway,.925+h-.07*hang,.06-.12*hang,mix(.1,-.14,hang),0,-.07*Math.sin(c*PI)*(1-free),.4);
  head(a,mix(mix(-.45,.2,hang),-.3,rest),.25*Math.sin(t*.4+o.seed)*(1-hang));
  // One limb moves while the other three hold on. 0 and 1 are the feet.
  const at=(i,lag)=>{const q=c+lag,n=Math.floor(q);return .44*(n+up(.72,1,q-n)-lag+.5)};
  for(let i=0;i<2;i++){
    const side=sides[i][1],low=at(i,i?.5:0),top=at(i,i?.25:.75),lift=up(.72,1,(c+(i?.5:0))%1),pull=.16*Math.sin(PI*lift);
    const foot=v(side*.2,Math.max(.083,.1+low-.05),.36-pull).lerp(v(side*.13,Math.max(.083,.2+h),.3),hang).lerp(v(side*.11,.083,0),rest);
    const hip=v(side*.088,0,0).applyMatrix4(a.hips),far=foot.distanceTo(hip),most=(THIGH+SHIN)*.985;
    if(far>most)foot.lerp(hip,1-most/far);
    leg(a,i,foot,mix(-.12,.15,hang)*(1-rest),side*mix(.55,.1,free),side*.25*(1-free));
    const S=shoulderPoint(a,side,a.style,0),go=Math.sin(PI*up(.72,1,(c+(i?.25:.75))%1));
    const hold=v(side*.23,Math.max(S.y+.06,Math.min(S.y+.5,1.68+top-.22)),.47-.1*go),rope=v(side*.04,S.y-.08+.1*i,.27),down=S.clone().add(v(side*.1,-.54,.04));
    const wrist=hold.lerp(rope,hang).lerp(down,rest);
    arm(a,i,wrist,v(side*.8,-1,-.2),palm(side,v(0,mix(1,-1,rest),.15),v(-side*free,0,1-free+.01)))
  }
  fist(a,mix(.75,.15,rest))
}

const acts={climb,punch,rally,treadmill,bike,elliptical,row,step,lift,bench,stretch,shoot,swim,skate,sit};
export const ACTS=['walk','jog','skate','swim','treadmill','bike','elliptical','row','step','lift','bench','stretch','shoot','sit','punch','rally','climb','talk'];

/** Poses one figure at `t`. `o` holds the entry of the plain list. */
export function perform(a,e,w,t,o){
  a.striding=false;e.bar=e.bells=e.ball=null;
  const act=acts[o.act];
  if(act){
    // Blinking, breathing and glances are those of the crowd.
    attend(a,e,t);
    act(a,e,w,t,o)
  }else if(o.act==='walk'||o.act==='jog')gait(a,e,w,t,{...o,jog:o.act==='jog'&&!o.calm});
  else stand(a,e,w,t)
}
