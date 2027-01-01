// The few things people in a gym hold or wear. Unlit colors with the light
// painted in, so both renderers draw them the same way.
import * as T from 'three';
import {BALL,BLADE,FIT} from './venue-motion.js';
import {PI,random} from './geo.js';

function model(parts){
  const at=[],tint=[],index=[],n=new T.Vector3(),p=new T.Vector3(),c=new T.Color();
  for(const {shape,color,place=[0,0,0],turn=[0,0,0],size=[1,1,1],shade}of parts){
    const m=new T.Matrix4().compose(new T.Vector3(...place),new T.Quaternion().setFromEuler(new T.Euler(...turn)),new T.Vector3(...size));
    const q=new T.Matrix3().getNormalMatrix(m),g=shape,first=at.length/3;
    for(let i=0;i<g.attributes.position.count;i++){
      p.fromBufferAttribute(g.attributes.position,i);
      const dark=shade?.(p)??1;
      p.applyMatrix4(m);n.fromBufferAttribute(g.attributes.normal,i).applyMatrix3(q).normalize();
      c.set(color).multiplyScalar(dark*(.62+.3*n.y+.08*n.z));
      at.push(p.x,p.y,p.z);tint.push(c.r,c.g,c.b)
    }
    for(const i of g.index?.array??Array(g.attributes.position.count).keys())index.push(first+i);
    shape.dispose()
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(at,3));
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();
  return g
}
const rod=(r,l,n=10)=>new T.CylinderGeometry(r,r,l,n),across=[0,0,PI/2];
const plate=(x,r,w,color=0x24262b)=>({shape:rod(r,w,24),color,place:[x,0,0],turn:across});
const make={
  // A 20 kg bar is 2.2 m long. A full-size plate measures 45 cm.
  bar:()=>model([{shape:rod(.014,1.31),color:0xb9bec4,turn:across},
    ...[-1,1].flatMap(s=>[{shape:rod(.025,.43),color:0xa9aeb5,place:[s*.87,0,0],turn:across},
      plate(s*.69,.225,.045),plate(s*.735,.225,.04,0x7d1f24),plate(s*.775,.16,.03)])]),
  light:()=>model([{shape:rod(.014,1.31),color:0xb9bec4,turn:across},
    ...[-1,1].flatMap(s=>[{shape:rod(.025,.43),color:0xa9aeb5,place:[s*.87,0,0],turn:across},
      plate(s*.69,.225,.03,0x34506e),plate(s*.725,.11,.025)])]),
  bell:()=>model([{shape:rod(.016,.14),color:0xaeb3b9,turn:across},
    ...[-1,1].map(s=>({shape:rod(.055,.07,6),color:0x26282c,place:[s*.1,0,0],turn:across}))]),
  ball:()=>{
    // Eight panels: two seams around, and a curved one on each side.
    const seam=p=>{
      const x=p.x/BALL,y=p.y/BALL,z=p.z/BALL,k=Math.min(Math.abs(x),Math.abs(y),Math.abs(Math.hypot(x*.9,z-Math.sign(z)*1.25)-.92));
      return k<.055?.24:1
    };
    return model([{shape:new T.SphereGeometry(BALL,32,24),color:0xc8642b,shade:seam}])
  },
  crank:()=>{
    const {r}=FIT.bike.crank;
    return model([{shape:rod(.055,.03,18),color:0x3a3e44,turn:across},
      ...[-1,1].map(s=>({shape:new T.BoxGeometry(.018,.03,r),color:0x9aa0a7,place:[s*.055,0,s<0?r/2:-r/2]}))])
  },
  pedal:()=>model([{shape:new T.BoxGeometry(.1,.022,.09),color:0x2b2d31}]),
  skate:()=>model([
    // Boot, sole, two posts and the steel. The ankle joint is the origin.
    {shape:new T.CylinderGeometry(.05,.057,.19,14),color:0x1f2024,place:[0,.03,-.014],size:[1,1,1.16]},
    {shape:new T.SphereGeometry(1,16,10),color:0x1f2024,place:[0,-.05,.06],size:[.051,.045,.142]},
    {shape:new T.BoxGeometry(.074,.014,.272),color:0xd7dadd,place:[0,-.082,.06]},
    {shape:new T.BoxGeometry(.026,.042,.05),color:0xd7dadd,place:[0,-.108,-.03]},
    {shape:new T.BoxGeometry(.026,.042,.07),color:0xd7dadd,place:[0,-.108,.135]},
    {shape:new T.BoxGeometry(.006,.03,.3),color:0xc3cad0,place:[0,-.083-BLADE+.0165,.055]}
  ]),
  // The moving parts of an elliptical, a rower and an endless stair.
  link:()=>{const {link:l}=FIT.elliptical;return model([{shape:rod(.022,l,8),color:0xaeb3b9,place:[0,0,-l/2],turn:[PI/2,0,0]},{shape:new T.BoxGeometry(.17,.045,.38),color:0x1b1c20,place:[0,.022,-l/2]}])},
  pole:()=>{const {long:l}=FIT.elliptical.pole;return model([{shape:rod(.021,l,8),color:0x2c2f35,place:[0,l/2,0]},{shape:rod(.027,.3,8),color:0x1b1c20,place:[0,l-.16,0]}])},
  // A racquet along y with its grip at the origin, and a blue ball.
  racquet:()=>model([{shape:rod(.016,.17,8),color:0x1b1c20,place:[0,.02,0]},{shape:rod(.011,.1,6),color:0xa81d2a,place:[0,.15,0]},
    {shape:new T.TorusGeometry(.118,.009,6,22),color:0xa81d2a,place:[0,.34,0],size:[.92,1.32,1]},{shape:new T.CylinderGeometry(.108,.108,.002,20),color:0xc9ccd0,place:[0,.34,0],turn:[PI/2,0,0],size:[.9,1,1.3]}]),
  pellet:()=>model([{shape:new T.SphereGeometry(.034,10,8),color:0x2f86e0}]),
  saddle:()=>model([{shape:new T.BoxGeometry(.32,.05,.24),color:0x1b1c20,place:[0,FIT.rower.seat-.03,0]}]),
  oar:()=>model([{shape:rod(.016,.48,8),color:0x1b1c20,turn:across}]),
  chain:()=>model([{shape:new T.BoxGeometry(.008,.008,1),color:0xaeb3b9,place:[0,0,.5]}]),
  treads:()=>{const {y,z,rise,go}=FIT.stepper;return model([-2,-1,0,1].flatMap(i=>[
    {shape:new T.BoxGeometry(.6,.03,go),color:0x5d626a,place:[0,y-.015+rise*i,z+go*i]},{shape:new T.BoxGeometry(.6,.17,.02),color:0x131416,place:[0,y-.115+rise*i,z-.11+go*i]},
    {shape:new T.BoxGeometry(.6,.032,.02),color:0xa81d2a,place:[0,y-.013+rise*i,z-.115+go*i]}]))},
  // Ragged flat patches with drops around them.
  foam:()=>{
    const rnd=random(41),parts=[];
    for(let i=0;i<15;i++){
      const far=i<4?.05*i:.13+.17*rnd(),a=i*2.4+rnd(),size=i<4?.1-.012*i:.012+.022*rnd();
      const shape=new T.CircleGeometry(1,13),q=shape.attributes.position;
      for(let k=1;k<q.count-1;k++){const r=.62+.5*rnd();q.setXY(k,q.getX(k)*r,q.getY(k)*r)}
      q.setXY(q.count-1,q.getX(1),q.getY(1));
      parts.push({shape,color:0xf2f8f9,place:[far*Math.cos(a),.001*i,1.25*far*Math.sin(a)],turn:[-PI/2,0,0],size:[size,size*1.2,1]})
    }
    return model(parts)
  }
};
// WebGL 2 draws a room into a target that holds display values, so encode the
// color here. WebGPU does that on its own and never reads this.
function unlit(more){
  const m=new T.MeshBasicMaterial({vertexColors:true,...more});
  m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <colorspace_fragment>','gl_FragColor.rgb=sqrt(max(gl_FragColor.rgb,vec3(0.)));')};
  return m
}
const wanted={rally:{racquet:1,pellet:1},bike:{crank:1,pedal:2},elliptical:{link:2,pole:2},row:{saddle:1,oar:1,chain:1},step:{treads:1},bench:{bar:1},shoot:{ball:1},skate:{skate:2},swim:{foam:3}};

/** One mesh per shape and room holds that thing for everyone in view, so a
 * class of bikes costs as many draw calls as one. */
export class Props{
  shapes=new Map();material=unlit();spray=unlit({transparent:true,opacity:.62,depthWrite:false});
  constructor(scene,people=24){this.scene=scene;this.people=people}
  shape(name){
    let m=this.shapes.get(name);
    if(!m){
      // Nobody holds more than three of a kind.
      m=new T.InstancedMesh(make[name](),name==='foam'?this.spray:this.material,this.people*3);
      m.name='Gym '+name;m.frustumCulled=false;m.count=0;m.visible=false;
      this.shapes.set(name,m);this.scene.add(m)
    }
    return m
  }
  // Every frame: clear, show each person in view, flush.
  clear(){for(const m of this.shapes.values())m.count=0}
  show(actor){
    for(const name in actor.gear)for(const matrix of actor.gear[name]){
      const m=this.shape(name);
      if(m.count<m.instanceMatrix.count)m.setMatrixAt(m.count++,whole.multiplyMatrices(actor.mesh.matrix,matrix))
    }
  }
  flush(){for(const m of this.shapes.values()){m.visible=m.count>0;m.instanceMatrix.needsUpdate=m.visible}}
  outfit(actor,o){
    const need=o.act==='lift'?o.move==='curl'?{bell:2}:{[o.move==='press'?'light':'bar']:1}:wanted[o.act];
    if(!need)return;
    const props=actor.gear={};
    for(const [name,n] of Object.entries(need)){
      this.shape(name);
      props[name]=Array.from({length:n},()=>new T.Matrix4())
    }
  }
  place(actor,e){
    const g=actor.gear,m=actor.matrices;
    if(!g)return;
    if(g.racquet){g.racquet[0].copy(e.racquet);g.pellet[0].makeScale(1,1,1).setPosition(e.pellet??nowhere)}
    const held=g.bar||g.light;
    if(held)held[0].makeTranslation(e.bar);
    g.bell?.forEach((b,i)=>b.copy(m[i?'rear':'front']).multiply(quarter).setPosition(e.bells[i]));
    if(g.ball)g.ball[0].makeRotationX(e.held?.4:-e.ball.y*3).setPosition(e.ball);
    g.skate?.forEach((b,i)=>b.copy(m[i?'rshoe':'lshoe']));
    if(g.crank){
      const {y,z,r}=FIT.bike.crank;
      g.crank[0].makeRotationX(-e.turn).setPosition(0,y,z);
      g.pedal.forEach((b,i)=>{
        const a=e.turn+(i?PI:0);
        b.copy(m[i?'rshoe':'lshoe']).setPosition((i?1:-1)*.115,y+r*Math.sin(a),z+r*Math.cos(a))
      })
    }
    g.link?.forEach((b,i)=>{const l=e.links[i],s=i?1:-1;b.makeRotationX(-l.slope).setPosition(s*FIT.elliptical.x,l.y,l.z)});
    g.pole?.forEach((b,i)=>{const {x,y,z}=FIT.elliptical.pole;b.makeRotationX(e.links[i].pole).setPosition((i?1:-1)*x,y,z)});
    if(g.oar){
      const {y,z}=FIT.rower.chain,d=Math.hypot(y-e.grip.y,z-e.grip.z);
      g.saddle[0].makeTranslation(0,0,e.seat);g.oar[0].makeTranslation(e.grip);
      g.chain[0].makeRotationX(-Math.asin((y-e.grip.y)/d)).multiply(pull.makeScale(1,1,d)).setPosition(e.grip)
    }
    if(g.treads){const {rise,go}=FIT.stepper;g.treads[0].makeTranslation(0,-rise*e.tread,-go*e.tread)}
    g.foam?.forEach((b,i)=>{
      // White water at the kicking feet and where a hand goes in.
      const side=i?1:-1,f=(((e.foam/(2*PI)+(i===2?.5:0))%1)+1)%1;
      const k=i?Math.max(0,1-Math.abs(f-.03-(f>.5?1:0))*7):.8+.2*Math.sin(e.foam*6);
      b.makeScale(k*(i?1:1.9),k,k*(i?1:2.1)).setPosition(i?(i===2?.2:-.2):0,.014,i?.98:-.93)
    })
  }
  dispose(){for(const m of this.shapes.values()){m.removeFromParent();m.geometry.dispose();m.dispose()}this.material.dispose();this.spray.dispose()}
}
const pull=new T.Matrix4(),whole=new T.Matrix4();
const nowhere=new T.Vector3(0,-50,0);
const quarter=new T.Matrix4().makeRotationY(PI/2);
