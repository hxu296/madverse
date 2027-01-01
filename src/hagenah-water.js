import * as T from 'three';
import {cruiseWind} from './sailing-rules.js';
import {windAt} from './wind.js';
import {hagenah} from './hagenah-site.js';
import {welcomeFountain} from './alumni-park-site.js';

// Filter the short capillary waves before they turn into one-pixel glints.
// The pool floor is visible near normal incidence. The reflection catches
// the sky, while the low return is tinted by the bronze and stone.
export const poolShader=`
uniform float fountainTime;
vec3 hagenahPool(vec3 viewDir){
  vec2 p=vP.xz-vec2(${hagenah.x},${hagenah.z});
  float r=length(p);
  float stamp=max(length(dFdx(p)),length(dFdy(p)));
  float phase=fountainTime;
  vec2 swell=tex(31.,.38*p+vec2(.025,-.039)*phase).rg-.5;
  vec2 crossWave=tex(37.,.76*p+vec2(-.053,.017)*phase).rg-.5;
  float rings=sin(28.*r-6.7*phase+2.4*swell.y)+.5*sin(37.*r-8.*phase+5.*swell.x);
  vec2 slope=(swell*.29+crossWave*.152+.059*rings*p/max(.25,r))*(1.-smoothstep(.025,.15,stamp));
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  vec3 ray=reflect(-viewDir,n);
  vec3 reflected=mix(vec3(.19,.216,.18),skybox(ray),smoothstep(.05,.27,ray.y));
  vec2 uv=(p+.044*slope)*16.;
  vec2 grid=abs(fract(uv)-.5);
  float line=smoothstep(.42,.5,max(grid.x,grid.y));
  float fleck=(hash12(floor(uv))-.5)*.19-.14*line;
  float shade=visibility(vP,vec3(0.,1.,0.));
  vec3 stone=vec3(.382,.398,.312)*(1.+fleck*(1.-smoothstep(.01,.046,stamp))+.26*swell.r);
  stone*=.79+.21*shade;
  float fresnel=.068+.74*pow(1.-sat(dot(n,viewDir)),4.);
  vec3 water=mix(stone,reflected,fresnel);
  water+=vec3(.93,.85,.69)*shade*pow(sat(dot(ray,sun)),216.)*directPower();
  float foam=1.-smoothstep(.0,.66,abs(r-1.08+swell.x*.61));
  float bubbles=tex(31.,p*3.8+.23*phase).b;
  water+=vec3(.23,.25,.25)*foam*smoothstep(.36,.72,bubbles+crossWave.r*.42);
  return water*(1.-.44*smoothstep(4.09,4.31,r));
}
`;

// Welcome Plaza circular carved single-block granite ripple sculpture at Alumni Park.
// Alternating mirror-polished obsidian-black wet troughs and honed speckled salt-and-pepper
// grey granite crests, with a calm glassy sheet of water gently welling over the central
// stainless medallion rim (no vertical spray jets). Freezes cleanly in winter.
const rIn=welcomeFountain.bezelOuter;
const rSpan=(welcomeFountain.radius-rIn).toFixed(3);
export const alumniPoolShader=`
uniform float fountainTime;
vec3 alumniFountainPool(vec3 viewDir,vec3 geomN){
  vec2 p=vP.xz-vec2(${welcomeFountain.x},${welcomeFountain.z});
  float r=length(p);
  float stamp=max(length(dFdx(p)),length(dFdy(p)));
  float frozen=max(smoothstep(.04,.16,climate.z),smoothstep(.45,.75,foliageYear.x));
  float phase=fountainTime*(1.-frozen);
  vec2 radial=p/max(.12,r);
  float t=clamp((r-${rIn})/${rSpan},0.,1.);
  // Dual-finish concentric bands: honed speckled grey crests vs mirror-polished black troughs.
  float bandPhase=t*25.13274-.55;
  float honed=smoothstep(.04,.64,cos(bandPhase))*smoothstep(0.,.05,t)*(1.-smoothstep(.90,1.,t));
  float resolve=1.-smoothstep(.014,.095,stamp);
  // Calm glassy outward sheet-flow micro-ripples (stronger in mirror troughs).
  vec2 swell=tex(31.,1.1*p-radial*.18*phase).rg-.5;
  float flowWave=sin(40.*r-4.2*phase+1.6*swell.y)+.4*sin(64.*r-6.1*phase+2.2*swell.x);
  vec2 slope=(swell*.045+radial*(.028*flowWave))*resolve*(1.-.55*honed)*(1.-.92*frozen);
  vec3 n=normalize(geomN+vec3(slope.x,0.,slope.y));
  vec3 ray=reflect(-viewDir,n);
  // Mirror reflections catch both the clear sky and the warm cream limestone plaza/Memorial Union.
  vec3 warmHorizon=mix(vec3(.24,.22,.19),vec3(.68,.63,.54),smoothstep(-.18,.12,ray.y)*smoothstep(.35,-.5,ray.x));
  vec3 reflected=mix(warmHorizon,skybox(ray),smoothstep(.02,.24,ray.y));
  float shade=visibility(vP,n);
  // High-frequency salt-and-pepper granite crystal speckle on the honed grey bands.
  vec2 texGrain=tex(37.,5.6*p).rg-.5;
  float crystal=(hash12(floor(p*82.))-.5)*.38+(hash12(floor(p*168.))-.5)*.22;
  float speckle=(crystal+texGrain.r*.30)*resolve;
  vec3 polishedBlack=vec3(.024,.028,.034)*(1.+.22*texGrain.g*resolve);
  vec3 honedGrey=vec3(.265,.278,.295)*(1.+speckle);
  vec3 granite=mix(polishedBlack,honedGrey,honed)*(.62+.38*shade);
  float nv=sat(dot(n,viewDir));
  float fPolished=mix(.22,.06,frozen)+mix(.76,.22,frozen)*pow(1.-nv,2.8);
  float fHoned=mix(.06,.02,frozen)+mix(.34,.10,frozen)*pow(1.-nv,3.6);
  float fresnel=mix(fPolished,fHoned,honed);
  vec3 wet=mix(granite,reflected,fresnel);
  float specPow=mix(260.,72.,honed);
  float specGain=mix(1.15,.30,honed)*(1.-.78*frozen);
  wet+=vec3(.98,.94,.86)*shade*pow(sat(dot(ray,sun)),specPow)*directPower()*specGain;
  // Subtle glistening water film meniscus gently welling over the stainless bezel rim.
  float weir=(1.-smoothstep(.0,.055,abs(r-${(rIn+.012).toFixed(3)})))*(1.-frozen);
  wet+=vec3(.30,.34,.38)*weir*(.55+.45*sin(phase*4.+r*30.));
  // Subtle warm dark-granite night sheen (never washed out).
  wet+=vec3(.032,.026,.018)*climate.y*(1.-.5*honed);
  // Frosted winter stone with light snow tucked into the concentric troughs.
  vec3 frost=mix(granite*1.12+vec3(.12,.15,.19)*fresnel,vec3(.84,.88,.93),smoothstep(.15,.80,climate.z)*(.55-.35*honed));
  return mix(wet,frost,frozen);
}
`;

// Ballistic droplets share a static seed buffer. Evaluate age, gravity and
// wind entirely in the vertex shader. No CPU particle simulation or shadows.
export function createSpray(scene,light){
  const g=new T.BufferGeometry(),count=3600,seed=new Float32Array(count*3);
  for(let i=0;i<count;i++){
    seed[3*i]=(i*.754877666)%1;
    seed[3*i+1]=(i*.569840291)%1;
    seed[3*i+2]=(i*.414213562)%1
  }
  g.setAttribute('position',new T.BufferAttribute(seed,3));
  g.boundingSphere=new T.Sphere(new T.Vector3(0,1.3,0),2.65);
  const clock=light.u.fountainTime=light.u.fountainTime||{value:0},gust={};
  const u={t:clock,scale:{value:1},plantWind:{value:new T.Vector2()},night:{value:0}};
  const mat=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
    vertexShader:`
    uniform float t,scale,night;
    uniform vec2 plantWind;
    varying vec4 tint;
    void main(){
      float a=position.x*6.283185;
      float lift=5.68+1.28*position.z;
      float duration=(lift+sqrt(lift*lift+19.62*${hagenah.nozzle-hagenah.water}))/9.81;
      float age=fract(position.y+t/duration);
      float s=age*duration;
      vec3 p=vec3(0.,${hagenah.nozzle}+s*(lift-4.905*s),0.);
      float endRadius=.76+.64*position.z+.14*sin(9.*a);
      p.xz=(.035+endRadius*age)*vec2(cos(a),sin(a))+plantWind.xy*.11*age*age;
      vec4 eye=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*eye;
      float width=mix(.047,.022,smoothstep(.09,.81,age));
      float size=width*scale/max(.12,-eye.z);
      gl_PointSize=clamp(size,1.04,13.);
      float sunlit=.91+.17*cos(2.*a+s*8.);
      tint=vec4(vec3(.83,.925,1.)*sunlit*mix(1.,.26,night),
        min(1.,size)*(.38+.39*age));
    }`,
    fragmentShader:`
    varying vec4 tint;
    void main(){
      vec2 q=gl_PointCoord*2.-1.;
      gl_FragColor=vec4(tint.rgb,tint.a*(1.-smoothstep(.12,1.,dot(q,q))));
    }`});
  const spray=new T.Points(g,mat);
  spray.name='Hagenah fountain spray';
  spray.position.set(hagenah.x,hagenah.y,hagenah.z);
  spray.renderOrder=6;
  scene.add(spray);
  function update(camera,time,height,reduce){
    clock.value=reduce?0:time;
    const distance=spray.position.distanceTo(camera.position);
    spray.visible=distance<88;
    if(!spray.visible)return;
    windAt(time,hagenah.x,hagenah.z,gust);
    u.plantWind.value.set(gust.x,gust.z).multiplyScalar(reduce?0:1/cruiseWind);
    u.night.value=light.u.climate.value.y;
    u.scale.value=.5*height*camera.projectionMatrix.elements[5];
    g.setDrawRange(0,Math.round(count*(1-.84*T.MathUtils.smoothstep(distance,15,75))))
  }
  return {points:spray,update}
}
