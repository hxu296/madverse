// Overlays shared by the poses a visitor can blend into, such as a dance
// or a stride.
import {Matrix4,Vector3} from 'three';
import {mix} from './geo.js';

const axis=new Vector3(),along=new Vector3(),cross=new Vector3(),none=new Matrix4();

export function orient(matrix,euler,p,x,y,z,amount){
  euler.setFromRotationMatrix(matrix,'YXZ');
  matrix.makeRotationFromEuler(euler.set(mix(euler.x,x,amount),mix(euler.y,y,amount),mix(euler.z,z,amount),'YXZ'))
    .setPosition(p)
}

// Sweep through the front of the body to raise an arm. Blending between
// the two wrist positions directly would send the wrist through the elbow.
export function swing(bone,p,angle,outward,amount,turn=none){
  const v=bone.elements;
  angle=mix(Math.atan2(v[6],-v[5]),angle,amount);
  const x=mix(v[4],outward,amount),r=Math.sqrt(1-x*x);
  const c=Math.cos(angle),s=Math.sin(angle);
  along.set(x,-c*r,s*r);
  cross.set(r,x*c,-x*s);
  axis.set(0,-s,-c);
  bone.makeBasis(cross,along,axis).premultiply(turn).setPosition(p)
}
