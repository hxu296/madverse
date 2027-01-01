// Baked light of a big building. Every vertex keeps its lamps and its daylight
// apart, so the running game can mix them for the hour in Madison. Encoding
// runs in scripts/venue-bake.mjs, decoding in the game and in tests.
import {asset} from './game-assets.js';

const LIMIT=4,mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);

// Bytes: length of the head, the head as JSON, six planes of light with the
// difference from the previous vertex, then one row of bits per view cell.
export function encodeLight(model,{lamp,day,view}){
  const n=model.vertices,planes=[];
  for(const light of [lamp,day]){
    const level=new Uint8Array(n),red=new Uint8Array(n),blue=new Uint8Array(n);
    for(let i=0;i<n;i++){
      const [r,g,b]=[light[3*i],light[3*i+1],light[3*i+2]],sum=r+g+b;
      level[i]=Math.round(255*Math.sqrt(Math.min(1,sum/3/LIMIT)));
      // Dim places have no color worth keeping. Even steps of color look the
      // same and save an eighth of the file.
      red[i]=level[i]<4?42:2*Math.round(63.5*r/sum);blue[i]=level[i]<4?42:2*Math.round(63.5*b/sum)
    }
    planes.push(level,red,blue)
  }
  for(const p of planes)for(let i=n-1;i>0;i--)p[i]=p[i]-p[i-1]&255;
  const {bits,...grid}=view;
  const head=new TextEncoder().encode(JSON.stringify({hash:model.hash,vertices:n,view:grid}));
  const out=new Uint8Array(4+head.length+6*n+bits.length);
  new DataView(out.buffer).setUint32(0,head.length,true);
  out.set(head,4);
  let at=4+head.length;
  for(const p of [...planes,bits]){out.set(p,at);at+=p.length}
  return out
}
export function decodeLight(model,bytes){
  const length=new DataView(bytes.buffer,bytes.byteOffset).getUint32(0,true);
  const head=JSON.parse(new TextDecoder().decode(bytes.subarray(4,4+length))),n=head.vertices;
  if(n!==model.vertices||head.hash!==model.hash)throw Error('The baked light is out of date. Run scripts/venue-bake.mjs again.');
  const result={view:head.view};
  let at=4+length;
  for(const name of ['lamp','day']){
    const light=result[name]=new Float32Array(3*n);
    let level=0,red=0,blue=0;
    for(let i=0;i<n;i++){
      level=level+bytes[at+i]&255;red=red+bytes[at+n+i]&255;blue=blue+bytes[at+2*n+i]&255;
      const sum=3*LIMIT*(level/255)**2;
      light[3*i]=sum*red/127;light[3*i+1]=sum*(127-red-blue)/127;light[3*i+2]=sum*blue/127
    }
    at+=3*n
  }
  result.view.bits=bytes.slice(at);
  return result
}
// Plain light for a building without a file, or after a failed download.
export function plainLight(model){
  const lamp=new Float32Array(3*model.vertices),day=new Float32Array(3*model.vertices);
  let j=0;
  for(const {xyz,norm,count} of model.parts)for(let i=0;i<count;i++,j+=3){
    const y=xyz[3*i+1]-(model.plan.levels.findLast(l=>l.y<=xyz[3*i+1]+.05)?.y??0);
    const k=.7+.2*norm[3*i+1]+.07*norm[3*i]+.05*norm[3*i+2]-.16*Math.max(0,1-y/.9)*(1-Math.abs(norm[3*i+1]));
    lamp[j]=k*.86;lamp[j+1]=k*.84;lamp[j+2]=k*.79;day[j]=k*.13;day[j+1]=k*.14;day[j+2]=k*.16
  }
  return {lamp,day,view:null}
}
export async function loadLight(model,path){
  if(!path)return plainLight(model);
  try{
    return decodeLight(model,await asset(path,async reply=>new Uint8Array(
      await new Response(reply.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())))
  }catch(error){console.warn(error);return plainLight(model)}
}

// What the clock and the weather on campus mean for a room. light is the
// campus light, which src/climate.js keeps current for visitors indoors too.
export function hour(light){
  const u=light?.u,cloud=u?.climate.value.x??0,night=u?.climate.value.y??0,dusk=u?.dusk.value.z??0;
  const key=u?.keyLight.value,sun=key?key.y>.5?0:1-key.x:1;
  const bright=(1-night)**1.6*(.42+.58*sun)*(1-.3*dusk);
  const sky=(clear,gray,low,dark)=>mix(mix(mix(clear,gray,cloud),low,dusk*(1-.7*cloud)),dark,night**.7);
  return {night,cloud,dusk,bright,
    lamp:mix([.9,.9,.9],[1,.985,.96],night),
    day:mix(mix([1,1,1],[1.16,.84,.66],dusk),[.5,.7,1.2],night).map(x=>x*Math.max(.012,bright)),
    zenith:sky([.15,.36,.8],[.5,.57,.65],[.13,.19,.42],[.003,.006,.017]),
    horizon:sky([.68,.86,1.05],[.74,.79,.85],[1.25,.62,.36],[.022,.03,.055]),
    ground:mix(mix([1,1,1],[1.05,.8,.68],dusk),[.35,.5,.9],night).map(x=>x*Math.max(.035,bright))}
}

// Mixes the light of one mesh at a time. A new hour reaches the whole building
// within a second, without a long frame.
export class VenueLight{
  constructor(model,baked){
    this.baked=baked;this.queue=[];this.items=[];
    let start=0;
    for(const part of model.parts){
      this.items.push({part,start,color:new Float32Array(3*part.count)});start+=part.count
    }
  }
  paint({part,start,color},{lamp:L,day:D}){
    const {lamp,day}=this.baked,{paint,glow,count}=part;
    for(let i=0,j=3*start;i<count;i++)for(let k=0;k<3;k++,j++){
      const at=3*i+k;
      if(glow[i]){color[at]=paint[at]*glow[i];continue}
      // Roll off the brightest spots before the camera does.
      const x=lamp[j]*L[k]+day[j]*D[k];
      color[at]=paint[at]*(x>.65?.65+(x-.65)/(1+1.3*(x-.65)):x)
    }
    if(part.mesh)part.mesh.geometry.attributes.color.needsUpdate=true;
    if(part.shared)part.shared.needsUpdate=true
  }
  set(now){
    this.now=now;this.queue=[];
    for(const item of this.items)this.paint(item,now)
  }
  update(light){
    if(this.queue.length){this.paint(this.queue.shift(),this.now);return false}
    const next=hour(light),far=(a,b)=>a.some((x,i)=>Math.abs(x-b[i])>.012+.02*x);
    if(!far(next.day,this.now.day)&&!far(next.lamp,this.now.lamp)&&!far(next.horizon,this.now.horizon))return false;
    this.now=next;
    // Meshes in view come first.
    this.queue=[...this.items].sort((a,b)=>b.part.mesh.parent.visible-a.part.mesh.parent.visible);
    return true
  }
}
