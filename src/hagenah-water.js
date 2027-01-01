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

// Welcome Plaza circular carved dark-granite ripple fountain at Alumni Park.
// Sheet flow over concentric granite ripples reflects the sky & Memorial Union;
// freezes into frosted charcoal granite & ice crystals in winter.
export const alumniPoolShader=`
uniform float fountainTime;
vec3 alumniFountainPool(vec3 viewDir,vec3 geomN){
  vec2 p=vP.xz-vec2(${welcomeFountain.x},${welcomeFountain.z});
  float r=length(p);
  float stamp=max(length(dFdx(p)),length(dFdy(p)));
  float frozen=max(smoothstep(.04,.16,climate.z),smoothstep(.45,.75,foliageYear.x));
  float phase=fountainTime*(1.-frozen);
  vec2 radial=p/max(.12,r);
  vec2 swell=tex(31.,1.15*p-radial*.28*phase).rg-.5;
  vec2 grain=tex(37.,4.2*p).rg-.5;
  float rippleWave=sin(34.*r-7.4*phase+2.1*swell.y)+.45*sin(52.*r-10.2*phase+3.4*swell.x);
  float resolve=1.-smoothstep(.018,.11,stamp);
  vec2 slope=(swell*.11+radial*(.068*rippleWave))*resolve*(1.-.88*frozen);
  vec3 n=normalize(geomN+vec3(slope.x,0.,slope.y));
  vec3 ray=reflect(-viewDir,n);
  vec3 reflected=mix(vec3(.13,.15,.16),skybox(ray),smoothstep(-.02,.28,ray.y));
  float shade=visibility(vP,n);
  // Dark speckled polished charcoal-black granite with concentric carved ridge contrast.
  float ridge=.5+.5*cos((r-.62)*23.5);
  vec3 granite=vec3(.085,.094,.104)*(1.+.28*grain.r*resolve+.22*ridge);
  granite*=.68+.32*shade;
  float fresnel=mix(.14,.05,frozen)+mix(.76,.22,frozen)*pow(1.-sat(dot(n,viewDir)),3.5);
  vec3 wet=mix(granite,reflected,fresnel);
  wet+=vec3(.96,.90,.78)*shade*pow(sat(dot(ray,sun)),180.)*directPower()*(1.-.75*frozen);
  // Delicate white aerated sheet collar around the central UW crest bezel & outer catch edge.
  float collar=(1.-smoothstep(.0,.14,abs(r-${welcomeFountain.nozzleRadius})))*(1.-frozen);
  float edgeFoam=(1.-smoothstep(.0,.11,abs(r-${(welcomeFountain.radius-.14).toFixed(2)})))*(1.-frozen);
  float bubbles=tex(31.,p*5.5-radial*.45*phase).b;
  wet+=vec3(.36,.40,.43)*(collar*.75+edgeFoam*.38)*smoothstep(.30,.70,bubbles+swell.r*.35);
  // Subtle warm under-lip architectural reflection at dusk/night.
  wet+=vec3(.055,.042,.028)*climate.y*(.25+.75*(1.-smoothstep(.60,1.92,r)));
  // Frosted ice sheen & light snow dusting when winter/snow arrives.
  vec3 ice=mix(granite*1.15+vec3(.14,.18,.22)*fresnel,vec3(.82,.86,.91),smoothstep(.2,.85,climate.z)*(.45+.35*ridge));
  return mix(wet,ice,frozen);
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

  // Welcome Plaza circular granite fountain radial water jets (12 curved jets + mist).
  const ag=new T.BufferGeometry(),aCount=1400,aSeed=new Float32Array(aCount*3);
  for(let i=0;i<aCount;i++){
    aSeed[3*i]=(i*.754877666)%1;
    aSeed[3*i+1]=(i*.569840291)%1;
    aSeed[3*i+2]=(i*.414213562)%1
  }
  ag.setAttribute('position',new T.BufferAttribute(aSeed,3));
  ag.boundingSphere=new T.Sphere(new T.Vector3(0,.85,0),2.05);
  const au={t:clock,scale:{value:1},plantWind:{value:new T.Vector2()},night:{value:0}};
  const aMat=new T.ShaderMaterial({uniforms:au,transparent:true,depthWrite:false,
    vertexShader:`
    uniform float t,scale,night;
    uniform vec2 plantWind;
    varying vec4 tint;
    void main(){
      float jetIdx=floor(position.x*12.);
      float spread=(fract(position.x*12.)-.5)*.11;
      float a=jetIdx*(6.283185/12.)+spread;
      float lift=2.15+.62*position.z;
      float duration=(lift+sqrt(lift*lift+19.62*${welcomeFountain.nozzle-welcomeFountain.water}))/9.81;
      float age=fract(position.y+t/duration);
      float s=age*duration;
      vec3 p=vec3(0.,${welcomeFountain.nozzle}+s*(lift-4.905*s),0.);
      float reach=.62+.52*position.z;
      p.xz=(${welcomeFountain.nozzleRadius}+reach*age)*vec2(sin(a),cos(a))+plantWind.xy*.045*age*age;
      vec4 eye=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*eye;
      float width=mix(.032,.016,smoothstep(.08,.82,age));
      float size=width*scale/max(.12,-eye.z);
      gl_PointSize=clamp(size,1.02,10.);
      float sunlit=.92+.14*cos(2.*a+s*7.);
      vec3 dayCol=vec3(.86,.94,1.)*sunlit;
      vec3 nightCol=vec3(.92,.84,.72)*.72;
      tint=vec4(mix(dayCol,nightCol,night),min(1.,size)*(.42+.34*age));
    }`,
    fragmentShader:`
    varying vec4 tint;
    void main(){
      vec2 q=gl_PointCoord*2.-1.;
      gl_FragColor=vec4(tint.rgb,tint.a*(1.-smoothstep(.12,1.,dot(q,q))));
    }`});
  const alumniSpray=new T.Points(ag,aMat);
  alumniSpray.name='Alumni Park fountain spray';
  alumniSpray.position.set(welcomeFountain.x,welcomeFountain.y,welcomeFountain.z);
  alumniSpray.renderOrder=6;
  scene.add(alumniSpray);

  function update(camera,time,height,reduce){
    const winter=(light.u.climate?.value?.z??0)>.05||(light.u.foliageYear?.value?.x??0)>.5;
    clock.value=reduce?0:time;
    const scaleVal=.5*height*camera.projectionMatrix.elements[5];
    const nightVal=light.u.climate.value.y;

    const distance=spray.position.distanceTo(camera.position);
    spray.visible=distance<88;
    if(spray.visible){
      windAt(time,hagenah.x,hagenah.z,gust);
      u.plantWind.value.set(gust.x,gust.z).multiplyScalar(reduce?0:1/cruiseWind);
      u.night.value=nightVal;
      u.scale.value=scaleVal;
      g.setDrawRange(0,Math.round(count*(1-.84*T.MathUtils.smoothstep(distance,15,75))))
    }

    const aDist=alumniSpray.position.distanceTo(camera.position);
    alumniSpray.visible=!winter&&aDist<85;
    if(alumniSpray.visible){
      windAt(time,welcomeFountain.x,welcomeFountain.z,gust);
      au.plantWind.value.set(gust.x,gust.z).multiplyScalar(reduce?0:1/cruiseWind);
      au.night.value=nightVal;
      au.scale.value=scaleVal;
      ag.setDrawRange(0,Math.round(aCount*(1-.84*T.MathUtils.smoothstep(aDist,14,72))))
    }
  }
  return {points:spray,alumniPoints:alumniSpray,update}
}
