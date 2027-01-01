import {shade} from './mesh.js';
import {capitals,GLASS,CUT_STONE,ENAMEL,IRON_SASH,OAK,MILK_GLASS,BRONZE} from './landmark-surfaces.js';
import {TILE_ROOF} from './building-masonry.js';
import {hipRoof,arch,leafDoor} from './landmark-kit.js';
import {lakeStone} from './district-houses.js';

// Arthur Peabody's 1926 Lakeshore quadrangle: Tripp Residence Hall,
// Adams Residence Hall and Carson Gulley Center (formerly Van Hise
// Refectory). Warm rough-coursed Madison sandstone rubble, pale cream
// upper-storey stucco friezes bordered in red brick, narrow multi-pane
// double-hung windows and deep overhanging red-terracotta tile roofs
// with cream timber brackets and tall stone chimneys.
const adams={
  x:-1004.4,z:-132.9,a:0,
  extra:[34.94,61.11,32.4,61.11,13.5,55],
  rooms:[
    [12.276,[0,1,2,38,34,35]],
    [12.276,[7,8,9,10,11,12,13,14,15,16,17,18]],
    [12.276,[4,5,6,7,18,19,20,21,22,23,24,25,26,27,28,36,3]],
    [9.864,[2,3,36,37,32,33,34,38]],
    [3.461,[32,37,36,28,29,30,31]]
  ],
  gable:27,gableFull:13.10,gableSkip:-1,endWall:28,porch:31,sideDoor:-1,entry:3,
  hips:[
    [6.75,36.52,15.2,38.8,12.22,3.12,.79],
    [30.80,7.53,41.8,16.1,12.22,2.98,.69],
    [23.28,54.20,24.6,15.0,9.82,3.26,.79]
  ],
  ends:[
    [41.60,17.99,71.92,13.36,12.26,3.08,.86,true],
    [29.20,61.12,68.72,6.44,3.46,1.82,.54,false]
  ],
  neck:null,
  chimneys:[[11.42,33.65,15.4],[33.84,5.62,16.1],[46.29,33.54,15.8]]
};
const tripp={
  x:-926.5368,z:-133.9897,a:-.00773,
  extra:[48.218,38.742],
  rooms:[
    [12.246,[0,1,2,15,16,32,33,34,35,36,37]],
    [12.246,[2,3,4,5,6,7,8,9,10,11,12,13,14,15]],
    [12.246,[17,18,19,38,23,24,25,26]],
    [9.814,[19,20,21,22,23,38]],
    [3.129,[26,27,28,29,30,31,32,16,17]]
  ],
  // Edge 33 (v33->v32, 7.70m) and edge 32 (v32->v16, 5.50m) form one
  // collinear 13.20m south gable end; draw it unified from v33 and skip 32.
  gable:33,gableFull:13.20,gableSkip:32,endWall:26,porch:29,sideDoor:30,entry:13,
  hips:[
    [45.45,9.06,55.8,16.0,12.20,3.16,.79],
    [36.46,43.71,38.9,16.0,12.20,3.16,.87],
    [54.53,28.90,13.8,22.0,9.78,3.14,.86]
  ],
  // Gatehouse front gable terminates at z=43.24 (v30/v27), staying clear
  // of the tall west gable end at z=39.10; the recessed neck behind it
  // carries its own low hip roof tucked between the two tall wings.
  ends:[
    [7.94,-.01,39.15,13.26,12.22,3.05,.86,true],
    [11.12,43.24,51.24,8.80,3.13,1.98,.56,false]
  ],
  neck:[13.52,41.25,9.10,4.55,3.13,1.18],
  chimneys:[[22.44,40.84,15.9],[46.63,39.32,15.9],[8.93,15.45,15.8]]
};

const wall=0xebd2aa,plinth=0xd6be98,sand=0xe3d0b0,stucco=0xe5ddd0;
const brickWall=0xdfb2a2,brickTrim=0xb26249,brown=0x4b382c,oakDoor=0x9c6e3c;
const iron=0x2e2a26,sash=0x7c766d,cream=0xf2e2c4,soffit=0xd6bd94;
const terra=0xae654e,red=[1.18,.53,.40];

// Lightweight sill ledge (front + underside, visible from street level).
function sillLedge(m,x,y,w,depth=.17,thick=.12,col=sand){
  const l=x-w*.5,r=x+w*.5,b=y-thick*.5,t=y+thick*.5;
  m.quad([l,b,depth],[r,b,depth],[r,t,depth],[l,t,depth],col,CUT_STONE);
  m.quad([l,b,0],[r,b,0],[r,b,depth],[l,b,depth],shade(col,.76),CUT_STONE)
}

// Single tall vertical multi-pane double-hung dorm window.
function dormWindow(m,x,y,w,h,lod,inStucco=false,arched=false,featured=false){
  if(lod===2)return;
  if(inStucco){
    m.panel(x,y,.022,w+.34,h+.28,brickWall,7)
  }else if(!lod&&featured){
    m.panel(x,y+h*.5+.09,.044,w+.16,.17,brickTrim,CUT_STONE)
  }
  if(!lod&&featured)m.panel(x,y,.036,w+.09,h+.08,iron,ENAMEL);
  m.panel(x,y,.054,w,h,sash,IRON_SASH,2,2);
  if(arched&&!lod){
    arch(m,x,y+h*.5-.02,.048,w*.5,.19,sand,7);
    for(let k=0;k<6;k++){
      const p=t=>[x+w*.5*Math.cos(t),y+h*.5-.02+w*.5*Math.sin(t),.054];
      m.tri([x,y+h*.5-.02,.054],p(k*Math.PI/6),p((k+1)*Math.PI/6),sash,IRON_SASH)
    }
  }
  if(!lod&&featured)sillLedge(m,x,y-h*.5-.06,w+.22,.17,.12,sand);
  else m.panel(x,y-h*.5-.06,.068,w+.20,.12,sand,CUT_STONE)
}

// Wall-mounted black wrought-iron carriage lantern with warm frosted glass.
function lantern(m,x,y,z){
  m.box(x,y,.07+z,.16,.10,.14,iron,BRONZE);
  m.box(x,y-.03,.19+z,.21,.34,.21,iron,ENAMEL);
  m.panel(x,y-.03,.30+z,.14,.25,0xf7deb0,MILK_GLASS);
  m.box(x,y+.18,.19+z,.27,.07,.27,iron,BRONZE)
}

// Projecting cream timber eave bracket along a gable verge.
function gableBracket(m,x,y,z,proj){
  m.box(x,y-.16,z+proj*.44,.18,.22,proj,cream);
  m.tube([x,y-.78,z+.04],[x,y-.22,z+proj*.78],.078,.082,cream,5)
}

// Lightweight 3-face eave corbel (underside + 2 sides; top/back hidden).
function corbel(m,x,y,z,dx,dy,dz){
  const a=x-dx*.5,b=x+dx*.5,lo=y-dy*.5,hi=y+dy*.5,f=z-dz*.5,bk=z+dz*.5;
  m.quad([a,lo,f],[b,lo,f],[b,lo,bk],[a,lo,bk],shade(cream,.86));
  m.quad([a,lo,bk],[a,lo,f],[a,hi,f],[a,hi,bk],cream);
  m.quad([b,lo,f],[b,lo,bk],[b,hi,bk],[b,hi,f],cream)
}

// Deep overhanging hip roof with cream fascia, warm timber soffit and brackets.
function hippedRoof(m,x,z,w,d,h,r,taper,lod){
  const W=w+1.36,D=d+1.36;
  const drop=.68*r*2/Math.min(w,d);
  hipRoof(m,x,h-drop,z,W,D,r+drop,red,TILE_ROOF,taper);
  if(lod)return;
  const eaveY=h-drop;
  // Warm timber soffit underside + crisp cream fascia lip + terracotta drip.
  m.box(x,eaveY-.11,z,W-.14,.16,D-.14,soffit,OAK);
  m.box(x,eaveY-.02,z,W-.02,.13,D-.02,cream);
  m.box(x,eaveY+.06,z,W+.06,.07,D+.06,terra,ENAMEL);
  // Repeating cream rafter-tail corbels tucked under the overhanging eaves.
  const step=2.85;
  const nx=Math.max(2,Math.round(w/step)),nz=Math.max(2,Math.round(d/step));
  for(let i=1;i<nx;i++){
    const u=x-w*.5+i*w/nx;
    for(const s of [-1,1])corbel(m,u,eaveY-.26,z+s*(d*.5+.32),.15,.18,.68)
  }
  for(let j=1;j<nz;j++){
    const v=z-d*.5+j*d/nz;
    for(const s of [-1,1])corbel(m,x+s*(w*.5+.32),eaveY-.26,v,.68,.18,.15)
  }
}

function roof(m,o,y,lod){
  m.at(o.x,y,o.z,o.a);
  for(const [x,z,w,d,h,r,taper] of o.hips){
    hippedRoof(m,x,z,w,d,h,r,taper,lod)
  }
  if(o.neck){
    const [nx,nz,nw,nd,nh,nr]=o.neck;
    hipRoof(m,nx,nh-.06,nz,nw+.4,nd+.4,nr,red,TILE_ROOF,.78);
    if(!lod)m.box(nx,nh-.12,nz,nw+.3,.12,nd+.3,cream)
  }
  for(const [x,back,front,w,h,r,over,tall] of o.ends){
    const end=front+(tall?.86:.68),start=back-(tall?.65:.25),R=r+h;
    const v=x-w*.5,u=x+w*.5;
    m.tri([v,h,front],[u,h,front],[x,R,front],wall,9);
    m.tri([u,h,back],[v,h,back],[x,R,back],wall,9);
    if(!tall&&!lod){
      // Central aged red-brick gable chevron panel on the gatehouse front.
      const gw=1.78,gh=r*(1-gw/(w*.5));
      m.quad([x-gw,h,.022+front],[x+gw,h,.022+front],[x+gw*.52,h+gh*.78,.022+front],[x-gw*.52,h+gh*.78,.022+front],brickWall,7);
      m.tri([x-gw*.52,h+gh*.78,.022+front],[x+gw*.52,h+gh*.78,.022+front],[x,R-.18,.022+front],brickWall,7)
    }
    for(const side of [-1,1]){
      const a=x+side*(w*.5+over),b=side<0?end:start,c=side<0?start:end;
      const low=h-over*r*2/w;
      m.quad([a,low,b],[x,R,b],[x,R,c],[a,low,c],red,TILE_ROOF,w/5,(c-b)/3);
      if(lod===2)continue;
      // Separate front/back bargeboard faces by 6cm to prevent coplanar z-fighting.
      for(const z of [end,start]){
        const p=z===end?a:x,q=z===end?x:a;
        const f=z===end?low:R,g=z===end?R:low;
        const zi=z===end?z-.06:z+.06;
        m.quad([p,f-.24,z],[q,g-.24,z],[q,g,z],[p,f,z],cream);
        if(!lod)m.quad([q,g-.24,zi],[p,f-.24,zi],[p,f,zi],[q,g,zi],shade(cream,.92))
      }
      m.quad([a,low-.24,c],[x,R-.24,c],[x,R-.24,b],[a,low-.24,b],soffit,OAK);
      if(!lod){
        m.box(a,low-.05,(end+start)/2,.16,.14,end-start,terra);
        const step=tall?1.55:1.28;
        for(let Z=back+.45;Z<front-.2;Z+=step)
          m.box(a-side*(over*.56),low-.25,Z,over*1.08,.17,.14,cream);
        const qs=tall?[.82,.56,.26]:[.68,.36];
        for(const q of qs){
          const X=x+side*q*w*.5,T=R-r*q;
          gableBracket(m,X,T-.06,front,tall?.78:.60)
        }
      }
    }
    // Terracotta ridge cap along the gable crest.
    if(!lod)m.box(x,R+.07,(end+start)*.5,.24,.15,end-start,terra,ENAMEL)
  }
  if(lod!==2)for(const [x,z,h] of o.chimneys){
    m.box(x,h-1.85,z,1.06,3.70,.84,wall,9,2.1,true);
    m.box(x,h+.04,z,1.22,.16,1.00,sand,CUT_STONE);
    if(!lod){
      m.box(x,h-.16,z,1.14,.10,.92,sand,CUT_STONE);
      for(const s of [-.22,.22])m.box(x+s,h+.24,z,.28,.28,.30,brown)
    }
  }
  m.at()
}

// Historic 1926 Gatehouse front elevation. Matching Madison sandstone
// flanking walls with a central aged red-brick portal frame, semicircular
// sandstone arch, pale cream stucco lunette holding the carved limestone
// name plaque, paired carriage lanterns and honey-oak glazed French doors
// (Tripp) or multi-pane arched-bay window (Adams).
function gate(m,w,h,isAdams,lod,base){
  const x=w*.5;
  m.panel(x,(h-1.35)/2,0,w,h+1.35,wall,9);
  m.panel(x,base+.18,.04,w,.44,plinth,9);
  m.panel(x,base+.41,.06,w,.09,sand,CUT_STONE);
  const bw=isAdams?3.25:3.55;
  const a=isAdams?2.22:2.18;
  // Central red-brick portal panel framed by subtle sandstone quoining.
  m.panel(x,(base+h)*.5,.022,bw,h-base+.25,brickWall,7);
  if(lod){
    m.panel(x,base+a*.5,.055,1.82,a,isAdams?sash:oakDoor,isAdams?IRON_SASH:OAK,2,1);
    return
  }
  for(const j of [-1,1]){
    for(let i=0;i<6;i++){
      const qw=.26+(i%2?.18:0);
      m.panel(x+j*(bw*.5-qw*.5+.02),base+.24+i*(h-base-.32)/6,.038,qw,.32,shade(sand,1-.04*(i%3)),CUT_STONE)
    }
    lantern(m,x+j*(isAdams?1.28:1.42),base+2.14,.02)
  }
  // Semicircular sandstone arch and cream stucco tympanum with stone plaque.
  const r=isAdams?.86:.98;
  arch(m,x,base+a,.052,r,.26,sand,13);
  for(let k=0;k<12;k++){
    const p=t=>[x+r*Math.cos(t),base+a+r*Math.sin(t),.055];
    m.tri([x,base+a,.055],p(k*Math.PI/12),p((k+1)*Math.PI/12),stucco,CUT_STONE)
  }
  m.box(x,base+a+.42,.085,1.02,.46,.06,sand,CUT_STONE);
  capitals(m,isAdams?'ADAMS':'TRIPP',x,base+a+.51,.122,.74,.14,brown);
  capitals(m,'GATEHOUSE',x,base+a+.33,.122,.86,.10,brown);
  if(!isAdams){
    // Honey-oak French double doors with glazed upper halves.
    m.box(x,base+.06,.14,2.14,.13,.36,sand,CUT_STONE);
    m.panel(x,base+a*.5,.038,1.98,a,iron,ENAMEL);
    for(const s of [-1,1]){
      const dx=x+s*.47;
      m.box(dx,base+a*.5,.065,.90,a-.06,.06,oakDoor,OAK);
      m.panel(dx,base+1.45,.102,.68,1.08,0x8c877d,IRON_SASH,2,3);
      m.panel(dx,base+.48,.102,.68,.62,shade(oakDoor,.86),OAK);
      m.box(dx-s*.36,base+1.02,.125,.04,.28,.06,0xb8965c,BRONZE)
    }
    m.panel(x,base+a+.01,.07,2.04,.09,sand,CUT_STONE)
  }else{
    m.panel(x,base+1.36,.062,1.38,1.66,sash,IRON_SASH,3,3);
    sillLedge(m,x,base+.48,1.72,.22,.14,sand);
    m.panel(x,base+a+.01,.07,1.68,.09,sand,CUT_STONE)
  }
}

// Unified tall gable end elevation (Tripp south gable = 13.20m across
// v33->v32->v16, Adams south gable = 13.10m across v27->v26).
// Features the signature pentagonal cream stucco upper tympanum framed
// in red brick, horizontal red-brick dentil belt course and three crisp
// separate vertical multi-pane double-hung windows per storey.
function gableFace(m,w,h,cutX,cutY,lod){
  const cx=w*.5,friezeY=h-2.96,peakY=h+3.02;
  // Lower sandstone wall; split if the right edge sits above a low neck.
  if(cutX>0&&cutX<w){
    m.panel(cutX*.5,(friezeY-1.2)*.5,0,cutX,friezeY+1.2,wall,9);
    m.panel(cutX+(w-cutX)*.5,(friezeY+cutY)*.5,0,w-cutX,friezeY-cutY,wall,9);
    m.panel(cutX*.5,-.15,.045,cutX,2.05,plinth,9);
    m.panel(cutX*.5,.90,.07,cutX,.14,sand,CUT_STONE)
  }else{
    m.panel(cx,(friezeY-1.2)*.5,0,w,friezeY+1.2,wall,9);
    m.panel(cx,-.15,.045,w,2.05,plinth,9);
    m.panel(cx,.90,.07,w,.14,sand,CUT_STONE)
  }
  // Upper 4th-storey sandstone corner piers + central pentagonal stucco tympanum.
  const sw=Math.min(w-2.4,8.6),hl=sw*.5;
  const pierW=(w-sw)*.5;
  m.panel(pierW*.5,(friezeY+h)*.5,0,pierW,h-friezeY,wall,9);
  m.panel(w-pierW*.5,(friezeY+h)*.5,0,pierW,h-friezeY,wall,9);
  // Pentagonal stucco field rising cleanly into the gable triangle.
  const eaveH=h-.08,apexY=h+1.92;
  m.panel(cx,(friezeY+eaveH)*.5,.006,sw,eaveH-friezeY,stucco,CUT_STONE);
  m.tri([cx-hl,eaveH,.025],[cx+hl,eaveH,.025],[cx,apexY,.025],stucco,CUT_STONE);
  // Red-brick horizontal string course & chevron border around stucco tympanum.
  m.box(cx,friezeY,.04,w+.06,.24,.10,brickTrim,CUT_STONE);
  if(lod<2){
    for(const s of [-1,1]){
      m.panel(cx+s*(hl+.09),(friezeY+eaveH)*.5,.038,.22,eaveH-friezeY,brickTrim,CUT_STONE);
      const bx=cx+s*hl,by=eaveH;
      const dx=cx-bx,dy=apexY-by,len=Math.hypot(dx,dy);
      const nx=-dy/len*.24*s,ny=dx/len*.24*s;
      m.quad([bx,by,.042],[cx,apexY,.042],[cx+nx,apexY+ny,.042],[bx+nx,by+ny,.042],brickTrim,CUT_STONE)
    }
    if(!lod){
      // Brick dentil rhythm directly under the belt course.
      for(let u=.45;u<w-.3;u+=.68)m.panel(u,friezeY-.17,.058,.24,.13,brickTrim,CUT_STONE)
    }
  }
  // Three separate vertical double-hung windows on each of the four storeys.
  const winW=.94,winH=1.70,pitch=1.34;
  for(let floor=0;floor<4;floor++){
    const wy=2.08+floor*2.78;
    const isTop=floor===3;
    if(isTop&&lod<2){
      const topH=wy+winH*.5+.26-(friezeY+.10);
      m.panel(cx,(friezeY+.10+wy+winH*.5+.26)*.5,.024,pitch*2+winW+.48,topH,brickWall,7)
    }
    for(const k of [-1,0,1]){
      const wx=cx+k*pitch;
      if(cutX>0&&floor===0&&wx+winW*.5>cutX-.12)continue;
      dormWindow(m,wx,wy,winW,winH,lod,false,false,true)
    }
    if(!lod&&!isTop){
      const span=cutX>0&&floor===0?pitch+winW+.28:pitch*2+winW+.32;
      const sx=cutX>0&&floor===0?cx-pitch*.5:cx;
      sillLedge(m,sx,wy-winH*.5-.06,span,.18,.12,sand)
    }
  }
}

// Narrow wing end wall overlooking the gatehouse (Tripp edge 26, Adams edge 28):
// single centered tall window on 3rd & 4th storeys with stucco frieze band.
function endFace(m,w,h,lod){
  const cx=w*.5,friezeY=h-2.96;
  m.panel(cx,(friezeY-1.2)*.5,0,w,friezeY+1.2,wall,9);
  const pierW=Math.min(1.05,w*.16),sw=w-2*pierW;
  m.panel(pierW*.5,(friezeY+h)*.5,0,pierW,h-friezeY,wall,9);
  m.panel(w-pierW*.5,(friezeY+h)*.5,0,pierW,h-friezeY,wall,9);
  m.panel(cx,(friezeY+h)*.5,.006,sw,h-friezeY,stucco,CUT_STONE);
  m.box(cx,friezeY,.04,w+.06,.22,.09,brickTrim,CUT_STONE);
  if(!lod){
    for(let u=.4;u<w-.3;u+=.68)m.panel(u,friezeY-.16,.055,.22,.12,brickTrim,CUT_STONE)
  }
  dormWindow(m,cx,2.08+3*2.78,1.04,1.72,lod,true,false,true);
  dormWindow(m,cx,2.08+2*2.78,1.04,1.74,lod,false,true,true)
}

// Standard Arthur Peabody residential wing facade: rough Madison sandstone
// rubble on lower storeys, red-brick belt course with dentils, top-storey
// pale cream stucco frieze between stone piers and rhythmic narrow vertical
// double-hung multi-pane windows.
function peabodyWall(m,d,h,base,entry,lod){
  const floors=h<11?3:4;
  const friezeY=h-2.92;
  const cols=Math.max(1,Math.round((d-1.4)/3.10));
  if(lod){
    // Batched mid/far LOD: sandstone rubble lower storeys + cream stucco frieze.
    m.panel(d*.5,(friezeY-1.1)*.5,0,d,friezeY+1.1,wall,136,cols,floors-1);
    m.panel(d*.5,(friezeY+h)*.5,0,d,h-friezeY,stucco,136,cols,1);
    if(lod===1&&d>8)m.panel(d*.5,friezeY,.04,d,.22,brickTrim,CUT_STONE);
    return
  }
  // Sandstone rubble lower wall + water-table plinth.
  m.panel(d*.5,(friezeY-1.2)*.5,0,d,friezeY+1.2,wall,9);
  m.panel(d*.5,-.15,.04,d,2.02,plinth,9);
  m.panel(d*.5,.88,.065,d,.14,sand,CUT_STONE);
  // Top-storey cream stucco frieze framed by sandstone corner piers.
  const pierW=Math.min(1.0,d*.14),sw=Math.max(.5,d-2*pierW);
  m.panel(pierW*.5,(friezeY+h)*.5,0,pierW,h-friezeY,wall,9);
  m.panel(d-pierW*.5,(friezeY+h)*.5,0,pierW,h-friezeY,wall,9);
  m.panel(d*.5,(friezeY+h)*.5,.006,sw,h-friezeY,stucco,CUT_STONE);
  // Red-brick horizontal belt course below top-storey stucco band.
  m.box(d*.5,friezeY,.038,d+.04,.22,.09,brickTrim,CUT_STONE);
  if(!lod&&d>12){
    for(let k=3;k<cols;k+=3){
      const px=pierW+k*sw/cols;
      m.panel(px,(friezeY+h)*.5,.022,.56,h-friezeY,wall,9)
    }
  }
  const pitch=sw/cols;
  const winW=Math.min(1.02,pitch*.44),winH=1.68;
  const stepY=(friezeY-.95)/(floors-1);
  for(let k=0;k<cols;k++){
    const wx=pierW+(k+.5)*pitch;
    // Lower storeys in sandstone.
    for(let r=0;r<floors-1;r++){
      if(entry&&r===0&&Math.abs(wx-d*.5)<1.65)continue;
      const wy=.95+(r+.52)*stepY;
      dormWindow(m,wx,wy,winW,winH,lod,false,false)
    }
    // Top storey in stucco frieze with red-brick surround.
    dormWindow(m,wx,friezeY+1.44,winW,1.56,lod,true,false)
  }
  if(entry&&!lod){
    // Arched stone courtyard entrance doorway.
    const cx=d*.5;
    m.box(cx,base+1.35,.06,2.38,2.78,.16,sand,CUT_STONE);
    leafDoor(m,cx,base,.12,1.76,2.38,2,brown);
    arch(m,cx,base+2.38,.12,.92,.24,sand,11)
  }
}

export function courts(m,b,w,lod){
  const [id,,,y,,,[p]]=b,spec=id===173710620?adams:tripp;
  const start=m.tile.length;
  const c=Math.cos(spec.a),s=Math.sin(spec.a),v=p.slice();
  for(let i=0;i<spec.extra.length;i+=2){
    const x=spec.extra[i],z=spec.extra[i+1];
    v.push(spec.x+x*c-z*s,spec.z+x*s+z*c)
  }
  const adjacent=new Map();
  for(const [h,r] of spec.rooms){
    for(let j=0;j<r.length;j++)adjacent.set((r[j]<<6)+r[(j+1)%r.length],h)
  }
  for(const [h,r] of spec.rooms){
    const ring=r.flatMap(i=>[v[i*2],v[i*2+1]]);
    m.flat([ring],y+h-.15,0x8e6153,9);
    for(let k=0,j=r.length-1;k<r.length;j=k,k++){
      const i=r[k],x=v[i*2],z=v[i*2+1],dx=v[r[j]*2]-x,dz=v[r[j]*2+1]-z;
      const a=Math.atan2(dz,dx),d=Math.hypot(dx,dz),other=adjacent.get((i<<6)+r[j]);
      if(other>=h)continue;
      if(i===spec.gableSkip&&h>4)continue;
      m.at(x,y,z,a);
      if(i===spec.gable){
        const cutX=spec.gableSkip>=0?d:0;
        gableFace(m,spec.gableFull,h,cutX,3.02,lod)
      }else if(i===spec.endWall&&h>4){
        endFace(m,d,h,lod)
      }else if(i===spec.porch){
        const base=w.altitude(x+dx/2,z+dz/2)-y;
        gate(m,d,h,spec===adams,lod,base)
      }else if(other||d<3.35||h<4){
        const low=other?other-.25:-1.20;
        m.panel(d/2,(low+h)*.5,0,d,h-low,wall,9);
        if(!lod&&h<4){
          const base=w.altitude(x+dx/2,z+dz/2)-y;
          if(spec===adams&&i===30){
            m.box(d/2,base+1.22,.05,2.24,2.52,.14,sand,CUT_STONE);
            leafDoor(m,d/2,base,.09,1.88,2.32,2,oakDoor)
          }else if(spec===tripp&&i===spec.sideDoor){
            // Recessed west service oak door near the north back corner of Tripp Gatehouse.
            const ux=1.35;
            m.panel(ux,base+1.10,.03,1.12,2.24,iron,ENAMEL);
            m.box(ux,base+1.08,.055,.98,2.14,.06,oakDoor,OAK);
            m.box(ux,base+2.24,.06,1.26,.16,.14,sand,CUT_STONE)
          }
        }
      }else{
        const entry=i===spec.entry;
        const base=w.altitude(x+dx/2,z+dz/2)-y;
        peabodyWall(m,d,h,base,entry,lod)
      }
      if(lod!==2&&d>1.54&&h>4){
        m.panel(d/2,h-.11,.14,d,.19,cream);
        m.panel(d/2,h-.29,.11,d,.11,0x685345,ENAMEL)
      }
    }
    m.at()
  }
  roof(m,spec,y,lod);
  lakeStone(m,start)
}

// Carson Gulley Center (1515 Tripp Circle, 1926 Van Hise Refectory).
// Mediterranean Revival refectory matching Tripp & Adams across Tripp
// Circle: rough Madison sandstone rubble walls, tall arched ("circlehead")
// dining hall windows facing the circle, upper cream stucco frieze with
// red-brick belt course and overhanging red-terracotta hipped tile roofs.
export function carsonGulley(m,b,w,lod){
  const [,,,y,,,[p]]=b;
  const start=m.tile.length;
  const h=9.35,friezeY=h-2.35;
  m.flat([p],y+h-.14,0x8e6153,9);
  const nPts=p.length/2;
  for(let k=0,j=nPts-1;k<nPts;j=k,k++){
    const x=p[k*2],z=p[k*2+1],X=p[j*2],Z=p[j*2+1];
    const dx=X-x,dz=Z-z,d=Math.hypot(dx,dz);
    if(d<.05)continue;
    const a=Math.atan2(dz,dx);
    const low=Math.min(w.altitude(x,z),w.altitude(X,Z),w.altitude((x+X)*.5,(z+Z)*.5))-y-1.15;
    m.at(x,y,z,a);
    if(lod||d<4.2){
      const cols=Math.max(1,Math.round(d/3.2));
      m.panel(d*.5,(friezeY+low)*.5,0,d,friezeY-low,wall,d<4.2?9:136,cols,2);
      m.panel(d*.5,(friezeY+h)*.5,.006,d,h-friezeY,d<4.2?wall:stucco,d<4.2?9:136,cols,1);
      if(lod===1&&d>=8)m.panel(d*.5,friezeY,.04,d,.22,brickTrim,CUT_STONE);
      continue
    }
    // Sandstone rubble lower walls + water-table plinth + upper stucco frieze.
    m.panel(d*.5,(friezeY+low)*.5,0,d,friezeY-low,wall,9);
    const plinthTop=Math.min(.75,low+1.95);
    m.panel(d*.5,(low+plinthTop)*.5,.04,d,plinthTop-low,plinth,9);
    m.panel(d*.5,plinthTop,.065,d,.13,sand,CUT_STONE);
    const pierW=Math.min(1.0,d*.14),sw=Math.max(.5,d-2*pierW);
    m.panel(pierW*.5,(friezeY+h)*.5,0,pierW,h-friezeY,wall,9);
    m.panel(d-pierW*.5,(friezeY+h)*.5,0,pierW,h-friezeY,wall,9);
    m.panel(d*.5,(friezeY+h)*.5,.006,sw,h-friezeY,stucco,CUT_STONE);
    m.box(d*.5,friezeY,.038,d+.04,.22,.09,brickTrim,CUT_STONE);

    const northMain=k===0,northEast=k===2,westLong=k===15,eastLong=k===5;
    if(northMain){
      // Main north entrance facing Tripp Circle, flanked by tall circlehead windows.
      const cx=d*.5,base=w.altitude((x+X)*.5,(z+Z)*.5)-y;
      m.box(cx,base+1.72,.08,3.60,3.62,.20,sand,CUT_STONE);
      leafDoor(m,cx,base,.16,2.10,2.52,2,oakDoor);
      arch(m,cx,base+2.52,.16,1.08,.28,sand,13);
      if(!lod){
        for(let t=0;t<12;t++){
          const pt=ang=>[cx+1.06*Math.cos(ang),base+2.52+1.06*Math.sin(ang),.17];
          m.tri([cx,base+2.52,.17],pt(t*Math.PI/12),pt((t+1)*Math.PI/12),stucco,CUT_STONE)
        }
        m.box(cx,base+2.95,.20,1.42,.42,.05,sand,CUT_STONE);
        capitals(m,'CARSON GULLEY',cx,base+2.95,.23,1.28,.12,brown);
        for(const s of [-1,1])lantern(m,cx+s*1.52,base+2.28,.12)
      }
      for(const u of [2.5,5.0,d-5.0,d-2.5]){
        dormWindow(m,u,4.65,1.28,2.15,lod,false,true);
        dormWindow(m,u,friezeY+1.16,1.02,1.28,lod,true,false)
      }
      dormWindow(m,cx,friezeY+1.16,1.35,1.28,lod,true,false)
    }else if(northEast||westLong||eastLong){
      // Signature tall circlehead dining hall windows + upper frieze windows.
      const cols=Math.max(2,Math.round(sw/3.15));
      const pitch=sw/cols;
      for(let i=0;i<cols;i++){
        const wx=pierW+(i+.5)*pitch;
        dormWindow(m,wx,4.55,1.26,2.18,lod,false,true);
        dormWindow(m,wx,friezeY+1.16,1.00,1.26,lod,true,false)
      }
    }else{
      const cols=Math.max(1,Math.round(sw/3.0));
      const pitch=sw/cols;
      for(let i=0;i<cols;i++){
        const wx=pierW+(i+.5)*pitch;
        dormWindow(m,wx,4.35,1.02,1.72,lod,false,false);
        dormWindow(m,wx,friezeY+1.16,.96,1.26,lod,true,false)
      }
    }
    m.panel(d*.5,h-.11,.14,d,.18,cream)
  }
  // Overhanging red-terracotta hipped tile roofs covering the two main wings
  // plus the south entry bay, and two matching Madison sandstone chimneys.
  m.at(0,y,0,0);
  hippedRoof(m,-930.20,-17.45,16.8,34.3,h,3.15,.82,lod);
  hippedRoof(m,-914.05,-20.35,17.0,25.3,h,3.02,.80,lod);
  hipRoof(m,-933.55,h-.35,.75,5.9,3.2,1.35,red,TILE_ROOF,.75);
  if(lod!==2)for(const [cx,cz] of [[-933.8,-24.5],[-915.2,-15.5]]){
    m.box(cx,h+1.35,cz,1.02,3.40,.84,wall,9,2.1,true);
    m.box(cx,h+3.08,cz,1.18,.15,.98,sand,CUT_STONE)
  }
  m.at();
  lakeStone(m,start)
}
