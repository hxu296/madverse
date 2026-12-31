// Visitors on their own motorcycle, as their drone sees them: at a stop, the
// left foot on the road and both hands on the controller.
//   const pilot=new MotorcyclePilot(game);      // builds nothing yet
//   const top=pilot.update(camera,time,dt,quality); // every frame, in every mode
// top is the point above the helmet, for a chat bubble, or null while nobody is
// drawn. Friends see a bicycle. The rooms do not know motorcycles yet.
import {Vector3} from 'three';
import {Controller} from './drone-controller.js';
import {animateStudent,reachTarget,shoulderPoint} from './people.js';
import {characterStyle} from './characters.js';
import {Motorcycles} from './motorcycle.js';
import {Helmet,seatRider} from './motorcycle-rider.js';
import {MotorcycleShadow} from './motorcycle-shadow.js';
import {RAD,clamp} from './geo.js';

// Not from inside the helmet, and not as a dot.
const nearest=.7,farthest=185;
const path={line:[{x:0,z:0,s:0},{x:0,z:0,s:10000}],length:10000};
const hand=(actor,side,at,swivel)=>{
  const m=actor.matrices,s=side<0?'l':'r';
  reachTarget(m[s+'arm'],m[s+'fore'],shoulderPoint(actor,side,actor.style,actor.u.motion.value.y),at,.31,.279,-1,swivel);
  m[side<0?'front':'rear'].copy(m[s+'fore'])
};

export class MotorcyclePilot{
  crown=new Vector3();
  constructor(game){this.game=game}
  // Built for the first flight and kept for the next one.
  build(){
    const {light,scene}=this.game,bike=this.bike=new Motorcycles(light).create(2);
    this.helmet=new Helmet(bike);this.shadow=new MotorcycleShadow(scene,light);
    this.controller=new Controller(this.game);scene.add(bike.root)
  }
  dress(character){
    const old=this.actor,style=characterStyle(character);
    if(old){old.mesh.removeFromParent();old.shader.dispose();old.visitor?.shader.dispose()}
    const agent=this.agent={style,character,seed:style*101,scale:1,idle:true,ride:false,recumbent:false,
      paddling:true,seated:false,coffee:false,speed:1.352,lane:0};
    this.actor=this.game.life.people.outfit(agent,2);this.actor.manner.paired=false;
    this.actor.mesh.name='You';this.character=character
  }
  show(on){
    if(this.actor){this.actor.mesh.visible=this.bike.root.visible=this.shadow.mesh.visible=on;this.controller.visible(on)}
    return on
  }
  update(camera,time,dt,quality){
    const {state:{x,z,foot:y,yaw,mode},player,drone,character,world,life}=this.game,{position:eye}=camera;
    const d=Math.hypot(eye.x-x,eye.y-player.eye,eye.z-z);
    if(!drone.flying||mode!=='moto'||d<nearest||d>farthest){this.show(false);return null}
    if(!this.bike)this.build();
    if(this.character!==character)this.dress(character);
    this.show(true);
    const {actor,agent,bike}=this,{mesh}=actor,level=d<(quality?9:5)?2:d<(quality?23:12)?1:0;
    if(actor.detail!==level)life.people.dress(actor,level);
    bike.detail(level);bike.pose(player.distance);
    const dx=Math.sin(yaw*RAD),dz=-Math.cos(yaw*RAD);
    const grade=clamp((world.floor(x+.7*dx,z+.7*dz)-world.floor(x-.7*dx,z-.7*dz))/1.4,-.265,.265);
    for(const o of [mesh,bike.root]){o.position.set(x,y,z);o.rotation.set(-Math.atan(grade),Math.atan2(dx,dz),0,'YXZ')}
    const entry={x,z,y,d,dx,dz,travel:30,grade,fade:1,ride:false,agent,steer:0,path};
    animateStudent(actor,entry,world,time);
    seatRider(actor,{time,resting:1,upright:1});
    this.controller.update(actor,{piloting:drone,x,y,z},dt,true,hand);
    this.helmet.wear(actor);
    const grip=actor.visitor?.shader.uniforms.grasp.value;
    if(grip)grip.x=grip.y=.962;
    actor.visitor?.update(actor,grade);
    this.shadow.place(world,entry);
    return this.crown.set(0,.262,0).applyMatrix4(actor.matrices.head).applyMatrix4(mesh.matrix)
  }
}
