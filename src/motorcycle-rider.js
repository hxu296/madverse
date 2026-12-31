// A rider for the motorcycle: the game's own visitor in a full-face helmet.
//   const helmet=new Helmet(bike);         // adds itself to bike.root
//   animateStudent(actor,entry,floor,time);      // the usual idle pose first
//   seatRider(actor,{time,resting,upright});     // then hands, feet and head
//   helmet.wear(actor); actor.visitor.update(actor,grade);
// Create the actor with idle and paddling set and ride off, so that it sits
// upright at the hips and gets no bicycle helmet. Put actor.mesh and bike.root
// at the same place. resting 0..1 puts the left foot on the road, upright 0..1
// straightens the back for hands that hold something else than the bars.
import * as T from 'three';
import {helmet,shield,joints} from './motorcycle-body.js';
import {grips,pegs} from './motorcycle-shape.js';
import {reachTarget,shoulderPoint} from './people.js';

const V=T.Vector3;
const hips=new V(0,.838,-.352),lean=.53;
const target=new V(),axis=new V(),palm=new V(),side=new V(),up=new V();
const mix=T.MathUtils.lerp;

export function seatRider(actor,{time=0,resting=0,upright=0}={}){
  const m=actor.matrices,{style}=actor,breath=actor.u.motion.value.y;
  m.body.makeRotationFromEuler(actor.euler.set(mix(lean-.05*resting,.06,upright)+.005*breath,0,0,'YXZ')).setPosition(hips);
  // The neck bends back to keep the eyes on the road.
  const neck=shoulderPoint(actor,0,style,breath);
  m.head.makeRotationFromEuler(actor.euler.set(.02+.012*Math.sin(.9*time+style),.035*Math.sin(.5*time+style),0,'YXZ')).setPosition(neck);
  for(const [s,j] of [['l',-1],['r',1]]){
    // The ball of the foot is on the peg, the knees are outside the tank.
    const down=j>0?resting:0,[peg]=pegs;
    target.set(j*mix(.222,.33,down),mix(peg[1]+.108,.083,down),mix(peg[2]-.040,-.13,down));
    reachTarget(m[s+'thigh'],m[s+'shin'],new V(j*.089,hips.y,hips.z),target,.459,.447,1,-j*mix(.25,.26,down));
    m[s+'shoe'].makeRotationFromEuler(actor.euler.set(mix(.16,0,down),j*mix(.12,.35,down),0,'YXZ')).setPosition(target);
    // Hands close round the grips.
    const [a,b]=grips;
    axis.set(j*(b[0]-a[0]),b[1]-a[1],b[2]-a[2]).normalize();
    target.set(j*.275,.985,.291).addScaledVector(side.set(0,.052,-.078),1);
    reachTarget(m[s+'arm'],m[s+'fore'],shoulderPoint(actor,j,style,breath),target,.31,.279,-1,j*.30);
    // Palm frame: y from wrist to knuckles, z along the grip to the little finger.
    palm.set(-j*.02,-.16,1).addScaledVector(axis,-palm.dot(axis)).normalize();up.crossVectors(palm,axis).normalize();
    m[j<0?'front':'rear'].makeBasis(up,palm,axis).setPosition(target.set(0,.279,0).applyMatrix4(m[s+'fore']))
  }
}
// Hair, buns and hats are pressed into the helmet. The figure itself stays as
// it is. A changed copy of its points is kept for everyone who looks the same.
const pressed=new WeakMap(),middle=new V(0,.082,.016),slack=.004;
let hull;
function press({position,jointIds},bones){
  if(!hull){
    const {index,attributes}=helmet(1);
    hull=Array.from({length:index.count/3},(_,i)=>[0,1,2].map(k=>new V().fromBufferAttribute(attributes.position,index.getX(3*i+k))))
  }
  const points=position.clone(),neck=new V(...bones.Head).add(middle),ray=new T.Ray(middle),p=new V(),hit=new V();
  for(let i=0;i<points.count;i++){
    if(jointIds.getX(i)!==2)continue;
    const r=p.fromBufferAttribute(points,i).sub(neck).length();
    // No part of the shell is closer than this.
    if(r<.1)continue;
    ray.direction.copy(p).divideScalar(r);
    for(const t of hull)if(ray.intersectTriangle(...t,false,hit)){
      const most=hit.distanceTo(middle)-slack;
      if(r>most)points.setXYZ(i,...p.setLength(most).add(neck).toArray());
      break
    }
  }
  return points
}
function underHelmet(geometry,bones){
  const {attributes}=geometry,{position,jointIds}=attributes;
  if(pressed.has(geometry)||!jointIds)return pressed.get(geometry)??geometry;
  if(!pressed.has(position))pressed.set(position,press(attributes,bones));
  const g=new T.BufferGeometry();
  for(const [name,a] of Object.entries(attributes))g.setAttribute(name,name==='position'?pressed.get(position):a);
  g.setIndex(geometry.index);g.boundingSphere=geometry.boundingSphere;
  pressed.set(geometry,g).set(g,g);
  return g
}
// Shell and clear shield share the motorcycle's finish, so they cost two draws.
export class Helmet{
  constructor(bike,color=0xe9e7e1){
    this.bike=bike;bike.uniforms.dye.value.set(color);
    const {shop}=bike;
    this.shell=new T.Mesh((shop.helmet??=[helmet(1),shield(1)])[0],bike.finish[0]);
    this.shield=new T.Mesh(shop.helmet[1],bike.finish[1]);this.shield.renderOrder=11;
    this.shell.frustumCulled=this.shield.frustumCulled=false;
    bike.root.add(this.shell,this.shield)
  }
  wear(actor){
    this.bike.moves[joints.head].copy(actor.matrices.head);
    actor.mesh.geometry=underHelmet(actor.mesh.geometry,actor.source?.joints)
  }
}
