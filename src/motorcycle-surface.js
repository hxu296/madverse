// Finish of the motorcycle outside: enamel, plastic, metal, rubber, lamps and
// the clear parts. One shader for all of them, like the cars on the street.
import {common,material} from './light.js';

// A cheap world for glossy parts: road, tree line and the game's own sky.
export const surroundings=`
vec3 around(vec3 r,float sh){
  float a=atan(r.z,r.x)*.63662;
  vec3 leaves=textureLod(palette,vec3(vec2(a,r.y)*.88+.0189*vP.xz,31.),2.4).rgb;
  float line=.16+(leaves.g-.51)*.58+.083*sin(14.*a);
  vec3 soil=mix(vec3(.126,.115,.105),vec3(.536,.538,.507),.376+leaves.r*.316);
  vec3 trees=vec3(.117,.121,.115)+vec3(.179,.131,.05)*leaves.b;
  vec3 land=mix(soil,trees,smoothstep(-.274,-.015,r.y))*(.44+.53*sh);
  return mix(land,skybox(r)*(.676+.27*sh),smoothstep(-.086,.072,r.y-line));
}
vec3 sunColor(){return mix(vec3(1.,.932,.82),vec3(1.077,.827,.587),lowSun());}`;

// White on red: a blaze from the lamps over the nose and the tank, and a slash
// along the leading edge of each flank. p is the place on the machine.
export const livery=`
vec3 livery(vec3 b,vec3 p){
  const vec3 pale=vec3(.914,.906,.882);
  float x=abs(p.x),wide=.030+.012*smoothstep(.70,.86,p.z),e=max(fwidth(x),.0004);
  float top=step(.775,p.y+step(.5,p.z)),outer=smoothstep(wide-e,wide+e,x);
  b=mix(b,pale,(1.-outer)*top);
  b=mix(b,vec3(.10,.10,.11),outer*(1.-smoothstep(wide+.005-e,wide+.005+e,x))*top);
  float cut=dot(p.zy-vec2(.684,.780),vec2(.826,-.565)),f=max(fwidth(cut),.0004);
  float flank=step(.17,x)*step(p.y,.835)*step(.33,p.z)*step(.36,p.y);
  b=mix(b,pale,flank*smoothstep(-.050-f,-.050+f,cut)*(1.-smoothstep(-.030-f,-.030+f,cut)));
  return mix(b,pale,flank*smoothstep(-.062-f,-.062+f,cut)*(1.-smoothstep(-.057-f,-.057+f,cut)));
}`;

const shared=`
varying vec3 vP,vN,vL,vColor;
varying vec2 vUv;
flat varying float vTile;`;
const vertex=shared+`
attribute vec3 tint;
attribute float tile,joint;
uniform mat4 moves[4];
void main(){
  mat4 m=moves[int(joint+.5)];
  vec4 p=modelMatrix*(m*vec4(position,1.));
  vP=p.xyz;vL=position;vN=mat3(modelMatrix)*(mat3(m)*normal);
  vColor=tint;vUv=uv;vTile=tile;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const fragment=common+shared+surroundings+livery+`
uniform vec3 dye; // helmet
void main(){
  int id=int(vTile+.5);
  vec3 n=normalize(vN),b=vColor,p=vP;
  vec3 V=normalize(cameraPosition-p);
  bool lining=!gl_FrontFacing;
  if(lining)n=-n;
  vec2 uv=vUv;
  float near=1.-smoothstep(5.,16.,distance(cameraPosition,p));
  float coat=0.,spec=.08,power=24.,glow=0.,opacity=1.;
  if(id==1||id==14||id==19){ // enamel
    coat=.055;spec=.5;power=190.;
    if(id==1&&b.r>b.g*2.)b=livery(b,vL);
    if(id==14){coat=.03;spec=.33;power=70.;}
    if(id==19){
      // The opening for the eyes. The shield is drawn on its own.
      float a=atan(vL.x,vL.z-.012),y=vL.y;
      vec2 q=abs(vec2(a*.13,y-.090))-vec2(.128,.040);
      float port=length(max(q+.022,0.))+min(max(q.x,q.y)+.022,0.)-.022;
      if(port<0.)discard;
      float band=smoothstep(.0,.0015,port-.006),x=abs(vL.x);
      // The same blaze as on the nose, over the crown.
      float e=max(fwidth(x),.0004),blaze=(1.-smoothstep(.026-e,.026+e,x))*step(.11,y);
      b=mix(dye,vec3(.710,.071,.106),blaze);
      b=mix(vec3(.05),b,band);
      b=mix(b,vec3(.055,.057,.063),1.-smoothstep(-.084,-.080,y));
      coat=.05*band;spec=.42;
    }
  }else if(id==2){spec=.10;power=16.;coat=.012;} // moulded plastic
  else if(id==3){spec=.17;power=26.;coat=.015;b*=.93+.14*tex(31.,vL.zy*9.+vL.x*3.).g;} // cast metal
  else if(id==4){spec=.05;power=10.;}
  else if(id==5){spec=.6;power=54.;coat=.30;b*=.80;} // bare metal
  else if(id==18){ // tire
    float r=uv.y,x=abs(vL.x),a=uv.x*6.28318;
    float cut=fract(a*4.4563+x*17.+step(0.,vL.x)*.5);
    float groove=smoothstep(.0,.03,cut-.04)*(1.-smoothstep(.0,.03,cut-.13));
    groove*=smoothstep(.010,.014,x)*(1.-smoothstep(.046,.052,x))*smoothstep(.272,.279,r);
    b*=1.-.55*groove*near;
    float ring=(1.-smoothstep(.258,.262,r))*smoothstep(.236,.240,r);
    b*=1.+.16*ring*step(.6,fract(r*260.))*near;
    b*=.9+.2*smoothstep(.27,.30,r);
    spec=.055;power=9.;
  }else if(id==9){ // seat
    b*=.86+.32*tex(31.,vL.xz*7.).g;spec=.07;power=8.;
  }else if(id==10){ // radiator
    float line=.5+.5*sin(vL.y*690.);
    b*=mix(.62,.34+.62*line,near);b*=.75+.25*sin(vL.x*1500.)*near;spec=.05;
  }else if(id==11){ // drilled brake disc
    float r=uv.y,row=floor((r-.001)/.0118),c=.001+(row+.5)*.0118,k=floor(6.28318*c/.027);
    float along=(fract(uv.x*k+row*.37)-.5)*6.28318*c/k;
    float hole=1.-smoothstep(.0030,.0040,length(vec2(along,r-c)));
    b*=1.-.80*hole*near;
    b*=.72+.20*pow(abs(sin(uv.x*6.28318+1.1+n.x)),6.);
    spec=.5;power=30.;coat=.20*(1.-hole);
  }else if(id==13){b*=.55+.45*smoothstep(-.2,.5,sin(vL.z*395.))*near+.2*(1.-near);spec=.2;}
  else if(id==12){ // blank campus plate with a red band
    vec2 q=min(uv,1.-uv);
    b=mix(vec3(.90,.91,.89),vec3(.66,.10,.12),smoothstep(.80,.81,uv.y));
    b*=.72+.28*smoothstep(.02,.03,min(q.x*1.75,q.y));spec=.2;power=40.;
  }else if(id==6){ // dark mask, two round lamps and a line of light
    float x=abs(vL.x),y=vL.y;
    float top=mix(.840,.853,smoothstep(0.,.106,x))-.023*smoothstep(.150,.196,x);
    float base=.768+.053*smoothstep(.02,.20,x)+.004*x/.19;
    float line=smoothstep(.0040,.0052,top-y)*(1.-smoothstep(.0098,.0112,top-y))*smoothstep(.010,.014,x)*(1.-smoothstep(.180,.188,x));
    float d=length(vec2(x-.066,(y-.809)*1.06));
    float ring=smoothstep(.0205,.0215,d)*(1.-smoothstep(.0245,.0255,d)),lens=1.-smoothstep(.0195,.0205,d);
    b+=.05*smoothstep(.0,.004,y-base)*(1.-smoothstep(.0,.010,y-base-.004));
    b=mix(b,vec3(.46,.48,.50),ring);
    b=mix(b,mix(vec3(.10,.12,.14),vec3(.55,.60,.66),pow(1.-min(1.,d/.021),2.)),lens);
    b=mix(b,vec3(1.),line);
    b=mix(b,vec3(1.,.995,.97),lens*(1.-.5*smoothstep(.006,.020,d)));
    b+=vec3(.20,.21,.22)*exp(-max(0.,d-.02)*60.);
    glow=max(.06,max(line,lens));spec=.8;power=240.;coat=.10*(1.-max(line,lens));
  }else if(id==7){ // tail lamp
    b=mix(b*vec3(.62,.5,.5),vec3(.78,.07,.05),.35);
    glow=.40;spec=.5;power=120.;coat=.06;
  }else if(id==8){ // turn signals
    b*=.78+.22*sin(vL.z*340.+vL.y*160.);glow=.10;spec=.6;power=170.;coat=.09;
  }else if(id==15){coat=.90;spec=.9;power=400.;b=vec3(.10,.115,.125);}
  else if(id==17){coat=.07;spec=.7;power=240.;}
  else if(id==16){
    vec2 q=min(uv,1.-uv);
    float trim=1.-smoothstep(.006,.020,min(q.x,q.y*1.3));
    float facing=abs(dot(n,V)),film=pow(1.-facing,3.);
    b=mix(vec3(.60,.66,.69),vec3(.90,.94,.95),trim);
    opacity=.10+.34*film+.30*trim;coat=.35+.5*film;spec=.9;power=300.;glow=.3;
  }
  if(lining&&id!=16&&id!=15){b=mix(vec3(.052,.053,.056),b,id==14||id==3||id==5?.8:.06);coat=0.;spec=.03;}
  vec3 R=reflect(-V,n);
  float sh=visibility(p,n),facing=1.-abs(dot(n,V)),F=pow(facing,4.);
  float glint=max(0.,dot(R,sun));
  coat*=1.+(id==5||id==15||id==11?0.:7.*F);
  vec3 c=mix(litAt(b,n,sh,p),b,glow);
  if(coat>.002)c=mix(c,around(R,sh),min(.96,coat));
  c+=spec*pow(glint,power)*sh*sunColor()*(1.-glow*.6);
  gl_FragColor=vec4(fogged(c,p),min(1.,opacity+spec*pow(glint,power)*(id==16?1.:0.)));
}`;

// `own` holds what differs between two motorcycles. The programs are shared.
export function machineFinish(light,own){
  const uniforms={...light.u,...own};
  return [material(uniforms,vertex,fragment),
    material(uniforms,vertex,fragment,{transparent:true,depthWrite:false,forceSinglePass:true})]
}
