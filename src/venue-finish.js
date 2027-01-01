// Finishes of a big building, drawn on a canvas when a visitor walks in. Every
// picture repeats without a seam. size is its width and height in meters, mean
// its average color, which the baked light bounces from.
import {CanvasTexture,DoubleSide,MeshBasicMaterial,RepeatWrapping,SRGBColorSpace} from 'three';

export const SHEET=2048;
function random(seed){
  return ()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
}
const shade=([r,g,b],k)=>`rgb(${r*k|0},${g*k|0},${b*k|0})`;
// Draw a mark again on the far side of every border it crosses.
const wrap=(c,x,y,r,draw)=>{
  const at=(v,size)=>v<r?[v,v+size]:v>size-r?[v,v-size]:[v];
  for(const i of at(x,c.canvas.width))for(const j of at(y,c.canvas.height)){
    c.save();c.translate(i,j);draw();c.restore()
  }
};
const specks=(c,rnd,n,colors,low,high)=>{
  for(let i=0;i<n;i++){
    const r=low+(high-low)*rnd()**2,a=rnd()*6.3,k=.5+rnd()*.5,x=rnd()*c.canvas.width,y=rnd()*c.canvas.height;
    c.fillStyle=colors[rnd()*colors.length|0];
    wrap(c,x,y,r*1.5,()=>{
      c.rotate(a);c.beginPath();c.moveTo(r,0);c.lineTo(r*.2,r*k);c.lineTo(-r*.9,r*k*.6);c.lineTo(-r*.6,-r*k);c.lineTo(r*.5,-r*k*.8);c.fill()
    })
  }
};
const fill=(c,color)=>{c.fillStyle=color;c.fillRect(0,0,c.canvas.width,c.canvas.height)};
// Boards along the height, strips of random length side by side.
function boards(c,rnd,[w,h],n,base,spread,gap){
  const b=w/n;
  for(let i=0;i<n;i++){
    const joints=[rnd()*h*.4,h*(.45+rnd()*.35)];
    [[joints[0],joints[1]],[joints[1],joints[0]+h]].forEach(([from,to])=>{
      const k=1-spread/2+spread*rnd(),warm=1+(rnd()-.5)*.05;
      for(const o of [0,-h]){
        c.fillStyle=shade([base[0]*warm,base[1],base[2]/warm],k);c.fillRect(i*b,from+o,b+1,to-from);
        for(let g=0;g<5;g++){
          c.fillStyle=`rgba(110,62,20,${.02+.035*((g*7+i*3)%5)/5})`;
          c.fillRect(i*b+b*((g*.217+i*.37)%1),from+o,b*.07,to-from)
        }
        c.fillStyle=gap;c.fillRect(i*b,from+o,b,1.2)
      }
    });
    c.fillStyle=gap;c.fillRect(i*b,0,1,h)
  }
}
const grid=(c,nx,ny,w,color)=>{
  const {width:W,height:H}=c.canvas;c.fillStyle=color;
  for(let i=0;i<=nx;i++)c.fillRect(i*W/nx-w/2,0,w,H);
  for(let j=0;j<=ny;j++)c.fillRect(0,j*H/ny-w/2,W,w)
};
const courses=(c,rnd,rows,per,joint,color)=>{
  const {width:W,height:H}=c.canvas,w=W/per,h=H/rows;
  fill(c,joint);
  for(let j=0;j<rows;j++)for(let i=-1;i<per;i++){
    const x=i*w+(j%2?w/2:0),k=i<0?j*7.3%1:(rnd()+.001)%1;
    if(j%2===0&&i<0)continue;
    const s=j%2&&(i<0||i===per-1)?(j*.37)%1:k;
    c.fillStyle=color(s);c.fillRect(x+1.5,j*h+1.5,w-3,h-3);
    c.fillStyle='rgba(255,255,255,.22)';c.fillRect(x+1.5,j*h+1.5,w-3,1.5);
    c.fillStyle='rgba(40,40,40,.10)';c.fillRect(x+1.5,j*h+h-4,w-3,2.5)
  }
};
const finish=(size,mean,px,draw,more)=>({size,mean,px,draw,...more});
export const FINISHES={
  maple:finish([2.28,4.56],[.74,.44,.19],[1024,1024],(c,r)=>boards(c,r,[1024,1024],40,[228,180,124],.13,'rgba(92,52,20,.34)'),{shine:.12}),
  wood:finish([1.8,2.4],[.52,.26,.09],[512,512],(c,r)=>boards(c,r,[512,512],10,[196,142,90],.16,'rgba(70,38,14,.5)')),
  slats:finish([.64,1.28],[.37,.16,.05],[512,256],(c,r)=>{
    boards(c,r,[512,256],8,[190,130,78],.12,'rgba(60,34,14,.4)');
    for(let i=0;i<8;i++){c.fillStyle='#2b1c12';c.fillRect(i*64+44,0,20,256);c.fillStyle='rgba(255,230,190,.3)';c.fillRect(i*64,0,3,256)}
  }),
  // Upright oak strips on a light wall.
  battens:finish([.72,1.44],[.56,.36,.18],[512,256],(c,r)=>{
    boards(c,r,[512,256],8,[214,170,116],.12,'rgba(90,56,26,.35)');
    for(let i=0;i<8;i++){c.fillStyle='#8d7454';c.fillRect(i*64+40,0,7,256);c.fillStyle='#e6dfd2';c.fillRect(i*64+47,0,17,256);c.fillStyle='rgba(255,240,214,.35)';c.fillRect(i*64,0,3,256)}
  }),
  track:finish([2,2],[.85,.85,.85],[256,256],(c,r)=>{fill(c,'#f0f0f0');specks(c,r,5200,['#dadada','#ffffff','#cfcfcf'],.8,2)}),
  terrazzo:finish([2.4,2.4],[.59,.57,.52],[1024,1024],(c,r)=>{
    fill(c,'#cbc7bf');specks(c,r,9000,['#e6e3dc','#b3aea5','#f3f1ec','#a09a92'],2,8);
    specks(c,r,1500,['#857d74','#6f6a66','#c9b28f','#9c5a50'],2,7);grid(c,2,2,2.4,'#8f8a7f')
  },{shine:.17}),
  tile:finish([2.4,2.4],[.73,.75,.74],[512,512],(c,r)=>{
    fill(c,'#e2e4e2');for(let i=0;i<64;i++){c.fillStyle=`rgba(${r()>.5?'255,255,255':'150,165,170'},${.12*r()})`;c.fillRect(i%8*64,(i>>3)*64,64,64)}
    grid(c,8,8,2.6,'#b4b9b9')
  }),
  deck:finish([1.2,1.2],[.53,.56,.56],[512,512],(c,r)=>{
    for(let i=0;i<576;i++){const k=.94+.1*r();c.fillStyle=shade([200,205,204],k);c.fillRect(i%24*512/24,(i/24|0)*512/24,22,22)}
    grid(c,24,24,2.2,'#9fa6a6')
  },{shine:.1}),
  block:finish([1.6,1.6],[.8,.8,.8],[512,512],(c,r)=>{
    courses(c,r,8,4,'#cfcfcf',k=>shade([238,238,237],.965+.035*k));specks(c,r,2600,['rgba(150,150,150,.25)','rgba(255,255,255,.3)'],.7,1.8)
  }),
  acoustic:finish([1.2,1.2],[.86,.85,.82],[512,512],(c,r)=>{
    fill(c,'#eeede9');specks(c,r,3400,['rgba(150,148,142,.34)','rgba(255,255,255,.6)'],.7,1.9);
    grid(c,2,2,12,'#f9f9f7');grid(c,2,2,2,'#c4c4c0')
  }),
  metal:finish([1.2,1.2],[.74,.74,.74],[256,64],c=>{
    for(let i=0;i<8;i++){const g=c.createLinearGradient(i*32,0,i*32+32,0);
      for(const [t,k] of [[0,250],[.45,246],[.55,196],[.64,178],[.9,190],[1,250]])g.addColorStop(t,shade([k,k,k],1));c.fillStyle=g;c.fillRect(i*32,0,32,64)}
  }),
  carpet:finish([2,2],[.07,.09,.12],[512,512],(c,r)=>{
    for(let i=0;i<16;i++){c.fillStyle=shade([78,84,96],.9+.2*r());c.fillRect(i%4*128,(i>>2)*128,128,128)}
    for(let i=0;i<9000;i++){c.fillStyle=`rgba(${r()>.5?'150,160,178':'24,28,36'},.3)`;c.fillRect(r()*512,r()*512,i%2?4:1.4,i%2?1.4:4)}
  }),
  turf:finish([2,2],[.05,.18,.03],[512,512],(c,r)=>{
    fill(c,'#3f7434');for(let i=0;i<12000;i++){c.fillStyle=['#4d8a3e','#33622b','#5c9a49','#2b5526'][i%4];c.fillRect(r()*512,r()*512,1.5,3+r()*5)}
  }),
  ice:finish([8,8],[.83,.89,.92],[1024,1024],(c,r)=>{
    fill(c,'#eaf2f6');c.lineWidth=1;
    for(let i=0;i<420;i++){
      const x=r()*1024,y=r()*1024,R=40+r()*190,a=r()*6.3,b=a+.3+r()*.7;c.strokeStyle=`rgba(${r()>.4?'255,255,255':'150,178,194'},${.16+.3*r()})`;
      for(const i of [-1024,0,1024])for(const j of [-1024,0,1024]){c.beginPath();c.arc(x+i,y+j,R,a,b);c.stroke()}
    }
  },{shine:.24}),
  water:finish([5,5],[.11,.51,.61],[512,512],(c,r)=>{
    fill(c,'#52b4c6');grid(c,20,20,1.5,'rgba(225,250,252,.25)');
    // Ripples meet in a net of light. Whole waves across the picture repeat.
    const d=c.getImageData(0,0,512,512),q=Math.PI*2/512;
    for(let y=0;y<512;y++)for(let x=0;x<512;x++){
      const u=x*q,v=y*q,a=Math.sin(3*u+2*Math.sin(2*v)+1.3*Math.sin(5*v+u)),b=Math.sin(4*v+2*Math.sin(3*u)+1.2*Math.sin(2*u-3*v));
      const k=34*(1-Math.min(1,2.4*Math.abs(a+b)))+9*Math.sin(u+2*v),i=(y*512+x)*4;
      d.data[i]+=k;d.data[i+1]+=k;d.data[i+2]+=k*.8
    }
    c.putImageData(d,0,0)
  },{shine:.26})
};

// Terrazzo without its shine, for slopes, steps and a second height in a zone.
FINISHES.stone={...FINISHES.terrazzo,shine:0};

// Court markings as [points, width, closed], with the long side along v.
// Turn them by swapping the two numbers of a point.
const box=(w,l)=>[[-w/2,-l/2],[w/2,-l/2],[w/2,l/2],[-w/2,l/2]];
const curve=(x,z,r,a,b,n=24)=>Array.from({length:n+1},(_,i)=>{const t=(a+(b-a)*i/n)*Math.PI/180;return [x+r*Math.cos(t),z+r*Math.sin(t)]});
export function basketball({length:l=28.65}={}){
  const w=15.24,lines=[[box(w,l),.05,true],[[[-w/2,0],[w/2,0]],.05],[curve(0,0,1.83,0,360,36).slice(0,-1),.05,true]];
  for(const s of [-1,1]){
    const f=([x,z])=>[x*s,(l/2-z)*s],hoop=1.6,r=6.75,x=6.6,z=hoop+Math.sqrt(r*r-x*x),a=Math.atan2(z-hoop,x)*180/Math.PI;
    lines.push([[[-1.83,0],[-1.83,5.79],[1.83,5.79],[1.83,0]].map(f),.05],[curve(0,5.79,1.83,0,180).map(f),.05],
      [[[x,0],...curve(0,hoop,r,a,180-a,40),[-x,0]].map(f),.05],[curve(0,hoop,1.22,0,180,16).map(f),.05])
  }
  return lines
}
export const volleyball=()=>[[box(9,18),.05,true],[[[-4.5,0],[4.5,0]],.05],[[[-4.5,-3],[4.5,-3]],.05],[[[-4.5,3],[4.5,3]],.05]];

export function drawSigns(c,signs){
  for(const {at:[x,y,w,h],text='',sub,bg='#17181b',fg='#ffffff',font='700',draw} of signs){
    c.save();c.fillStyle=bg;c.fillRect(x-4,y-4,w+8,h+8);
    c.beginPath();c.rect(x,y,w,h);c.clip();c.translate(x,y);
    if(draw)draw(c,w,h);
    else{
      const size=Math.min(h*(sub?.46:.62),1e3);
      c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle';
      c.font=`${font} ${size}px "DM Sans Variable",sans-serif`;
      c.fillText(text,w/2,h*(sub?.36:.54),w*.92);
      if(sub){c.font=`500 ${h*.24}px "DM Sans Variable",sans-serif`;c.fillText(sub,w/2,h*.75,w*.92)}
    }
    c.restore()
  }
}
// WebGPU develops linear light in one last pass. Three's plain materials get
// the same curve here for WebGL, the only renderer that reads it. Keep it in
// step with develop() in native-sky.js.
const develop=`
vec3 hallTone(vec3 c){
  c=max(c,vec3(0.));
  c*=mix(vec3(.951,.99,1.057),vec3(1.015,1.,.987),smoothstep(.08,.54,dot(c,vec3(.2126,.7152,.0722))));
  float peak=max(c.r,max(c.g,c.b));
  if(peak>.844){
    vec3 knee=vec3(.844),rolled=min(c,knee)+.156*(vec3(1.)-exp(-max(c-knee,vec3(0.))/.156));
    c=mix(c*max(rolled.r,max(rolled.g,rolled.b))/peak,rolled,.63+.257*smoothstep(.887,1.51,peak));
  }
  vec3 s=mix(12.92*c,1.055*pow(c,vec3(1./2.4))-vec3(.055),step(vec3(.0031308),c));
  return s+.16*s*(vec3(1.)-s)*(s*2.-vec3(.867));
}
`;
const encode=s=>{s.fragmentShader=develop+s.fragmentShader.replace('#include <colorspace_fragment>','gl_FragColor.rgb=hallTone(gl_FragColor.rgb);')};
export const unlit=options=>Object.assign(new MeshBasicMaterial(options),{onBeforeCompile:encode});
// One unlit material per finish, for the lifetime of a visit.
export class Finishes{
  constructor(signs,anisotropy=4){this.signs=signs;this.anisotropy=anisotropy;this.made=new Map()}
  picture(mat){
    const canvas=document.createElement('canvas'),f=FINISHES[mat];
    [canvas.width,canvas.height]=f?f.px:[SHEET,SHEET];
    const c=canvas.getContext('2d',{willReadFrequently:mat==='water'});
    if(f)f.draw(c,random(mat.length*977+mat.charCodeAt(0)));
    else{fill(c,'#808080');drawSigns(c,this.signs)}
    const t=new CanvasTexture(canvas);
    t.name='Venue '+mat;t.colorSpace=SRGBColorSpace;t.anisotropy=this.anisotropy;
    if(f)t.wrapS=t.wrapT=RepeatWrapping;
    return t
  }
  get(mat,clear=false){
    const k=mat+(clear?' clear':'');
    if(!this.made.has(k)){
      // WebGPU draws both sides of every face, so WebGL does too.
      const o={vertexColors:true,side:DoubleSide};
      if(mat==='glass')Object.assign(o,{transparent:true,opacity:.08,depthWrite:false,forceSinglePass:true});
      else if(mat!=='paint')o.map=clear?this.get(mat).map:this.picture(mat);
      // A polished floor lets a little of the mirrored room through.
      if(clear)Object.assign(o,{transparent:true,opacity:1-FINISHES[mat].shine,depthWrite:false,forceSinglePass:true});
      const m=unlit(o);m.name='Venue '+k;this.made.set(k,m)
    }
    return this.made.get(k)
  }
  owns(m){return m.name.startsWith('Venue ')&&[...this.made.values()].includes(m)}
  dispose(){for(const m of this.made.values()){m.map?.dispose();m.dispose()}this.made.clear()}
}
