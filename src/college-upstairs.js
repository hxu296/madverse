import * as T from 'three';
import {origin,angle,floor,pose} from './college-plan.js';
import {upper} from './college-upper-plan.js';
import {mat} from './college-frame.js';
import {collegeMaterials} from './college-material.js';
import {contacts} from './college-contact.js';
import {sealGround} from './college-seams.js';
import {upperReveals} from './college-courtyard.js';
import {drawSigns,drawBoard,signSize} from './college-upper-signs.js';
import {Batch} from './mesh.js';

// Letters are drawn on this device, so there is no picture to load.
function lettering(draw,name){
  const canvas=typeof document!=='undefined'&&document.createElement('canvas');
  const sheet=canvas?new T.CanvasTexture(draw(canvas,name)):new T.DataTexture(new Uint8Array(4),1,1);
  sheet.name='College Library · '+(name||'lettering');
  sheet.flipY=false;sheet.colorSpace=T.NoColorSpace;
  sheet.generateMipmaps=true;sheet.minFilter=T.LinearMipmapLinearFilter;
  sheet.anisotropy=4;sheet.needsUpdate=true;
  return sheet
}

// Tells visitors on the first floor what is upstairs. It hangs beside the
// elevator doors.
export function directory(owned){
  const [w,h]=signSize('up'),map=lettering(drawBoard,'up'),geometry=new T.PlaneGeometry(w,h);
  const board=new T.Mesh(geometry,new T.ShaderMaterial({
    name:'College Library · directory',uniforms:{map:{value:map}},toneMapped:false,
    vertexShader:`varying vec2 st;void main(){st=vec2(uv.x,1.-uv.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D map;varying vec2 st;void main(){gl_FragColor=vec4(texture2D(map,st).rgb*.93,1.);}`
  }));
  owned.push(map);
  const at=pose(-18.95,20.56-.112);
  board.name='College Library · directory';
  board.position.set(at.x,floor+1.62,at.z);board.rotation.y=Math.PI-angle;
  return board
}

// The second floor has three light sheets of its own. All other surfaces
// come from the first floor, which is already here.
const names=['light','sun','probes'];
export async function furnish({root,outdoors,model,maps,load,piece,compact,afternoon,light,owned,open}){
  const loads=await Promise.allSettled(names.map(name=>load('2f-'+name)));
  const fresh=loads.flatMap(r=>r.value??[]),own={};
  try{
    const failed=loads.find(r=>r.status==='rejected');
    if(failed)throw failed.reason;
    if(!open())throw Error('The library was closed during the ride.');
    for(const [i,name] of names.entries()){
      const tex=own[name]=fresh[i],[w,h]=name==='probes'?[1536,512]:model.size;
      if(tex.image.width!==w||tex.image.height!==h)
        throw Error('The second floor '+name+' sheet has changed. Refresh to reload the library.');
      if(name!=='probes'){
        tex.minFilter=tex.magFilter=T.LinearFilter;tex.generateMipmaps=false
      }
      tex.needsUpdate=true
    }
  }catch(error){
    for(const tex of fresh)tex.dispose();
    throw error
  }
  own.letters=lettering(drawSigns);
  const materials=collegeMaterials(model,{...maps,...own},compact,afternoon);
  owned.push(...fresh,own.letters);
  if(materials.strips)owned.push(materials.strips);
  sealGround(model.pages);
  contacts(materials.solid,light?.visitors,model.seats,[],model.cups,upper);
  const storey=new T.Group();
  storey.name='College Library · second floor';
  storey.position.set(origin.x,upper,origin.z);storey.rotation.y=-angle;
  storey.visible=false;
  for(const page of model.pages)storey.add(piece(page,materials));
  root.add(storey);
  const b=new Batch();upperReveals(b);
  const surrounds=b.mesh(outdoors.getObjectByName('College Library · court').material,false);
  surrounds.name='College Library · upper windows';
  surrounds.frustumCulled=false;surrounds.visible=false;
  outdoors.add(surrounds);
  return {root:storey,surrounds,u:materials.uniforms,cull:look(storey)}
}

// One open room and its lobby, so a view test of each page is enough.
function look(storey){
  const pages=[],windows=[],v=new T.Vector3();
  for(const mesh of storey.children){
    pages.push([mesh,mesh.geometry.boundingBox.clone().expandByScalar(.162)]);
    if(!mesh.userData.glass)continue;
    const {coat,position}=mesh.geometry.attributes;
    for(let i=0;i<position.count;i+=4){
      if(coat.array[i*4+3]!==mat.pane)continue;
      const box=new T.Box3();
      for(let j=i;j<i+4;j++)box.expandByPoint(v.fromBufferAttribute(position,j));
      windows.push(box.expandByScalar(.224))
    }
  }
  const frame=new T.Frustum(),clip=new T.Matrix4();
  return (camera,outside)=>{
    if(!camera?.isPerspectiveCamera){
      outside.visible=true;
      for(const [mesh] of pages)mesh.visible=true;
      return
    }
    storey.updateWorldMatrix(true,false);camera.updateWorldMatrix(true,false);
    clip.copy(camera.projectionMatrix);clip.elements[0]*=.954;clip.elements[5]*=.954;
    clip.multiply(camera.matrixWorldInverse).multiply(storey.matrixWorld);
    frame.setFromProjectionMatrix(clip,camera.coordinateSystem,camera.reversedDepth);
    for(const [mesh,box] of pages)mesh.visible=frame.intersectsBox(box);
    outside.visible=windows.some(box=>frame.intersectsBox(box))
  }
}
