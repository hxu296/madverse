import * as T from 'three';

// An 8 or 16 metre patch has a large bounding sphere compared to a leaf.
// An intersecting sphere may put thousands of offscreen leaves through the
// vertex shader. Keep the full, immutable patch for subsequent camera turns
// and for the denser patches seeded between these older leaves.
function keeper(buffer){
  buffer.setUsage(T.DynamicDrawUsage);
  const data=buffer.array.slice();
  const stride=buffer.stride||buffer.itemSize;
  return {
    data,
    copy(index,next){
      let k=index*stride;
      for(let j=next*stride;j<(next+1)*stride;j++)buffer.array[j]=data[k++]
    },
    flush(n){
      if(n){
        // A frustum-culled patch may still have an unsubmitted update.
        // Include the current visible prefix in its entirety.
        buffer.clearUpdateRanges();buffer.addUpdateRange(0,n*stride);
        buffer.needsUpdate=true
      }
    }
  }
}

export function patchView(mesh,kind,q){
  const lawn=kind===2;
  const geometry=lawn?mesh.geometry:mesh.children[0].geometry;
  const data=keeper(lawn?mesh.instanceMatrix:geometry.attributes.leafOrigin.data);
  const tint=lawn?keeper(mesh.instanceColor):null;
  const count=lawn?mesh.count:geometry.instanceCount;
  const selected=Uint32Array.from({length:count},(_,i)=>i);
  const offset=lawn?12:0;
  // Bound the entire curved blade, including contact projection, wind,
  // slope, the screen's jitter guard band, camera hysteresis margin and the
  // last live tuft vertex.
  const radius=(lawn?1.35:.67)+1.4;
  const reach=(lawn?7.45+1.54*q:kind===3?9.56:Infinity)+1.5;
  let visible=count;
  const set=n=>{if(lawn)mesh.count=n;else geometry.instanceCount=n};
  return {
    source:data.data,count,kind,
    apply(view){
      const d=data.data;
      let next=0,changed=false;
      for(let i=0,k=offset;i<count;i++,k+=16){
        if(view&&!view.sees(d[k],d[k+1],d[k+2],radius,reach*reach))continue;
        if(next>=visible||selected[next]!==i){
          selected[next]=i;
          data.copy(i,next);if(tint)tint.copy(i,next);
          changed=true
        }
        next++
      }
      if(changed){data.flush(next);if(tint)tint.flush(next)}
      set(visible=next)
    }
  }
}
export class GroundView{
  constructor(){
    this.mat=new T.Matrix4();
    this.frustum=new T.Frustum();
    this.lastPos=new T.Vector3(Infinity,Infinity,Infinity);
    this.lastDir=new T.Vector3();
    this.dir=new T.Vector3();
    this.lastFov=0;
    this.changed=true
  }
  render(cells,cam,mirror){
    cam.getWorldDirection(this.dir);
    // Avoid re-compacting and re-uploading dynamic VBOs on sub-metre / small
    // rotation steps; the padded radius and angular margin keep incoming blades
    // resident across the hysteresis band.
    if(!this.changed&&mirror===this.mirror&&
      cam.position.distanceToSquared(this.lastPos)<1.44&&
      this.dir.dot(this.lastDir)>.996&&
      Math.abs(cam.fov-this.lastFov)<.5)return;
    const m=this.mat.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    this.changed=false;
    this.lastPos.copy(cam.position);
    this.lastDir.copy(this.dir);
    this.lastFov=cam.fov;
    this.frustum.setFromProjectionMatrix(m);
    this.eye=cam.position;
    this.mirror=mirror;
    for(const node of cells.values())node?.userData.patch?.apply(this)
  }
  sees(x,y,z,radius,maxD2){
    const eye=this.eye,dx=eye.x-x,dy=eye.y-y,dz=eye.z-z;
    const planar=dx*dx+dz*dz;
    const d2=planar+dy*dy;
    // The mirror is a reflection through lake level. Evaluate its full
    // symmetric viewing cone before oblique clipping, so a blade visible
    // only in a water reflection stays resident.
    let regular=d2<=maxD2;
    let reflected=this.mirror&&planar+(eye.y+y)**2<=maxD2;
    if(!regular&&!reflected)return false;
    // Expand frustum planes by sin(~5.1 deg) * distance for rotation hysteresis.
    const pad=radius+.1*Math.sqrt(d2);
    for(let i=0;i<6&&(regular||reflected);i++){
      const plane=this.frustum.planes[i],n=plane.normal;
      const gap=x*n.x+z*n.z+plane.constant+pad;
      const up=y*n.y;
      regular=regular&&gap+up>=0;
      reflected=reflected&&gap-up>=0
    }
    return regular||reflected
  }
}
