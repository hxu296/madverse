// The view from the motorcycle's seat: dash, bars, mirrors, clear screen, tank
// and gloved hands, drawn over the finished picture like the other cockpits.
//   const seat=new MotorcycleCockpit(light,engine);      // see motorcycle-engine.js
//   seat.wear(id);                                       // sleeves, see characters.js
//   seat.render(renderer,camera,player,dt,photo,reduced);   // every frame
//   seat.raising=1;                                      // there at once
// It reads player.state, speed, turn and distance, and from player.ride the
// lean and look in degrees (right is positive) and the posted limit in mph.
// The machine keeps the axes of motorcycle-shape.js and is turned to face away
// from the camera. Three draws: everything solid, the sleeves, the clear screen.
import * as T from 'three';
import {Shape,block,rod,grips,mirror,plastic,steel} from './motorcycle-shape.js';
import {steering,about,tank,nose,clocks,mirrors,handlebars,screen,dial} from './motorcycle-front.js';
import {livery} from './motorcycle-surface.js';
import {throttleHand} from './cockpit-gloves.js';
import {CharacterLimbs} from './character-limbs.js';
import {clothSwatch,textiles} from './cockpit-fabric.js';
import {Dash} from './motorcycle-dash.js';
import {Engine} from './motorcycle-engine.js';
import {common,material,relief} from './light.js';
import {vec,unit,cross,plus} from './mesh.js';
import {RAD,clamp,mix,wrap} from './geo.js';

const V=T.Vector3,ease=t=>t*t*(3-2*t);
// Millimetres along the grip, up from it and back to the wrist, as on the
// other cockpits. s is 1 for the right hand, on the negative side here.
const [near,far]=grips,centre=plus(near,far).map(v=>v/2);
const along=unit(vec(near,far)),above=unit(plus([0,1,0],along,-along[1])),back=cross(above,along);
export const bar=(s,[u,v,w])=>{
  const p=centre.map((c,i)=>c+(along[i]*u+above[i]*v+back[i]*w)*.001);
  return [-s*p[0],p[1],p[2]]
};
const elbow=[-.29,1.0,-.06],shoulder=[-.28,1.085,-.55],hinge=[.166,1.003,.383];
// The right sleeve of a character starts inside the cuff and ends short of that
// shoulder, out of sight. Each joint with how far it goes along with the bars.
const cuff=s=>bar(s,[0,-14,88]),forearm=unit(vec(cuff(1),elbow));
const sleeve=[[plus(cuff(1),forearm,-.007),1],[elbow,.5],[plus(elbow,vec(elbow,shoulder),.6),0]];
// Fabric keeps the numbers of cockpit-gloves.js. The machine's come after.
const machine=32;

// Solid parts in one mesh. Each vertex knows its surface and how far it goes
// along with the bars, the brake lever and the throttle, one byte each.
export function seatMesh(){
  const m=new Shape(),follow=[],twist=[],levers=[],fingers=[];
  const part=(make,bars=0)=>{
    const from=m.tile.length;make();
    for(let i=from;i<m.tile.length;i++){m.tile[i]+=machine;follow[i]=bars}
  };
  part(()=>{
    tank(m,2);nose(m,2);clocks(m,3);mirrors(m,3);
    // The key, left in its lock.
    block(m,[0,.957,.311],[.007,.030,.026],-.42,0x1a1b1d,plastic,.003);
    rod(m,[0,.940,.317],[0,.951,.313],.0095,0xb9bcbd,steel,12)
  });
  part(()=>{
    handlebars(m,3,levers);
    // Switches within reach of the thumbs, the red one stops the engine.
    dial(m,[.186,1.0125,.3125],[-.25,.35,-1],[[.0085,0],[.0085,.004],[.007,.0055],[0,.0055]],14,0x3a3c41,plastic);
    block(m,[.196,1.0215,.3185],[.018,.009,.010],-.9,0x4a4d52,plastic,.0025);
    block(m,[.207,.9905,.3065],[.012,.013,.008],-.2,0x34363b,plastic,.0025);
    dial(m,[-.188,.9975,.3105],[.25,.15,-1],[[.0075,0],[.0075,.0035],[.006,.005],[0,.005]],14,0x35373c,plastic);
    block(m,[-.194,1.0175,.3160],[.020,.013,.010],-.7,0xa51d1b,plastic,.0025)
  },1);
  for(const s of [1,-1]){
    const from=m.tile.length;
    const [bent,top]=[elbow,shoulder].map(([x,y,z])=>[s*x,y,z]);
    throttleHand(m,s,fingers,bar,bent,top);
    const wrist=cuff(s),arm=vec(wrist,top),long=arm.reduce((a,v)=>a+v*v,0);
    for(let i=from;i<m.tile.length;i++){
      // The cuff goes with the bars, the elbow a little. The shoulder stays.
      const p=[0,1,2].map(k=>m.pos[3*i+k]),t=vec(wrist,p).reduce((a,v,k)=>a+v*arm[k],0)/long;
      follow[i]=m.tile[i]===10||m.tile[i]===11?1-ease(clamp((t-.03)/.62)):1;
      twist[i]=s>0?follow[i]:0
    }
  }
  // The right lever is the brake. The finger on it comes along, and stays on
  // it while the rest of the hand rolls the throttle.
  const squeeze=m.tile.map((_,i)=>+levers.some(([from,to,s])=>s<0&&i>=from&&i<to));
  const reach=(i,s)=>{
    const p=[0,1,2].map(k=>m.pos[3*i+k]-(k?centre[k]:-s*centre[0]));
    return clamp((-26-1000*(-s*p[0]*back[0]+p[1]*back[1]+p[2]*back[2]))/26)
  };
  for(const [from,to,s] of fingers)if(s>0)for(let i=from;i<to;i++){
    const k=ease(reach(i,s));squeeze[i]=k;twist[i]*=1-k
  }
  const g=m.build(),n=m.tile.length,rig=new Uint8Array(4*n);
  for(let i=0;i<n;i++)[m.tile[i],follow[i],squeeze[i],twist[i]].forEach((v,k)=>rig[4*i+k]=k?Math.round(255*(v||0)):v);
  g.deleteAttribute('tile');g.deleteAttribute('joint');
  g.setAttribute('rig',new T.BufferAttribute(rig,4));
  return g
}
export function screenMesh(){
  const m=new Shape();
  screen(m,2);
  const g=m.build();g.deleteAttribute('tile');g.deleteAttribute('joint');return g
}

const varyings=`
varying vec3 vPosition,vNormal,vLocal,vTint;
varying vec2 vUv;
varying float part;`;
const vertex=varyings+`
attribute vec3 tint;
#ifndef PANE
attribute vec4 rig;
uniform mat4 bars,brake,throttle;
uniform vec3 dressed;
uniform vec2 aim;
#endif
void main(){
  vec4 p=vec4(position,1.);vec3 n=normal;
#ifndef PANE
  if(dressed.z!=0.){
    // A character's own sleeves replace the jacket. Its cuffs reach over them.
    if(rig.x==10.){gl_Position=vec4(2.,2.,2.,1.);return;}
    if(rig.x==11.)p.xyz+=vec3(-sign(p.x),1.,1.)*dressed*(1.-smoothstep(.176,.209,p.z));
  }
  vec3 go=rig.yzw/255.;
  p=mix(p,throttle*p,go.z);n=mix(n,mat3(throttle)*n,go.z);
  p=mix(p,brake*p,go.y);n=mix(n,mat3(brake)*n,go.y);
  p=mix(p,bars*p,go.x);n=mix(n,mat3(bars)*n,go.x);
  part=rig.x;
  // Slightly convex mirrors, turned to suit the rider's eyes.
  if(part==47.)n=vec3(sign(p.x)*(aim.x+.20*(uv.x-.5)),aim.y+.10*(uv.y-.5),-1.);
#else
  part=0.;
#endif
  vPosition=(modelMatrix*p).xyz;
  vNormal=normalize(transpose(mat3(viewMatrix))*normalMatrix*n);
  // The fabrics expect the grip at the height it has on the bicycle.
  vLocal=position-vec3(0.,1.151,0.);
  vUv=uv;vTint=tint;
  gl_Position=projectionMatrix*viewMatrix*vec4(vPosition,1.);
}`;
const scene=common+relief+varyings+`
uniform vec2 direction;
uniform vec3 rider;
vec3 toWorld(vec3 p){
  vec2 a=direction;
  return vec3(a.x*p.x-a.y*p.z,p.y,a.y*p.x+a.x*p.z);
}
// What glossy parts see: the street, a line of trees and the sky. No shapes
// of a rider here, they belong to the bicycle.
vec3 around(vec3 r,float sh,float satin){
  vec3 noise=tex(31.,r.xz*1.13+.165*r.y).rgb;
  float t=r.y+.051*(noise.r-.5),late=lowSun();
  vec3 sky=mix(skybox(r),mix(vec3(.731,.806,.901),vec3(.841,.762,.655),late),.126+satin*.183);
  vec3 road=mix(vec3(.170,.160,.150),vec3(.62,.60,.565),.75*sh+.19*noise.r);
  vec3 trees=mix(vec3(.108,.101,.08),vec3(.50,.33,.13),smoothstep(.389,.759,noise.r));
  vec3 land=mix(road,vec3(.084,.091,.104),smoothstep(-.493,-.072,t));
  land=mix(land,trees,smoothstep(-.034,.061,t));
  float top=.048+.2*noise.g+.166*(1.-sh),soft=.017+satin*.104;
  return mix(land,sky,smoothstep(top-soft,top+soft,t));
}
vec3 glare(){return mix(vec3(1.,.89,.756),vec3(1.075,.805,.549),lowSun());}`;
const fragment=scene+textiles+livery+`
uniform sampler2D dash;
uniform float revs;
// The street behind: seams in the asphalt run away from the mirror between two
// curbs. No lane lines, they would be wrong on half of the streets.
vec3 behind(vec3 r,float sh){
  // Crowns of different heights, with light and shade in the leaves.
  float turn=atan(r.z,r.x),crown=tex(31.,vec2(turn*1.27,.31)).g;
  vec2 leaf=tex(31.,vec2(turn*3.1,r.y*2.6)).rg;
  vec3 air=mix(skybox(r),mix(vec3(.731,.806,.901),vec3(.841,.762,.655),lowSun()),.25);
  vec3 wood=mix(vec3(.17,.19,.10),vec3(.55,.33,.12),smoothstep(.38,.66,.55*crown+.45*leaf.g));
  wood*=(.42+.9*leaf.r)*smoothstep(-.05,.05,r.y)*(.62+.38*sh);
  float ridge=.05+.17*crown+.05*(leaf.g-.5);
  if(r.y>-.012)return mix(wood,air,smoothstep(ridge-.012,ridge+.012,r.y));
  vec2 step_=r.xz*(1.12/-r.y);
  float side=dot(step_,direction),far=clamp(length(step_)/70.,0.,1.);
  vec2 g=rider.xz+step_;
  vec3 grit=tex(31.,g*.31).rgb;
  float along=dot(g,vec2(-direction.y,direction.x))/7.3,wide=max(.03,1.6*fwidth(along));
  float seam=(1.-smoothstep(.0,wide,abs(fract(along)-.5)))*(.03/wide);
  vec3 lane=vec3(.31,.31,.32)*(.80+.34*grit.g)*(1.-.75*seam)*(.55+.45*sh);
  float px=max(.02,fwidth(side)),edge=abs(side+1.2)-4.6;
  lane=mix(lane,vec3(.52,.51,.48)*(.6+.4*sh),smoothstep(-px,px,edge));
  vec3 verge=mix(vec3(.21,.23,.13),vec3(.43,.35,.17),grit.r)*(.6+.4*sh);
  vec3 c=mix(lane,verge,smoothstep(.45-px,.45+px,edge));
  return mix(c,mix(wood,air,.35),far*far);
}
void main(){
  float id=floor(part+.5);
  vec3 n=normalize(vNormal),view=normalize(-vPosition),albedo=vTint,at=vLocal+vec3(0.,1.151,0.);
  bool lining=!gl_FrontFacing;
  if(lining)n=-n;
  vec2 uv=vUv;
  vec3 pos=rider+toWorld(vPosition)-vec3(0.,.2,0.);
  float sh=visibility(pos,toWorld(n)),ao=1.,wear=0.;
  bool cloth=id<32.;
  id-=32.;
  if(cloth){
    clothSurface(id+32.,n,albedo,ao,wear);
  }else if(id==1.){
    albedo=livery(albedo,at);
    float fleck=tex(31.,at.xz*7.).g;
    n=surfaceNormal(vPosition,n,fleck,.00006);
  }else if(id==2.){
    // Moulded plastic with a fine leather grain.
    vec3 grain=tex(47.,at.xz*5.+at.y*3.).rgb;
    n=surfaceNormal(vPosition,n,grain.g,.00030);
    albedo*=.86+.28*grain.r;
  }else if(id==4.){
    // The grip: raised diamonds between two plain collars.
    float a=uv.x*22.,b=uv.y*17.;
    vec2 d=abs(fract(vec2(a+b,a-b))-.5);
    float fade=1.-smoothstep(.18,.62,max(fwidth(a),fwidth(b)));
    float knob=smoothstep(.10,.30,min(d.x,d.y))*smoothstep(.03,.07,uv.y)*(1.-smoothstep(.93,.97,uv.y));
    n=surfaceNormal(vPosition,n,knob*fade,.0011);
    albedo*=.74+.42*mix(.5,knob,fade);
    // Darker where the palm closes round it.
    ao=1.-.45*smoothstep(.02,.10,uv.y)*(1.-smoothstep(.90,.98,uv.y));
  }else if(id==5.||id==3.||id==14.){
    vec3 grain=tex(31.,uv*vec2(.973,3.91)).rgb;
    wear=.378*grain.r+.321*grain.g+.227*grain.b;
    n=surfaceNormal(vPosition,n,wear,id==5.?.00010:.00022);
    albedo*=.92+.16*wear;
  }
  if(lining){albedo=vec3(.10,.10,.106);ao=.8;}
  vec3 N=toWorld(n),r=reflect(-toWorld(view),N);
  float fres=pow(1.-sat(dot(view,n)),4.),a=sat(dot(sun,r));
  vec3 c=lit(albedo,N,sh),shine=glare();
  if(cloth){
    c+=vec3(.671,.757,.837)*(.019+.13*fres)*(.63+.37*n.y);
    c+=shine*wear*sh*(.224*pow(a,23.)+.113*pow(a,6.));
  }else if(lining){
  }else if(id==1.){
    c=mix(c,around(r,sh,.25),.07+.50*fres)+shine*sh*(.62*pow(a,170.)+.06*pow(a,22.));
  }else if(id==15.){
    c=mix(behind(normalize(r),sh),vec3(.70,.76,.82),.06);
    vec2 q=abs(uv-.5);
    c*=1.-.35*smoothstep(.43,.50,max(q.x,q.y));
  }else if(id==17.){
    // The rev bar rises to the right and turns red at ten thousand.
    vec2 q=vec2(uv.x*512.,(1.-uv.y)*296.);
    c=texture2D(dash,uv).rgb;
    float k=(q.x-24.)/368.*13.,rise=mix(17.,46.,smoothstep(0.,7.5,k));
    float slot=abs(fract(k*3.)-.5)*2.,edge=max(.04,fwidth(k*3.));
    float cell=(1.-smoothstep(.80-edge,.80+edge,slot))*step(0.,k)*step(k,13.);
    cell*=smoothstep(66.-rise-1.,66.-rise+1.,q.y)*(1.-smoothstep(65.,67.,q.y));
    float on=step(floor(k*3.)/3.,revs-.17);
    vec3 cool=mix(vec3(.62,.72,.80),vec3(.95,.70,.26),smoothstep(6.5,9.,k)),hot=vec3(.93,.20,.16);
    vec3 bar=k<9.98?mix(cool*.17,cool,on):mix(hot*.30,hot,on);
    c=mix(c,bar,cell);
    c=c*(.94-.12*lowSun())+around(r,sh,.6)*(.030+.22*fres)+shine*.10*sh*pow(a,40.);
  }else if(id==5.){
    c=mix(c,albedo*(.05+around(r,sh,.45)*1.08),.70)+shine*(sh*(.10*pow(a,17.)+.55*pow(a,190.))+.08*fres);
  }else if(id==3.||id==14.){
    c+=around(r,sh,.7)*(.055+.18*fres)+shine*sh*(.16*pow(a,60.)+.05*pow(a,12.));
  }else if(id==4.){
    c+=vec3(.8,.85,.95)*.05*fres+shine*sh*.04*pow(a,10.);
  }else{
    c+=around(r,sh,.9)*(.018+.13*fres)+shine*sh*(.055*pow(a,14.)+.05*pow(a,60.));
  }
  // It gets darker down between the tank, the bars and the nose.
  if(!cloth&&id!=17.&&id!=15.&&id!=1.)ao*=mix(.42,1.,smoothstep(.80,1.0,at.y));
  c*=ao;
  c/=1.+max(vec3(0.),c-.87)*.87;
  gl_FragColor=vec4(c,1.);
}`;
// A curved sheet of clear plastic. Only its edge and its sheen can be seen.
const pane=scene+`
void main(){
  vec3 n=normalize(vNormal),view=normalize(-vPosition);
  if(dot(n,view)<0.)n=-n;
  vec3 pos=rider+toWorld(vPosition)-vec3(0.,.2,0.),N=toWorld(n),r=reflect(-toWorld(view),N);
  float sh=visibility(pos,N),facing=sat(dot(view,n)),film=pow(1.-facing,3.),a=sat(dot(sun,r));
  vec2 q=min(vUv,1.-vUv);
  float line=min(q.x*.62,vUv.y*.44),px=fwidth(line);
  float rim=1.-smoothstep(.0032-px,.0032+px,line),bevel=1.-smoothstep(.006,.016,line);
  vec3 c=mix(around(r,sh,.35),vec3(.90,.94,.95),.72*rim);
  c+=glare()*sh*.6*pow(a,220.);
  float alpha=.030+.30*film+.10*bevel+.55*rim+.5*sh*pow(a,220.);
  gl_FragColor=vec4(c,min(.92,alpha));
}`;

export class MotorcycleCockpit{
  constructor(light,engine=new Engine(),mode='moto'){
    this.engine=engine;this.mode=mode;
    this.scene=new T.Scene();this.cam=new T.PerspectiveCamera(78,1,.03,5);
    this.dash=new Dash();
    const shared={...light.u,direction:{value:new T.Vector2()},rider:{value:new V()}};
    const u=this.uniforms={...shared,swatch:{value:clothSwatch()},dash:{value:this.dash.texture},revs:{value:0},
      aim:{value:new T.Vector2()},dressed:{value:new V()},bars:{value:new T.Matrix4()},brake:{value:new T.Matrix4()},throttle:{value:new T.Matrix4()}};
    this.solid=new T.Mesh(seatMesh(),material(u,vertex,fragment));
    this.glass=new T.Mesh(screenMesh(),material(shared,'#define PANE\n'+vertex,pane,{transparent:true,depthWrite:false,forceSinglePass:true}));
    // Drawn last, so the street, the dash and the hands show through it.
    this.glass.renderOrder=2;
    // The machine faces +z, the camera looks along -z.
    this.bike=new T.Group();this.bike.rotation.y=Math.PI;this.bike.add(this.solid,this.glass);
    this.arms=new CharacterLimbs(light,'arms');this.arms.mesh.rotation.y=Math.PI;
    this.tip=new T.Group();this.tip.add(this.bike);this.scene.add(this.tip);
    this.solid.frustumCulled=this.glass.frustumCulled=false;
    this.raising=this.steer=this.grade=this.dive=this.mph=this.brake=this.throttle=this.time=0;
    this.lastYaw=null;this.lastSpeed=0
  }
  wear(id){
    if(!this.arms.wear(id))return;
    // No haze between the eyes and one's own sleeves, wherever the ride goes.
    this.arms.visitor.shader.uniforms.haze={value:0};
    this.bike.add(this.arms.mesh);this.uniforms.dressed.value.set(...forearm).multiplyScalar(.025)
  }
  // Bars, brake lever and throttle hand. Angles in radians, the others 0..1.
  hands(steer,brake,throttle){
    const {uniforms:u}=this;
    steering(u.bars.value,steer);
    about(u.brake.value,lever,turn.setFromAxisAngle(leverAxis,-.125*brake));
    about(u.throttle.value,palm,turn.setFromAxisAngle(palmAxis,.20*throttle));
    for(const s of [1,-1]){
      sleeve.forEach(([[x,y,z],along],i)=>{
        const p=limb[i].set(s*x,y,z);
        if(!i&&s>0)p.applyMatrix4(u.throttle.value);
        p.lerp(sight.copy(p).applyMatrix4(u.bars.value),along);
        // To the wearer's own axes: +x on the right, the road on -z.
        p.x*=-1;p.z*=-1
      });
      this.arms.arm(s,...limb)
    }
  }
  render(renderer,cam,p,dt,photo,reduced){
    const up=p.state.mode===this.mode&&!photo;
    this.raising=mix(this.raising,up?1:0,reduced?1:1-Math.exp(-12*dt));
    if(photo||this.raising<.01){
      this.lastYaw=null;this.steer=this.grade=this.dive=0;
      return
    }
    const {state,speed=0,distance=0,ride={}}=p,{values={}}=ride,{engine}=this;
    const aspect=cam.aspect,narrow=clamp(1.04-aspect),yaw=state.yaw*RAD,fresh=this.lastYaw===null||!dt;
    const soft=(k,still=1)=>fresh?1:still*(1-Math.exp(-k*dt));
    const c=Math.cos(yaw),s=Math.sin(yaw);
    // The bars turn as far as the bend of the ride asks for. At a standstill
    // they follow the keys.
    const bend=fresh?0:wrap(yaw-this.lastYaw)/dt/Math.max(speed,1.2);
    this.lastYaw=yaw;
    const aim=-mix((p.turn||0)*.40,Math.atan(1.4*bend),clamp(speed/2));
    this.steer=mix(this.steer,clamp(aim,-.5,.5),soft(9));
    this.brake=mix(this.brake,values.brake||0,soft(16));
    this.throttle=mix(this.throttle,engine.load,soft(9));
    this.hands(this.steer,this.brake,reduced?0:this.throttle);
    // Under braking the nose dips, and a slope tips the whole machine.
    const push=fresh?0:clamp((speed-this.lastSpeed)/dt/8,-1,1);this.lastSpeed=speed;
    this.dive=reduced?0:mix(this.dive,push,soft(6));
    let grade=0;
    if(p.world&&speed>.06&&!reduced){
      const {x,z,foot}=state,w=p.world;
      const front=w.floor(x+.7*s,z-.7*c),rear=w.floor(x-.7*s,z+.7*c);
      if(Math.abs(front-foot)<.25&&Math.abs(rear-foot)<.25)grade=clamp((front-rear)/1.4,-.14,.14)
    }
    this.grade=reduced?0:mix(this.grade,grade,soft(9));
    // The picture already takes part of the lean. The machine takes the rest.
    const lean=reduced?0:(ride.lean??(p.turn||0)*clamp(speed/9)*26)*RAD;
    this.time+=dt;
    const shake=reduced?0:.00035+.00025*engine.load,t=this.time;
    const rumble=reduced?0:(p.bob||0)*clamp(speed/12)*(.0011*Math.cos(distance*8.5)+.0007*Math.sin(distance*11.1));

    // Look down at the dash while riding and level out when slow, so that a
    // stop line stays in sight above it. Less so on a phone held sideways,
    // where buttons cover the foot of the picture.
    const look=ride.look||0,aside=Math.abs(look),still=9.5+2*clamp((aspect-1.85)*4);
    const tilt=(mix(still,13,ease(clamp(speed/9)))-5*narrow/.58)*RAD,pitch=((state.pitch??-4)+4)*RAD;
    this.cam.aspect=aspect;
    this.cam.fov=78+10*narrow/.58+(reduced?0:clamp(speed-4,0,22)*.2);
    // On an upright screen the eyes move back until both hands fit. From there
    // looking down must not show the end of the tank, where the seat would be.
    const room=.42*narrow/.58*(1-ease(clamp(aside/40))),end=Math.atan2(.5,Math.max(.01,room-.06));
    const down=Math.max(-tilt+this.raising*clamp(.66*pitch-.6*this.grade,-.22,.5),this.cam.fov*RAD/2-end);
    this.cam.rotation.set(down,-look*RAD,0,'YXZ');
    this.cam.updateProjectionMatrix();
    // The machine leans about a point near the dash, below the eyes. It makes
    // way when the rider looks over a shoulder.
    const pivot=.28,gone=1-this.raising+ease(clamp((aside-40)/30));
    this.tip.position.set(0,-pivot-gone+rumble,0);
    this.tip.rotation.set(.010*this.dive,0,-lean*.58,'YXZ');
    this.bike.position.set(shake*Math.sin(131*t),pivot-view.y+shake*Math.sin(97*t),view.z-room);
    // Whatever the screen, the mirrors show the street behind with the horizon
    // a little above their middle.
    sight.set(-glassAt.x,view.y-glassAt.y,view.z-room-glassAt.z).normalize().add(behind);

    const u=this.uniforms;
    u.aim.value.set(sight.x,sight.y).divideScalar(-sight.z);
    u.direction.value.set(c,s);u.rider.value.copy(cam.position);u.revs.value=engine.rpm/1000;
    this.arms.heading(yaw,cam.position);
    const mph=speed/.44704;
    if(Math.abs(mph-this.mph)>.6)this.mph=Math.round(mph);
    this.dash.show({mph:this.mph,gear:engine.gear,limit:Math.round(values.limit||0)});
    const wipe=renderer.autoClear;renderer.autoClear=false;
    renderer.clearDepth();renderer.render(this.scene,this.cam);renderer.autoClear=wipe
  }
  dispose(){
    for(const mesh of [this.solid,this.glass]){mesh.geometry.dispose();mesh.material.dispose()}
    this.uniforms.swatch.value.dispose();this.dash.dispose();this.arms.dispose()
  }
}
// The camera sits a little behind and below the rider's true eyes, so that
// dash and hands stay in the picture next to a clear view of the road.
const view={y:1.40,z:-.10};
// The middle of the left mirror and the way from there down the street.
const glassAt=new V(.366,1.06,.583),behind=new V(.10,-.03,-1).normalize(),sight=new V();
const turn=new T.Quaternion(),limb=[new V(),new V(),new V()],mirrored=([x,y,z])=>new V(-x,y,z);
const lever=mirrored(hinge),leverAxis=mirrored(above),palm=mirrored(centre),palmAxis=mirrored(along);
