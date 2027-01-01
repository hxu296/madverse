import {Frustum,Matrix4} from 'three';
import {hagenah} from './hagenah-site.js';
import {welcomeFountain} from './alumni-park-site.js';

// Share the original droplet phases and the live draw range. Cache ballistic
// constants per instance so the quad's four vertices need no trigonometry
// for their direction or launch velocity.
const sprayWGSL=`
struct Spray {
  mvp:mat4x4f,
  viewport:vec4f, // inverse viewport, projected pixel scale, time
  wind:vec4f      // wind in XZ, night fraction, unused
}
@group(0) @binding(0) var<uniform> spray:Spray;
struct Drop {
  @builtin(position) pos:vec4f,
  @location(0) corner:vec2f,
  @location(1) tint:vec4f
}
@vertex fn drop(@builtin(vertex_index) id:u32,@location(0) dir:vec4f,@location(1) jet:vec4f)->Drop{
  let age=fract(dir.z+spray.viewport.w/jet.y);
  let t=age*jet.y;
  let xz=(.035+jet.z*age)*dir.xy+spray.wind.xy*.11*age*age;
  let y=${hagenah.nozzle}+t*(jet.x-4.905*t);
  let clip=spray.mvp*vec4f(xz.x,y,xz.y,1.);
  let size=mix(.047,.022,smoothstep(.09,.81,age))*spray.viewport.z/max(.12,clip.w);
  let corner=vec2f(f32(id&1u),f32(id>>1u))*2.-vec2f(1.);
  let xy=clip.xy+corner*spray.viewport.xy*clamp(size,1.04,13.)*clip.w;
  let light=(.91+.17*cos(dir.w+8.*t))*mix(1.,.26,spray.wind.z);
  let alpha=min(1.,size)*(.38+.39*age);
  return Drop(vec4f(xy,.5*(clip.z+clip.w),clip.w),corner,vec4f(vec3f(.66,.84,1.)*light*light,alpha));
}
@vertex fn alumniDrop(@builtin(vertex_index) id:u32,@location(0) dir:vec4f,@location(1) jet:vec4f)->Drop{
  let age=fract(dir.z+spray.viewport.w/jet.y);
  let t=age*jet.y;
  let xz=(${welcomeFountain.nozzleRadius}+jet.z*age)*dir.xy+spray.wind.xy*.045*age*age;
  let y=${welcomeFountain.nozzle}+t*(jet.x-4.905*t);
  let clip=spray.mvp*vec4f(xz.x,y,xz.y,1.);
  let size=mix(.032,.016,smoothstep(.08,.82,age))*spray.viewport.z/max(.12,clip.w);
  let corner=vec2f(f32(id&1u),f32(id>>1u))*2.-vec2f(1.);
  let xy=clip.xy+corner*spray.viewport.xy*clamp(size,1.02,10.)*clip.w;
  let sunlit=.92+.14*cos(dir.w+7.*t);
  let dayCol=vec3f(.72,.88,1.)*sunlit*sunlit;
  let nightCol=vec3f(.86,.74,.56)*.62;
  let col=mix(dayCol,nightCol,spray.wind.z);
  let alpha=min(1.,size)*(.42+.34*age);
  return Drop(vec4f(xy,.5*(clip.z+clip.w),clip.w),corner,vec4f(col,alpha));
}
@fragment fn mist(i:Drop)->@location(0) vec4f{
  let alpha=1.-smoothstep(.12,1.,dot(i.corner,i.corner));
  return vec4f(i.tint.rgb,i.tint.a*alpha);
}
`;

function upload(d,attr){
  const data=new Float32Array(attr.count*8);
  for(let i=0;i<attr.count;i++){
    const a=attr.getX(i)*6.283185,seed=attr.getZ(i),lift=5.68+1.28*seed;
    const j=8*i;
    data[j]=Math.cos(a);data[j+1]=Math.sin(a);data[j+2]=attr.getY(i);data[j+3]=2*a;
    data[j+4]=lift;data[j+5]=(lift+Math.sqrt(lift*lift+19.62*(hagenah.nozzle-hagenah.water)))/9.81;
    data[j+6]=.76+.64*seed+.14*Math.sin(9*a)
  }
  const buffer=d.createBuffer({size:data.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
  d.queue.writeBuffer(buffer,0,data);
  return buffer
}

function uploadAlumni(d,attr){
  const data=new Float32Array(attr.count*8);
  for(let i=0;i<attr.count;i++){
    const raw=attr.getX(i),jetIdx=Math.floor(raw*12),spread=(raw*12-jetIdx-.5)*.11;
    const a=jetIdx*(6.283185/12)+spread,seed=attr.getZ(i),lift=2.15+.62*seed;
    const j=8*i;
    data[j]=Math.sin(a);data[j+1]=Math.cos(a);data[j+2]=attr.getY(i);data[j+3]=2*a;
    data[j+4]=lift;data[j+5]=(lift+Math.sqrt(lift*lift+19.62*(welcomeFountain.nozzle-welcomeFountain.water)))/9.81;
    data[j+6]=.62+.52*seed
  }
  const buffer=d.createBuffer({size:data.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
  d.queue.writeBuffer(buffer,0,data);
  return buffer
}

export async function createSpray(d,count=1){
  const module=d.createShaderModule({label:'Fountain spray',code:sprayWGSL});
  const blend={color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'zero',dstFactor:'one'}};
  const buffers=[{arrayStride:32,stepMode:'instance',attributes:[
    {shaderLocation:0,format:'float32x4',offset:0},{shaderLocation:1,format:'float32x4',offset:16}
  ]}];
  const makePipe=entryPoint=>d.createRenderPipelineAsync({
    layout:'auto',multisample:{count},primitive:{topology:'triangle-strip'},
    vertex:{module,entryPoint,buffers},
    fragment:{module,entryPoint:'mist',targets:[{format:'rgba16float',blend}]},
    depthStencil:{format:'depth24plus',depthCompare:'less-equal',depthWriteEnabled:false}
  });
  const [pipeline,alumniPipeline]=await Promise.all([makePipe('drop'),makePipe('alumniDrop')]);
  const data=new Float32Array(24),vp=new Matrix4(),frustum=new Frustum();
  const makeUniform=pipe=>{
    const buf=d.createBuffer({size:data.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    const grp=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:buf}}]});
    return {buf,grp}
  };
  const hagenahU=makeUniform(pipeline),alumniU=makeUniform(alumniPipeline);
  let instances,alumniInstances;

  function drawOne(pass,game,spray,pipe,uniform,getInstances){
    if(!spray?.visible)return;
    const {camera,canvas}=game,{geometry,material}=spray;
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    if(!frustum.setFromProjectionMatrix(vp).intersectsObject(spray))return;
    const vb=getInstances(geometry.attributes.position);
    const u=material.uniforms;
    vp.multiply(spray.matrixWorld).toArray(data);
    data[16]=1/canvas.width;data[17]=1/canvas.height;
    data[18]=.5*canvas.height*camera.projectionMatrix.elements[5];data[19]=u.t.value;
    data[20]=u.plantWind.value.x;data[21]=u.plantWind.value.y;data[22]=u.night.value;
    d.queue.writeBuffer(uniform.buf,0,data);
    pass.setPipeline(pipe);pass.setBindGroup(0,uniform.grp);pass.setVertexBuffer(0,vb);
    pass.draw(4,Math.min(geometry.drawRange.count,geometry.attributes.position.count))
  }
  function draw(pass,game){
    drawOne(pass,game,game.spray?.points,pipeline,hagenahU,attr=>instances??=upload(d,attr));
    drawOne(pass,game,game.spray?.alumniPoints,alumniPipeline,alumniU,attr=>alumniInstances??=uploadAlumni(d,attr));
  }
  return {draw,destroy(){
    instances?.destroy();alumniInstances?.destroy();
    hagenahU.buf.destroy();alumniU.buf.destroy()
  }}
}
