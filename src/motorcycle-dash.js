// The motorcycle's dash: speed, gear, posted limit and the time of day on one
// small canvas. The rev bar moves all the time, so the cockpit's shader draws
// it and this picture is only made again when a number changes.
//   const dash=new Dash();  dash.show({mph,gear,limit});  dash.texture
import * as T from 'three';

const W=512,H=296,face='"DM Sans Variable",sans-serif';
export const clock=(d=new Date())=>(d.getHours()%12||12)+':'+String(d.getMinutes()).padStart(2,'0');

export class Dash{
  constructor(){
    this.shown='';
    if(typeof document==='undefined'){
      this.texture=new T.DataTexture(new Uint8Array([11,13,16,255]),1,1);this.texture.needsUpdate=true;return
    }
    const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
    this.ink=canvas.getContext('2d',{alpha:false});
    const t=this.texture=new T.CanvasTexture(canvas);
    t.colorSpace=T.NoColorSpace;t.anisotropy=4
  }
  // mph is a whole number, gear 0 is neutral, limit 0 shows no sign.
  show({mph=0,gear=0,limit=0,time=clock()}={}){
    const key=[mph,gear,limit,time].join();
    if(key===this.shown)return false;
    this.shown=key;
    const c=this.ink;
    if(!c)return true;
    const text=(words,x,y,size,color,weight=600,align='left')=>{
      c.font=`${weight} ${size}px ${face}`;c.fillStyle=color;c.textAlign=align;c.fillText(words,x,y)
    };
    const box=(x,y,w,h,r,fill,line,thick=0)=>{
      c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
      if(thick){c.lineWidth=thick;c.strokeStyle=line;c.stroke()}
    };
    c.fillStyle='#0b0d10';c.fillRect(0,0,W,H);
    // Thousands of revs under the bar, red from ten.
    for(let k=0;k<=12;k+=2)text(k,24+368*k/13,97,19,k<10?'#8f99a3':'#e2574c',600,k?'center':'left');
    text(time,492,54,38,'#b9c1c8',600,'right');
    text(mph,262,262,176,'#f4f6f7',700,'right');
    text('mph',274,262,32,'#8f99a3');
    // Gear in a frame of its own, green in neutral.
    const tint=gear?'#8fc0dc':'#5fd28a';
    box(276,132,64,76,12,'#0b0d10',tint,4);
    text(gear||'N',308,191,58,tint,700,'center');
    // The posted limit as the sign at the roadside, amber when over it.
    if(limit){
      const over=mph>limit+2;
      box(376,104,116,172,13,'#f4f4ef',over?'#f0a63a':'#16181b',over?10:4);
      text('LIMIT',434,142,30,'#16181b',700,'center');
      text(limit,434,240,96,'#16181b',700,'center')
    }
    this.texture.needsUpdate=true;return true
  }
  dispose(){this.texture.dispose()}
}
