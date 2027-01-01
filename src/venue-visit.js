// Turns a plan, its special pieces and its baked light into an interior for
// src/indoors.js. Only zones a visitor can see from here are drawn.
import {Box3,BufferAttribute,BufferGeometry,Frustum,Group,Matrix4,Mesh,Vector3} from 'three';
import {assemble} from './venue-build.js';
import {within} from './venue-plan.js';
import {FINISHES,Finishes} from './venue-finish.js';
import {VenueLight,hour,loadLight} from './venue-light.js';
import {VenueMirror} from './venue-mirror.js';
import {VenueOutlook} from './venue-outlook.js';

// Sofas and benches of a hall: come from the front of a seat with a back,
// from any side of one without, and not through a wall.
export const seatSide=walk=>(p,chair,dx,dz,d)=>{
  if(d<.3||d>1.45||Math.abs((p.foot??p.y??chair.foot)-chair.foot)>.3)return false;
  const a=chair.yaw*Math.PI/180;
  if(chair.back&&dx*Math.sin(a)-dz*Math.cos(a)<-.2*d)return false;
  for(let h=d-.05;h>.62;h-=.08)if(walk.blocked(chair.x+dx*h/d,chair.z+dz*h/d,.1,chair.foot))return false;
  return true
};
const pause=()=>new Promise(r=>setTimeout(r,0));
export async function openVenue({plan,furnish},{scene,renderer,compact=false,light,bake,extra}){
  const root=new Group(),finishes=new Finishes([],compact||light?.software?1:Math.min(8,renderer?.capabilities?.getMaxAnisotropy?.()||1));
  root.name=plan.name;
  let active=true;
  const release=()=>{
    if(!active)return;
    active=false;root.removeFromParent();
    root.traverse(m=>{m.geometry?.dispose();if(m.material&&!finishes.owns(m.material)){m.material.map?.dispose();m.material.dispose()}});
    finishes.dispose();root.clear()
  };
  try{
    await pause();
    const model=assemble({plan,furnish}),{walk}=model,zones={};
    finishes.signs=model.signs;
    root.position.set(walk.origin.x,walk.floor,walk.origin.z);root.rotation.y=-walk.angle;
    const baked=await loadLight(model,bake),lights=new VenueLight(model,baked),outlook=new VenueOutlook(walk,light);
    let now=hour(light);
    lights.set(now);outlook.paint(now);
    const zone=name=>zones[name]??=Object.assign(new Group(),{name,box:new Box3()});
    for(const item of lights.items){
      const {part,color}=item,g=new BufferGeometry();
      g.setAttribute('position',new BufferAttribute(part.xyz,3));
      if(FINISHES[part.mat]||part.mat==='signs')g.setAttribute('uv',new BufferAttribute(part.uv,2));
      g.setAttribute('color',new BufferAttribute(color,3));
      g.setIndex(new BufferAttribute(part.idx,1));
      g.computeBoundingBox();g.computeBoundingSphere();
      const mesh=part.mesh=new Mesh(g,finishes.get(part.mat)),group=zone(part.zone);
      mesh.name=part.zone+' '+part.mat;group.box.union(g.boundingBox);group.add(mesh);
      if(FINISHES[part.mat]?.px[0]>600)await pause()
    }
    // Panes and lettering of all zones are few triangles, so each is one mesh.
    // plan.whole names other finishes that many zones share.
    const whole=['glass','signs',...walk.plan.whole||[]].map(mat=>{
      const items=lights.items.filter(i=>i.part.mat===mat),g=new BufferGeometry();
      if(!items.length)return null;
      const total=items.reduce((n,{part})=>n+part.count,0),idx=[];
      const make=(name,size)=>g.setAttribute(name,new BufferAttribute(new Float32Array(total*size),size)).attributes[name];
      const xyz=make('position',3),color=make('color',3),uv=mat!=='glass'&&make('uv',2);
      let n=0;
      for(const item of items){
        const {part}=item,tint=color.array.subarray(3*n,3*(n+part.count));
        xyz.array.set(part.xyz,3*n);uv&&uv.array.set(part.uv,2*n);tint.set(item.color);
        for(const i of part.idx)idx.push(i+n);
        part.mesh.geometry.attributes.color.array=item.color=tint;part.shared=color;n+=part.count
      }
      g.setIndex(idx);g.computeBoundingSphere();
      return Object.assign(new Mesh(g,finishes.get(mat)),{name:'All '+mat,frustumCulled:false})
    }).filter(Boolean);
    root.add(...Object.values(zones),...whole,outlook.group);
    const mirror=new VenueMirror(model,zones,finishes,root,outlook.group);
    const water=model.parts.filter(p=>p.mat==='water').map(p=>({...p,rest:p.uv.slice()})),eye=new Vector3(),{view}=baked;
    const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    const more=await extra?.({root,zone,walk,model,light});
    scene.add(root);root.updateMatrixWorld(true);
    // Union of the cells within a meter, so a doorway never opens late.
    const seen=new Uint8Array(view?.bytes||1);
    // Long rooms have large bounding spheres, so their boxes are tested here.
    const frame=new Frustum(),sight=new Matrix4();
    const look=camera=>{
      frame.setFromProjectionMatrix(sight.copy(camera.matrixWorld).invert().premultiply(camera.projectionMatrix).multiply(root.matrixWorld),camera.coordinateSystem,camera.reversedDepth);
      let found=false;
      seen.fill(0);
      if(view){
        const level=walk.levelAt(walk.floor+eye.y-1.5);
        for(const [a,b] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){
          const i=Math.floor((eye.x+a-view.x)/view.size),j=Math.floor((eye.z+b-view.z)/view.size);
          const row=i>=0&&j>=0&&i<view.wide&&j<view.deep?view.cells[level][j*view.wide+i]:-1;
          if(row>=0){found=true;for(let k=0;k<view.bytes;k++)seen[k]|=view.bits[row*view.bytes+k]}
        }
      }
      const has=i=>!found||!!(seen[i>>3]>>(i&7)&1);
      for(const name in zones){const i=view?.zones.indexOf(name)??-1;zones[name].visible=i<0||has(i)}
      for(const {part:{mesh,shared}} of lights.items)mesh.visible=!shared&&frame.intersectsBox(mesh.geometry.boundingBox);
      outlook.group.visible=!view||has(view.zones.length);
      mirror.update(eye,!compact,outlook.group.visible)
    };
    const pools=(plan.floors||[]).filter(f=>f.walk===false).map(f=>({...f,top:walk.height(f)}));
    let last=-1,shimmer=0;
    return {...walk.visit(),seats:[],counters:[],staff:[],beside:seatSide(walk),...more,root,walk,model,zones,
      visibleAt(x,z,foot){
        const [u,v]=walk.inside(x,z),y=foot-walk.floor;
        // Swimmers have no floor under them.
        const s=pools.find(f=>Math.abs(f.top-y)<.6&&within(f.poly,u,v))||walk.surface(u,v,foot==null?undefined:y);
        return active&&(!s?.zone||zones[s.zone]?.visible!==false)
      },
      blocked:(...a)=>!active||walk.blocked(...a),
      tick(time,dt,camera){
        if(!active)return;
        root.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
        look(camera);
        if(time-last>.05||time<last){last=time;if(lights.update(light))outlook.paint(lights.now)}
        // Ripples on a pool, a few times a second. The game's own setting for
        // motion counts, and starts from the system's.
        if(!(this.people?.settings?.reduce??reduced?.matches)&&time-shimmer>.06){
          shimmer=time;
          for(const {mesh,xyz,rest,count,zone:z} of water)if(zones[z].visible){
            const a=mesh.geometry.attributes.uv;
            for(let i=0;i<count;i++){
              const x=xyz[3*i],y=xyz[3*i+2];
              a.array[2*i]=rest[2*i]+.02*Math.sin(time*1.1+y*1.3)+.01*Math.sin(time*1.7+x*.9);
              a.array[2*i+1]=rest[2*i+1]+.02*Math.sin(time*.9+x*1.1)
            }
            a.needsUpdate=true
          }
        }else if(time<shimmer)shimmer=time;
        more?.tick?.(time,dt,camera)
      },
      dispose(){more?.dispose?.();release()}
    }
  }catch(error){release();throw error}
}
