// UW-Madison Alumni Park & Langdon Street Welcome Plaza architecture.
// Builds the circular carved-granite ripple fountain, raised Indiana limestone
// planting walls & entrance steps, "ALUMNI PARK" sign wall, wayfinding pylon,
// four illuminated Wisconsin Idea story pylons, The Lantern spire, One Alumni
// Place terrace plaque, and limestone-and-cedar park benches in 2 meshes
// (+ GPU water spray managed by createSpray).
import * as T from 'three';
import {Batch,shade,unit} from './mesh.js';
import {PI,TAU,dist,random} from './geo.js';
import {common,material,objVert} from './light.js';
import {
  ALUMNI_CENTER,ALUMNI_SIGN_TILE,ALUMNI_GLOW_TILE,welcomeFountain,welcomeStairs,
  ALUMNI_PLANTERS,WEST_RAMP_RAIL,ALUMNI_KIOSK,ALUMNI_PYLONS,ALUMNI_LANTERN,
  ALUMNI_ONE_PLACE,ALUMNI_BENCHES,stairWorld,welcomeTread,welcomeGrip
} from './alumni-park-site.js';

export {ALUMNI_SIGN_TILE,ALUMNI_GLOW_TILE};

const LIMESTONE=0xded3be;
const LIMESTONE_WARM=0xd6c9b0;
const COPING=0xede4d3;
const COPING_EDGE=0xd9cdb8;
const GRANITE_LIGHT=0xc5c2bc;
const GRANITE_DARK=0x1e2124;
const GRANITE_GROOVE=0x121417;
const STEEL=0xcfd4d4;
const DARK_STEEL=0x2d3136;
const BRONZE=0x6e5942;
const CEDAR=0xa96f45;
const MULCH=0x443325;

// Draw the iconic UW-Madison Crest shield + crisp bold "W" onto a 2D canvas.
function drawUWCrest(g,cx,cy,r){
  g.save();
  g.translate(cx,cy);
  // Subtle dark contact shadow behind shield
  g.fillStyle='rgba(0,0,0,0.34)';
  g.beginPath();
  g.moveTo(0,-r*.82);
  g.bezierCurveTo(r*.68,-r*.82,r*.84,-r*.30,r*.70,r*.28);
  g.bezierCurveTo(r*.58,r*.66,r*.22,r*.88,0,r*.96);
  g.bezierCurveTo(-r*.22,r*.88,-r*.58,r*.66,-r*.70,r*.28);
  g.bezierCurveTo(-r*.84,-r*.30,-r*.68,-r*.82,0,-r*.82);
  g.closePath();
  g.save();g.translate(r*.04,r*.05);g.fill();g.restore();

  // Ornate gold outer shield frame
  const gold=g.createLinearGradient(-r,-r,r,r);
  gold.addColorStop(0,'#e5c97a');
  gold.addColorStop(.45,'#c7a24f');
  gold.addColorStop(1,'#9d7a31');
  g.fillStyle=gold;
  g.beginPath();
  g.moveTo(0,-r*.84);
  g.bezierCurveTo(r*.72,-r*.84,r*.88,-r*.28,r*.72,r*.28);
  g.bezierCurveTo(r*.58,r*.68,r*.22,r*.88,0,r*.96);
  g.bezierCurveTo(-r*.22,r*.88,-r*.58,r*.68,-r*.72,r*.28);
  g.bezierCurveTo(-r*.88,-r*.28,-r*.72,-r*.84,0,-r*.84);
  g.closePath();
  g.fill();
  g.strokeStyle='#5c4518';
  g.lineWidth=Math.max(1.5,r*.035);
  g.stroke();

  // Decorative scroll grooves inside gold frame
  g.strokeStyle='rgba(70,50,15,0.45)';
  g.lineWidth=Math.max(1,r*.026);
  for(const s of [-1,1]){
    g.beginPath();
    g.arc(s*r*.42,-r*.46,r*.17,0,TAU);
    g.stroke();
    g.beginPath();
    g.arc(s*r*.50,r*.12,r*.13,0,TAU);
    g.stroke();
  }

  // Badger Crimson inner shield
  const red=g.createLinearGradient(0,-r*.68,0,r*.76);
  red.addColorStop(0,'#d41322');
  red.addColorStop(.55,'#b80a16');
  red.addColorStop(1,'#8f0710');
  g.fillStyle=red;
  g.beginPath();
  g.moveTo(0,-r*.65);
  g.bezierCurveTo(r*.52,-r*.65,r*.64,-r*.20,r*.52,r*.24);
  g.bezierCurveTo(r*.40,r*.54,r*.16,r*.70,0,r*.77);
  g.bezierCurveTo(-r*.16,r*.70,-r*.40,r*.54,-r*.52,r*.24);
  g.bezierCurveTo(-r*.64,-r*.20,-r*.52,-r*.65,0,-r*.65);
  g.closePath();
  g.fill();
  g.strokeStyle='#f5dfa0';
  g.lineWidth=Math.max(1.2,r*.028);
  g.stroke();

  // Crisp tilted bold white Wisconsin "W"
  g.fillStyle='#ffffff';
  g.strokeStyle='rgba(60,0,0,0.35)';
  g.lineWidth=Math.max(1,r*.02);
  g.font=`900 ${Math.round(r*.94)}px "Georgia", "Times New Roman", serif`;
  g.textAlign='center';
  g.textBaseline='middle';
  g.save();
  g.transform(1,0,-.14,1,0,r*.04);
  g.strokeText('W',0,0);
  g.fillText('W',0,0);
  g.restore();
  g.restore();
}

// Single 2048x1024 procedural atlas shared by all Alumni Park signs, crest,
// etched-glass story pylons, wayfinding blade, and Lantern glow lattice.
const ATLAS_W=2048,ATLAS_H=1024;
const RECT={
  // Top row (y: 0..512)
  signWall:  [0,   0, 1280, 320],
  crestDisc: [1280,0,  512, 512],
  kiosk:     [1792,0,  256, 512],
  onePlace:  [0, 320,  640, 192],
  lantern:   [640,320, 640, 192],
  // Bottom row (y: 512..1024): 4 Wisconsin Idea illuminated glass pylons
  spirit:    [0,   512, 512, 512],
  discover:  [512, 512, 512, 512],
  progress:  [1024,512, 512, 512],
  service:   [1536,512, 512, 512]
};

function uvOf(rect){
  const [px,py,pw,ph]=rect;
  return [px/ATLAS_W,1-(py+ph)/ATLAS_H,pw/ATLAS_W,ph/ATLAS_H]
}

function drawStoneGrain(g,x,y,w,h,seed){
  const r=random(seed);
  const grad=g.createLinearGradient(x,y,x,y+h);
  grad.addColorStop(0,'#e2d8c5');
  grad.addColorStop(.5,'#dad0bc');
  grad.addColorStop(1,'#cec3ae');
  g.fillStyle=grad;
  g.fillRect(x,y,w,h);
  // Subtle horizontal & vertical honed ashlar limestone joints
  g.strokeStyle='rgba(128,118,100,0.22)';
  g.lineWidth=2;
  for(let row=1;row<=2;row++){
    const yy=y+row*(h/3);
    g.beginPath();g.moveTo(x,yy);g.lineTo(x+w,yy);g.stroke();
  }
  for(let col=1;col<6;col++){
    const xx=x+col*(w/6);
    g.beginPath();g.moveTo(xx,y);g.lineTo(xx,y+h);g.stroke();
  }
  // Fine mineral grain speckles
  for(let i=0;i<900;i++){
    const gx=x+r()*w,gy=y+r()*h,sz=1+r()*3;
    g.fillStyle=r()>.5?'rgba(255,250,240,0.12)':'rgba(105,94,76,0.10)';
    g.fillRect(gx,gy,sz,sz)
  }
}

function drawMotif(g,cx,cy,r,motif,accent){
  g.save();
  g.translate(cx,cy);
  g.strokeStyle=accent;
  g.fillStyle=accent;
  g.lineWidth=4;
  if(motif==='crest'){
    drawUWCrest(g,0,0,r*.92);
  }else if(motif==='compass'){
    // Starburst compass rose for Discover
    g.beginPath();g.arc(0,0,r*.78,0,TAU);g.stroke();
    g.beginPath();g.arc(0,0,r*.56,0,TAU);g.globalAlpha=.45;g.stroke();g.globalAlpha=1;
    for(let i=0;i<8;i++){
      const a=i*PI/4,long=i%2===0?r*.86:r*.46;
      g.beginPath();
      g.moveTo(Math.cos(a-.18)*r*.14,Math.sin(a-.18)*r*.14);
      g.lineTo(Math.cos(a)*long,Math.sin(a)*long);
      g.lineTo(Math.cos(a+.18)*r*.14,Math.sin(a+.18)*r*.14);
      g.closePath();g.fill();
    }
    g.fillStyle='#ffffff';g.beginPath();g.arc(0,0,r*.11,0,TAU);g.fill();
  }else if(motif==='horizon'){
    // Sunlit Mendota horizon & radiating Wisconsin Idea rays for Progress
    g.beginPath();g.arc(0,r*.18,r*.42,PI,TAU);g.fill();
    for(let i=0;i<9;i++){
      const a=PI+(i+.5)*PI/9;
      g.beginPath();
      g.moveTo(Math.cos(a)*r*.50,r*.18+Math.sin(a)*r*.50);
      g.lineTo(Math.cos(a)*r*.84,r*.18+Math.sin(a)*r*.84);
      g.stroke();
    }
    g.lineWidth=5;
    for(let j=0;j<3;j++){
      const yy=r*(.32+j*.18),hw=r*(.82-j*.16);
      g.beginPath();g.moveTo(-hw,yy);g.lineTo(hw,yy);g.stroke();
    }
  }else{
    // Torch & laurel arc for Service
    g.lineWidth=5;
    g.beginPath();g.arc(0,r*.08,r*.72,PI*.18,PI*.82);g.stroke();
    g.beginPath();g.moveTo(-r*.16,r*.58);g.lineTo(-r*.08,-r*.08);g.lineTo(r*.08,-r*.08);g.lineTo(r*.16,r*.58);g.closePath();g.fill();
    g.fillRect(-r*.26,-r*.14,r*.52,r*.10);
    g.fillStyle='#c5050c';
    g.beginPath();
    g.moveTo(0,-r*.82);
    g.bezierCurveTo(r*.32,-r*.46,r*.28,-r*.18,0,-r*.14);
    g.bezierCurveTo(-r*.28,-r*.18,-r*.32,-r*.46,0,-r*.82);
    g.fill();
  }
  g.restore();
}

function createAlumniAtlas(){
  if(typeof document==='undefined'){
    const data=new Uint8Array(4*4*4);
    data.fill(235);
    const t=new T.DataTexture(data,4,4,T.RGBAFormat);
    t.needsUpdate=true;
    return t
  }
  const c=document.createElement('canvas');
  c.width=ATLAS_W;c.height=ATLAS_H;
  const g=c.getContext('2d');
  g.clearRect(0,0,ATLAS_W,ATLAS_H);

  // 1. East Limestone Entrance Sign Wall: UW Crest + "ALUMNI PARK"
  {
    const [x,y,w,h]=RECT.signWall;
    drawStoneGrain(g,x,y,w,h,11801);
    // Warm architectural uplight gradient subtly baked into lower edge
    const wash=g.createLinearGradient(x,y+h,x,y);
    wash.addColorStop(0,'rgba(255,244,224,0.12)');
    wash.addColorStop(1,'rgba(0,0,0,0.03)');
    g.fillStyle=wash;g.fillRect(x,y,w,h);
    // Left UW Crest medallion on recessed dark bronze disc
    const cx=x+172,cy=y+h*.50,cr=86;
    g.fillStyle='rgba(24,20,16,0.22)';
    g.beginPath();g.arc(cx+5,cy+6,cr+8,0,TAU);g.fill();
    g.fillStyle='#2a2724';
    g.beginPath();g.arc(cx,cy,cr+5,0,TAU);g.fill();
    g.strokeStyle='#b69b65';g.lineWidth=4;g.stroke();
    drawUWCrest(g,cx,cy,cr*.90);

    // Bold architectural raised lettering: "ALUMNI" (Badger Crimson) + "PARK" (Dark Charcoal)
    g.textBaseline='middle';g.textAlign='left';
    g.font='800 132px "Helvetica Neue", "Arial Narrow", "Liberation Sans", sans-serif';
    const baseY=y+h*.52,startX=x+314;
    // Drop shadow for physical raised-letter depth
    g.fillStyle='rgba(38,30,22,0.34)';
    g.fillText('ALUMNI',startX+5,baseY+6);
    const alumniW=g.measureText('ALUMNI').width;
    g.fillText('PARK',startX+alumniW+34+5,baseY+6);

    g.fillStyle='#b30c18';
    g.fillText('ALUMNI',startX,baseY);
    g.fillStyle='#212326';
    g.fillText('PARK',startX+alumniW+34,baseY);
  }

  // 2. Welcome Plaza Fountain Central Circular UW Crest Medallion
  {
    const [x,y,w,h]=RECT.crestDisc;
    const cx=x+w*.5,cy=y+h*.5,rad=w*.47;
    // Polished dark charcoal-black granite background disc
    const bg=g.createRadialGradient(cx-rad*.22,cy-rad*.26,rad*.08,cx,cy,rad);
    bg.addColorStop(0,'#2e3338');
    bg.addColorStop(.55,'#15181b');
    bg.addColorStop(1,'#0b0d0f');
    g.fillStyle=bg;
    g.beginPath();g.arc(cx,cy,rad,0,TAU);g.fill();
    // Brushed metallic outer bezel accent
    g.strokeStyle='#d4d8da';g.lineWidth=14;
    g.beginPath();g.arc(cx,cy,rad-10,0,TAU);g.stroke();
    g.strokeStyle='#5a6066';g.lineWidth=4;
    g.beginPath();g.arc(cx,cy,rad-22,0,TAU);g.stroke();
    drawUWCrest(g,cx,cy,rad*.78);
    // Subtle glossy wet reflection crescent across top-left of disc
    g.save();
    g.beginPath();g.arc(cx,cy,rad-24,0,TAU);g.clip();
    const sheen=g.createLinearGradient(x,y,x+w*.8,y+h*.8);
    sheen.addColorStop(0,'rgba(220,238,255,0.22)');
    sheen.addColorStop(.38,'rgba(255,255,255,0.04)');
    sheen.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle=sheen;g.fillRect(x,y,w,h);
    g.restore();
  }

  // 3. Wayfinding Pylon Vertical Blade
  {
    const [x,y,w,h]=RECT.kiosk;
    g.fillStyle='#f3efe6';g.fillRect(x,y,w,h);
    // Top crimson bar + silver border
    g.fillStyle='#b80c18';g.fillRect(x,y,w,26);
    g.fillStyle='#24272b';g.fillRect(x+w-14,y,14,h);
    // Vertical / stacked "ALUMNI PARK" header
    g.fillStyle='#b80c18';g.font='800 30px "Helvetica Neue", sans-serif';
    g.textAlign='center';g.textBaseline='middle';
    g.fillText('ALUMNI',x+(w-14)*.5,y+68);
    g.fillStyle='#222528';
    g.fillText('PARK',x+(w-14)*.5,y+102);
    // Stylized park map diagram
    g.fillStyle='#d8e4ec';g.fillRect(x+22,y+134,w-58,154);
    g.fillStyle='#89a9c4';g.fillRect(x+22,y+134,w-58,34); // Lake Mendota
    g.strokeStyle='#b80c18';g.lineWidth=4;
    g.beginPath();g.moveTo(x+96,y+282);g.lineTo(x+122,y+172);g.stroke();
    g.fillStyle='#c5050c';g.beginPath();g.arc(x+98,y+270,8,0,TAU);g.fill();
    // Directory bullets
    g.fillStyle='#3c3f42';g.font='600 16px "Helvetica Neue", sans-serif';g.textAlign='left';
    for(const [idx,label] of ['Welcome Plaza','One Alumni Place','Alumni Way','Progress Point','Lake Mendota'].entries()){
      g.fillText('• '+label,x+24,y+318+idx*24);
    }
    // Badger Crimson footer panel matching /tmp/issue118-reality.png
    g.fillStyle='#b80c18';g.fillRect(x,y+h-76,w-14,76);
    drawUWCrest(g,x+44,y+h-38,24);
    g.fillStyle='#ffffff';g.font='700 17px "Helvetica Neue", sans-serif';
    g.fillText('WISCONSIN',x+78,y+h-46);
    g.font='500 13px "Helvetica Neue", sans-serif';
    g.fillText('ALUMNI ASSOC.',x+78,y+h-25);
  }

  // 4. One Alumni Place Architectural Bronze Plaque
  {
    const [x,y,w,h]=RECT.onePlace;
    const bg=g.createLinearGradient(x,y,x+w,y+h);
    bg.addColorStop(0,'#2c2621');bg.addColorStop(.5,'#3a3129');bg.addColorStop(1,'#241f1b');
    g.fillStyle=bg;g.fillRect(x,y,w,h);
    g.strokeStyle='#c9ab6b';g.lineWidth=6;g.strokeRect(x+12,y+12,w-24,h-24);
    drawUWCrest(g,x+78,y+h*.5,48);
    g.fillStyle='#f7f0e2';g.textAlign='left';g.textBaseline='middle';
    g.font='700 42px "Georgia", serif';
    g.fillText('ONE ALUMNI PLACE',x+146,y+h*.40);
    g.fillStyle='#d4b679';g.font='600 20px "Helvetica Neue", sans-serif';
    g.fillText('WISCONSIN ALUMNI ASSOCIATION · EST. 1861',x+148,y+h*.72);
  }

  // 5. The Lantern Perforated Architectural Glow Lattice
  {
    const [x,y,w,h]=RECT.lantern;
    const grad=g.createLinearGradient(x,y,x,y+h);
    grad.addColorStop(0,'#fff3d4');
    grad.addColorStop(.5,'#f4d59c');
    grad.addColorStop(1,'#d9a962');
    g.fillStyle=grad;g.fillRect(x,y,w,h);
    // Subtle etched filigree / commencement quotation bands
    g.fillStyle='rgba(58,42,28,0.38)';
    for(let row=0;row<10;row++){
      const yy=y+row*(h/10);
      g.fillRect(x,yy,w,3);
      for(let col=0;col<24;col++){
        if((row+col)%3===0)continue;
        g.beginPath();
        g.arc(x+(col+.5)*(w/24),yy+h/20,3.2,0,TAU);
        g.fill();
      }
    }
  }

  // 6. Four Illuminated Etched Frosted-Glass Wisconsin Idea Story Pylons
  for(const pylon of ALUMNI_PYLONS){
    const [x,y,w,h]=RECT[pylon.id];
    const grad=g.createLinearGradient(x,y,x,y+h);
    grad.addColorStop(0,'#f6f2e8');
    grad.addColorStop(.55,'#e7e4dc');
    grad.addColorStop(1,'#d5d1c7');
    g.fillStyle=grad;g.fillRect(x,y,w,h);

    // Subtle architectural frosted etched glass frame lines
    g.strokeStyle='rgba(60,65,72,0.28)';g.lineWidth=4;
    g.strokeRect(x+18,y+18,w-36,h-36);
    // Top crimson/gold accent band
    g.fillStyle=pylon.accent;
    g.fillRect(x+18,y+18,w-36,22);

    // Emblem motif
    drawMotif(g,x+w*.5,y+168,84,pylon.motif,pylon.accent);

    // Title
    g.fillStyle='#1f2226';g.textAlign='center';g.textBaseline='middle';
    g.font='800 44px "Helvetica Neue", "Liberation Sans", sans-serif';
    g.fillText(pylon.title,x+w*.5,y+300);

    // Divider rule
    g.fillStyle=pylon.accent;
    g.fillRect(x+w*.5-76,y+334,152,4);

    // Subtitle
    g.fillStyle='#45484c';
    g.font='600 22px "Georgia", serif';
    g.fillText(pylon.sub,x+w*.5,y+374);

    // Bottom etched story lines & Alumni Park footer
    g.fillStyle='rgba(68,72,78,0.22)';
    for(let i=0;i<3;i++)g.fillRect(x+74+i*18,y+414+i*16,w-148-i*36,5);
    g.fillStyle='#6c665c';
    g.font='700 15px "Helvetica Neue", sans-serif';
    g.fillText('UW–MADISON ALUMNI PARK',x+w*.5,y+474);
  }

  const tex=new T.CanvasTexture(c);
  tex.anisotropy=4;
  tex.needsUpdate=true;
  return tex
}

// Helper to append a double- or single-sided textured quad to the signage Batch.
function addBoardQuad(m,a,b,c,d,rect,tile){
  const [u,v,uw,vh]=uvOf(rect);
  m.quad(a,b,c,d,0xffffff,tile,uw,vh,u,v)
}

// 1. Welcome Plaza Circular Carved Dark-Granite Ripple Fountain (OSM area 805).
function buildWelcomeFountain(solid,signs){
  const {x,y,z,apron,radius,crownRadius,crownTop,nozzleRadius,tile}=welcomeFountain;
  solid.at(x,y,z);
  const seg=56;
  const pt=(i,r,h)=>[Math.sin(TAU*i/seg)*r,h,Math.cos(TAU*i/seg)*r];

  // Flush light-granite circular plaza apron ring & bevel
  for(let i=0;i<seg;i++){
    const c=i%4<2?GRANITE_LIGHT:shade(GRANITE_LIGHT,.96);
    solid.quad(pt(i,apron,.012),pt(i+1,apron,.012),pt(i+1,radius,.016),pt(i,radius,.016),c,37,.4,.4,i*.25,0,[0,1,0]);
    solid.quad(pt(i,apron,-.08),pt(i+1,apron,-.08),pt(i+1,apron,.012),pt(i,apron,.012),0x98948c,37,.4,.15);
    // Recessed dark perimeter catch-basin drain groove
    solid.quad(pt(i,radius,.016),pt(i+1,radius,.016),pt(i+1,radius-.08,.075),pt(i,radius-.08,.075),GRANITE_GROOVE,0);
  }

  // Sculpted concentric 5-ripple carved dark charcoal-black granite body.
  // Tagged with welcomeFountain.tile (-58) so the WebGL 2 & WebGPU ripple-water
  // shaders coat the carved granite rings with animated flowing water & reflections.
  const rings=26;
  const profile=[];
  for(let k=0;k<=rings;k++){
    const t=k/rings; // 0 = outer rim, 1 = inner crown bezel
    const r=radius-.08+(crownRadius+.07-(radius-.08))*t;
    const baseH=.075+.505*Math.pow(t,.72);
    // 5 sculptural concentric carved granite ripple crests (fading smoothly at ends)
    const env=Math.sin(t*PI);
    const wave=.019*env*Math.cos(t*5*TAU);
    profile.push([r,baseH+wave])
  }
  const start=solid.tile.length;
  for(let k=0;k<=rings;k++){
    const [r,h]=profile[k];
    const [r0,h0]=profile[Math.max(0,k-1)],[r1,h1]=profile[Math.min(rings,k+1)];
    const dr=r1-r0,dh=h1-h0;
    // Outward-upward normal of the carved ripple ring
    const nr=dh,ny=-dr;
    const inv=1/Math.hypot(nr,ny)||1;
    for(let i=0;i<=seg;i++){
      const ang=TAU*i/seg,sa=Math.sin(ang),ca=Math.cos(ang);
      const n=[sa*nr*inv,ny*inv,ca*nr*inv];
      const shadeRing=.88+.14*Math.sin(k/rings*5*TAU);
      solid.v([sa*r,h,ca*r],n,shade(GRANITE_DARK,shadeRing),i/seg,k/rings,tile);
      if(k&&i){
        const idx=start+k*(seg+1)+i;
        solid.idx.push(idx-seg-2,idx-1,idx,idx-seg-2,idx,idx-seg-1)
      }
    }
  }

  // Brushed stainless-steel central crown bezel ring + 12 radial bronze jet nozzles
  solid.cyl(0,crownTop-.012,0,crownRadius+.075,.046,STEEL,40,crownRadius+.065,0,true);
  solid.cyl(0,crownTop-.002,0,crownRadius+.025,.032,0x8d9396,40,crownRadius+.015,0,true);
  for(let j=0;j<12;j++){
    const ang=TAU*j/12;
    solid.cyl(Math.sin(ang)*nozzleRadius,crownTop+.012,Math.cos(ang)*nozzleRadius,.018,.026,BRONZE,6,.014)
  }
  solid.at();

  // Central circular UW-Madison Crest Medallion (in signage Batch, facing straight up,
  // oriented so the "W" faces south toward Langdon Street visitors!).
  signs.at(x,y+crownTop+.017,z);
  const [u0,v0,uw,vh]=uvOf(RECT.crestDisc);
  const base=signs.tile.length;
  signs.v([0,0,0],[0,1,0],[1,1,1],u0+uw*.5,v0+vh*.5,ALUMNI_SIGN_TILE);
  const discSeg=36;
  for(let i=0;i<=discSeg;i++){
    const ang=TAU*i/discSeg;
    const dx=Math.cos(ang),dz=Math.sin(ang);
    // North (-Z) maps to top of crest rect (v0+vh), South (+Z) to bottom (v0).
    const u=u0+uw*(.5+.47*dx);
    const v=v0+vh*(.5-.47*dz);
    signs.v([dx*crownRadius,0,dz*crownRadius],[0,1,0],[1,1,1],u,v,ALUMNI_SIGN_TILE);
    if(i)signs.idx.push(base,base+i+1,base+i)
  }
  signs.at()
}

// 2. Broad Cast-Limestone Entrance Steps & Stainless-Steel Handrails.
function buildWelcomeSteps(solid){
  const {x,z,angle,halfWidth,first,run,rise,count,start,end,rails,railStart,railEnd}=welcomeStairs;
  solid.at(x,0,z,angle);

  // Lower and upper level concrete/limestone aprons
  const apronSlab=(u0,u1)=>{
    const y0=welcomeTread(u0),y1=welcomeTread(u1);
    solid.quad([u1,y1,halfWidth],[u1,y1,-halfWidth],[u0,y0,-halfWidth],[u0,y0,halfWidth],LIMESTONE,37,halfWidth*2,u1-u0);
    solid.quad([u0,y0-.25,-halfWidth],[u0,y0-.25,halfWidth],[u0,y0,halfWidth],[u0,y0,-halfWidth],LIMESTONE_WARM,37,halfWidth*2,.25);
  };
  apronSlab(start,first);
  apronSlab(first+count*run,end);

  // 8 broad chamfered Indiana limestone steps with subtle mortar joints
  const segs=4,wStep=(halfWidth*2)/segs;
  for(let i=0;i<count;i++){
    const u0=first+i*run,u1=u0+run+.01,y=welcomeStairs.low+(i+1)*rise;
    for(let j=0;j<segs;j++){
      const v0=-halfWidth+j*wStep,v1=v0+wStep;
      solid.quad([u0,y,v1],[u1,y,v1],[u1,y,v0],[u0,y,v0],shade(COPING,.97+.04*((i+j)%2)),37,run,wStep,u0,v0);
      if(j)solid.quad([u0,y+.002,v0+.004],[u1,y+.002,v0+.004],[u1,y+.002,v0-.004],[u0,y+.002,v0-.004],0x8d8578)
    }
    // Riser face + nosing bevel
    solid.quad([u0-.012,y-rise,-halfWidth],[u0-.012,y-rise,halfWidth],[u0-.012,y-.012,halfWidth],[u0-.012,y-.012,-halfWidth],LIMESTONE_WARM,37,halfWidth*2,rise);
    solid.quad([u0-.012,y-.012,-halfWidth],[u0-.012,y-.012,halfWidth],[u0,y,halfWidth],[u0,y,-halfWidth],COPING_EDGE,0);
    // Side closure cheeks
    for(const s of [-1,1]){
      const v=s*halfWidth;
      if(s>0)solid.quad([u0,y-.6,v],[u1,y-.6,v],[u1,y,v],[u0,y,v],LIMESTONE,37,run,.6);
      else solid.quad([u1,y-.6,v],[u0,y-.6,v],[u0,y,v],[u1,y,v],LIMESTONE,37,run,.6);
    }
  }

  // Brushed stainless-steel handrails on both sides of the steps
  for(const v of rails){
    const topU=first+count*run;
    solid.tube([railStart,welcomeGrip(railStart),v],[topU,welcomeGrip(topU),v],.024,.024,STEEL,10);
    solid.tube([topU,welcomeGrip(topU),v],[railEnd,welcomeGrip(railEnd),v],.024,.024,STEEL,10);
    for(const u of [railStart,first+1.5*run,first+4.5*run,topU,railEnd]){
      const y=welcomeTread(u),h=welcomeGrip(u);
      solid.cyl(u,y+.012,v,.064,.022,0x7d8284,10,.056);
      solid.tube([u,y+.015,v],[u,h,v],.021,.021,STEEL,8)
    }
    for(const u of [railStart,topU,railEnd])solid.oval(u,welcomeGrip(u),v,.025,.025,.025,STEEL,8,4)
  }
  solid.at()
}

// Sculptural ornamental shrub & autumn grass clusters crowning the raised planters.
function addPlanterFoliage(solid,corners,soilY,seed,skipPoint){
  const r=random(seed);
  let cx=0,cz=0;
  for(const [x,z] of corners){cx+=x;cz+=z}
  cx/=corners.length;cz/=corners.length;

  // Deterministic point-in-quad sampling inside the planter interior
  const count=corners===ALUMNI_PLANTERS[0].corners?22:18;
  for(let i=0;i<count;i++){
    const u=.14+r()*.72,v=.14+r()*.72;
    const p0=corners[0],p1=corners[1],p2=corners[2],p3=corners[3];
    const x=(1-u)*(1-v)*p0[0]+u*(1-v)*p1[0]+u*v*p2[0]+(1-u)*v*p3[0];
    const z=(1-u)*(1-v)*p0[1]+u*(1-v)*p1[1]+u*v*p2[1]+(1-u)*v*p3[1];
    if(skipPoint&&Math.hypot(x-skipPoint[0],z-skipPoint[1])<.95)continue;
    const kind=i%3;
    if(kind===0){
      // Sculptural autumn ornamental bush (crimson / russet / deep green mounds)
      const col=[0x7d2922,0x3f5b2d,0x9e3528,0x4c6835][Math.floor(r()*4)];
      const rx=.28+r()*.22,ry=.26+r()*.22,rz=.28+r()*.22;
      solid.oval(x,soilY+ry*.65,z,rx,ry,rz,shade(col,.88+.24*r()),8,5,41);
    }else if(kind===1){
      // Ornamental tawny switchgrass fan blades
      const blades=5,h=.42+r()*.36;
      const grassCol=r()>.4?0xb5965d:0x6d7d44;
      for(let k=0;k<blades;k++){
        const a=r()*TAU,lean=.18+r()*.24,w=.048;
        const dx=Math.cos(a),dz=Math.sin(a),px=-dz*w,pz=dx*w;
        const tip=[x+dx*lean,soilY+h,z+dz*lean];
        solid.tri([x-px,soilY,z-pz],[x+px,soilY,z+pz],tip,shade(grassCol,.85+.3*r()),0)
      }
    }else{
      // Compact dark boxwood / flowering accent tuft
      const col=r()>.45?0x3b592c:0xb2303c;
      solid.oval(x,soilY+.18,z,.24+r()*.14,.20+r()*.12,.24+r()*.14,shade(col,.9+.2*r()),7,4,41)
    }
  }
}

// 3. Raised Indiana Limestone Planting Walls + Iconic "ALUMNI PARK" Sign Wall + West Ramp Rail.
function buildPlantersAndSignWall(solid,signs,w){
  for(let idx=0;idx<ALUMNI_PLANTERS.length;idx++){
    const {corners,base,top,signWall}=ALUMNI_PLANTERS[idx];
    const copeH=.14,wallTop=top-copeH,lip=.048;

    // 4 exterior retaining wall faces + overhanging cut-limestone coping caps
    for(let i=0;i<4;i++){
      const a=corners[i],b=corners[(i+1)%4];
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      const nx=-dz/len,nz=dx/len;
      // Verify normal points outward (away from quad centroid)
      let cx=0,cz=0;for(const p of corners){cx+=p[0];cz+=p[1]}cx/=4;cz/=4;
      const mx=(a[0]+b[0])*.5,mz=(a[1]+b[1])*.5;
      const flip=(mx-cx)*nx+(mz-cz)*nz<0?-1:1;
      const ox=nx*flip,oz=nz*flip;
      const [p0,p1]=flip>0?[a,b]:[b,a];

      // Main honed limestone wall face
      solid.quad([p0[0],base,p0[1]],[p1[0],base,p1[1]],[p1[0],wallTop,p1[1]],[p0[0],wallTop,p0[1]],
        LIMESTONE,37,len/1.35,(wallTop-base)/1.35,0,0,[ox,0,oz]);

      // Overhanging cut-limestone coping cap (front face, underside drip, top surface)
      const q0=[p0[0]+ox*lip,p0[1]+oz*lip],q1=[p1[0]+ox*lip,p1[1]+oz*lip];
      const i0=[p0[0]-ox*.34,p0[1]-oz*.34],i1=[p1[0]-ox*.34,p1[1]-oz*.34];
      solid.quad([q0[0],wallTop,q0[1]],[q1[0],wallTop,q1[1]],[q1[0],top,q1[1]],[q0[0],top,q0[1]],
        COPING_EDGE,37,len/1.1,.16,0,0,[ox,0,oz]);
      solid.quad([q0[0],top,q0[1]],[q1[0],top,q1[1]],[i1[0],top,i1[1]],[i0[0],top,i0[1]],
        COPING,37,len/1.2,.42,0,0,[0,1,0]);
      solid.quad([p0[0],wallTop,p0[1]],[p1[0],wallTop,p1[1]],[q1[0],wallTop,q1[1]],[q0[0],wallTop,q0[1]],
        0xb3a894,37,len,.08,0,0,[0,-1,0]);

      // East sign wall front face (edge 0: [79.72,104.48] -> [84.72,105.05], facing south!)
      if(signWall&&i===0){
        const inset=.08,pad=.018;
        const s0=[p0[0]+(p1[0]-p0[0])*(inset/len)+ox*pad,p0[1]+(p1[1]-p0[1])*(inset/len)+oz*pad];
        const s1=[p1[0]-(p1[0]-p0[0])*(inset/len)+ox*pad,p1[1]-(p1[1]-p0[1])*(inset/len)+oz*pad];
        const yBot=base+.30,yTop=wallTop-.04;
        addBoardQuad(signs,
          [s0[0],yBot,s0[1]],[s1[0],yBot,s1[1]],
          [s1[0],yTop,s1[1]],[s0[0],yTop,s0[1]],
          RECT.signWall,ALUMNI_SIGN_TILE
        );
      }
    }

    // Dark recessed mulch soil bed inside the planter
    const soilY=top-.095;
    solid.quad([corners[0][0],soilY,corners[0][1]],[corners[1][0],soilY,corners[1][1]],
      [corners[2][0],soilY,corners[2][1]],[corners[3][0],soilY,corners[3][1]],
      MULCH,37,2.4,2.4,0,0,[0,1,0]);

    // Lush shrubs & ornamental grasses crowning the bed (keep clear of the maple at 72.8, 101.5)
    addPlanterFoliage(solid,corners,soilY,11820+idx*97,idx===1?[72.8,101.5]:null)
  }

  // Brushed stainless-steel double handrail along the West Accessibility Ramp
  const [ax,az]=WEST_RAMP_RAIL.a,[bx,bz]=WEST_RAMP_RAIL.b;
  const posts=5;
  for(let i=0;i<=posts;i++){
    const t=i/posts,px=ax+(bx-ax)*t,pz=az+(bz-az)*t,py=w.altitude(px,pz);
    solid.cyl(px,py+.015,pz,.055,.022,0x7d8284,8,.048);
    solid.tube([px,py+.015,pz],[px,py+.94,pz],.020,.020,STEEL,8);
    if(i>0){
      const pt=(i-1)/posts,ox=ax+(bx-ax)*pt,oz=az+(bz-az)*pt,oy=w.altitude(ox,oz);
      solid.tube([ox,oy+.93,oz],[px,py+.93,pz],.022,.022,STEEL,8);
      solid.tube([ox,oy+.62,oz],[px,py+.62,pz],.014,.014,STEEL,6)
    }
  }
}

// 4. Slender Brushed-Steel Alumni Park Wayfinding Pylon (matching /tmp/issue118-reality.png).
function buildWayfindingKiosk(solid,signs,w){
  const {x,z,yaw}=ALUMNI_KIOSK;
  const y=w.altitude(x,z);
  solid.at(x,y,z,yaw);
  solid.cyl(0,.03,0,.15,.06,0x7a7e80,14,.13);
  solid.cyl(0,1.78,0,.062,3.56,STEEL,14,.056);
  // Twin architectural spotlight heads near top of mast
  for(const s of [-1,1]){
    solid.box(s*.14,2.84,0,.16,.055,.06,DARK_STEEL);
    solid.cyl(s*.21,2.81,0,.034,.08,DARK_STEEL,8,.028)
  }
  // Brushed aluminum backing frame for vertical sign blade
  solid.box(-.22,1.82,0,.44,1.62,.042,DARK_STEEL);
  solid.at();

  signs.at(x,y,z,yaw);
  // Front & back illuminated vertical blade faces
  addBoardQuad(signs,[-.43,1.03,.024],[-.01,1.03,.024],[-.01,2.61,.024],[-.43,2.61,.024],RECT.kiosk,ALUMNI_GLOW_TILE);
  addBoardQuad(signs,[-.01,1.03,-.024],[-.43,1.03,-.024],[-.43,2.61,-.024],[-.01,2.61,-.024],RECT.kiosk,ALUMNI_GLOW_TILE);
  signs.at()
}

// 5. Four Illuminated Etched-Glass & Limestone Alumni Story Pylons along Alumni Way.
function buildStoryPylons(solid,signs,w){
  for(const p of ALUMNI_PYLONS){
    const y=w.altitude(p.x,p.z);
    solid.at(p.x,y,p.z,p.yaw);
    // Honed warm Indiana limestone pedestal base + beveled cap
    solid.box(0,.26,0,1.14,.54,.44,LIMESTONE,37,1.1,true);
    solid.box(0,.555,0,1.20,.065,.50,COPING,37,1.2,true);
    // Dark architectural bronze/steel monolith perimeter frame
    for(const s of [-1,1])solid.box(s*.51,1.44,0,.075,1.72,.20,DARK_STEEL);
    solid.box(0,2.31,0,1.12,.09,.24,DARK_STEEL);
    solid.box(0,.615,0,1.04,.05,.20,DARK_STEEL);
    // Subtle dark backing core between front & back frosted glass faces
    solid.box(0,1.45,0,.92,1.62,.07,0x2a2d30);
    solid.at();

    // Double-sided illuminated etched frosted-glass exhibit panels
    signs.at(p.x,y,p.z,p.yaw);
    const rect=RECT[p.id];
    addBoardQuad(signs,[-.46,.65,.046],[.46,.65,.046],[.46,2.24,.046],[-.46,2.24,.046],rect,ALUMNI_GLOW_TILE);
    addBoardQuad(signs,[.46,.65,-.046],[-.46,.65,-.046],[-.46,2.24,-.046],[.46,2.24,-.046],rect,ALUMNI_GLOW_TILE);
    signs.at()
  }
}

// 6. The Iconic Alumni Park Lantern Spire ("The Lantern") + Curved Stone Gathering Bench.
function buildTheLantern(solid,signs,w){
  const {x,z,plinthRadius,spireHeight,benchRadius}=ALUMNI_LANTERN;
  const y=w.altitude(x,z);
  solid.at(x,y,z);
  // Circular Indiana limestone base plinth & chamfered collar
  solid.cyl(0,.14,0,plinthRadius,.30,LIMESTONE,28,plinthRadius,37,true);
  solid.cyl(0,.31,0,plinthRadius+.04,.06,COPING,28,plinthRadius+.02,37,true);
  // Dark steel base ring
  solid.cyl(0,.37,0,.62,.09,DARK_STEEL,16,.58);

  // 8 tapered dark architectural steel structural ribs rising to spire crown
  const ribs=8,rBot=.56,rTop=.15,hBot=.40,hTop=.40+spireHeight;
  for(let i=0;i<ribs;i++){
    const a=TAU*i/ribs,sa=Math.sin(a),ca=Math.cos(a);
    solid.tube([sa*rBot,hBot,ca*rBot],[sa*rTop,hTop,ca*rTop],.034,.020,DARK_STEEL,6)
  }
  // 4 horizontal structural steel rings + bronze crown finial
  for(const f of [.22,.48,.74,1.0]){
    const r=rBot+(rTop-rBot)*f,h=hBot+(hTop-hBot)*f;
    solid.ring(0,h,0,r,.022,DARK_STEEL,24,5,'xz')
  }
  solid.cyl(0,hTop+.08,0,.16,.12,BRONZE,12,.04,0,true);

  // Curved Indiana limestone & cedar gathering bench along the southwest arc
  const segs=8,a0=PI*.56,a1=PI*1.14;
  for(let i=0;i<segs;i++){
    const t0=a0+(a1-a0)*i/segs,t1=a0+(a1-a0)*(i+1)/segs,tm=(t0+t1)*.5;
    const len=benchRadius*(t1-t0)+.02;
    const bx=Math.cos(tm)*benchRadius,bz=Math.sin(tm)*benchRadius;
    solid.at(x+bx,y,z+bz,tm+PI*.5);
    if(i%3===0||i===segs-1)solid.box(0,.20,0,.22,.42,.44,LIMESTONE,37,.4,true);
    solid.box(0,.44,0,len,.065,.48,CEDAR,12,.6,true);
    solid.box(0,.39,0,len,.04,.34,DARK_STEEL)
  }
  solid.at();

  // Warm-glowing perforated architectural octagonal inner lantern cone
  signs.at(x,y,z);
  const sides=8,irBot=.46,irTop=.11,ihBot=.46,ihTop=hTop-.12;
  const [u0,v0,uw,vh]=uvOf(RECT.lantern);
  for(let i=0;i<sides;i++){
    const ang0=TAU*i/sides,ang1=TAU*(i+1)/sides;
    const p0=[Math.sin(ang0)*irBot,ihBot,Math.cos(ang0)*irBot];
    const p1=[Math.sin(ang1)*irBot,ihBot,Math.cos(ang1)*irBot];
    const p2=[Math.sin(ang1)*irTop,ihTop,Math.cos(ang1)*irTop];
    const p3=[Math.sin(ang0)*irTop,ihTop,Math.cos(ang0)*irTop];
    signs.quad(p0,p1,p2,p3,0xffffff,ALUMNI_GLOW_TILE,uw/sides,vh,u0+(i/sides)*uw,v0)
  }
  signs.at()
}

// 7. One Alumni Place Architectural Monument Plaque & Alumni Way Seating Benches.
function buildOneAlumniPlaceAndBenches(solid,signs,w){
  // One Alumni Place low limestone monument plinth
  const {x,z,yaw}=ALUMNI_ONE_PLACE;
  const y=w.altitude(x,z);
  solid.at(x,y,z,yaw);
  solid.box(0,.34,0,1.52,.72,.32,LIMESTONE,37,1.2,true);
  solid.box(0,.73,0,1.58,.075,.38,COPING,37,1.2,true);
  solid.box(0,.42,.165,1.40,.46,.025,0x27221d);
  solid.at();
  signs.at(x,y,z,yaw);
  addBoardQuad(signs,[-.68,.20,.182],[.68,.20,.182],[.68,.64,.182],[-.68,.64,.182],RECT.onePlace,ALUMNI_SIGN_TILE);
  signs.at();

  // Four architectural limestone & cedar park benches along Alumni Way
  for(const b of ALUMNI_BENCHES){
    const by=w.altitude(b.x,b.z);
    solid.at(b.x,by,b.z,b.yaw);
    for(const s of [-.66,.66])solid.box(s,.21,0,.22,.44,.48,LIMESTONE,37,.45,true);
    solid.box(0,.40,0,1.82,.045,.36,DARK_STEEL);
    for(const d of [-.17,0,.17])solid.box(0,.46,d,1.90,.055,.135,CEDAR,12,.7,true);
    solid.at()
  }
}

function createSignMaterial(light,atlas){
  return material({...light.u,board:{value:atlas}},objVert,common+`
  uniform sampler2D board;
  varying vec3 vP,vN;
  varying vec2 vUv;
  varying float vTile;
  void main(){
    vec4 texel=texture2D(board,vUv);
    if(texel.a<.4)discard;
    vec3 ink=texel.rgb;
    vec3 n=normalize(vN);
    float id=floor(vTile+.5);
    float dusk=climate.y;
    // Soft warm uplight on signage (-59) and warm gallery backlighting on exhibits/Lantern (-60).
    if(id==${ALUMNI_SIGN_TILE}.){
      nightGlow=ink*vec3(1.,.91,.76)*(.02+.24*dusk);
    }else if(id==${ALUMNI_GLOW_TILE}.){
      nightGlow=ink*vec3(1.,.93,.80)*(.06+.48*dusk);
    }
    vec3 litCol=litAt(ink,n,visibility(vP,n),vP);
    if(id==${ALUMNI_GLOW_TILE}.)litCol=mix(litCol,ink*vec3(1.,.97,.91),.12+.14*dusk);
    gl_FragColor=vec4(fogged(litCol,vP),1.);
  }`)
}

export class AlumniPark{
  constructor(scene,w,light){
    this.scene=scene;
    this.w=w;
    this.light=light;
    this.root=new T.Group();
    this.root.name='Alumni Park';

    const solid=new Batch(),signs=new Batch();
    buildWelcomeFountain(solid,signs);
    buildWelcomeSteps(solid);
    buildPlantersAndSignWall(solid,signs,w);
    buildWayfindingKiosk(solid,signs,w);
    buildStoryPylons(solid,signs,w);
    buildTheLantern(solid,signs,w);
    buildOneAlumniPlaceAndBenches(solid,signs,w);

    this.atlas=createAlumniAtlas();
    this.solidMesh=solid.mesh(light.solid);
    this.solidMesh.name='Alumni Park masonry & fountain';
    this.signMaterial=createSignMaterial(light,this.atlas);
    this.signMesh=signs.mesh(this.signMaterial,false);
    this.signMesh.name='Alumni Park signage & exhibits';

    this.root.add(this.solidMesh,this.signMesh);
    scene.add(this.root);
    this.update(ALUMNI_CENTER.x,ALUMNI_CENTER.z)
  }
  update(x,z){
    const d=dist(x,z,ALUMNI_CENTER.x,ALUMNI_CENTER.z);
    this.root.visible=d<ALUMNI_CENTER.cullRadius;
    return this.root.visible
  }
}
