import './car-talk.css';
import {Vector3} from 'three';

const EDGE=12,LOW=.79;

/** The words between the player and a driver, above whoever says them. */
export class CarTalk{
  at=new Vector3();
  constructor(hud){
    const field=document.createElement('div');
    field.id='car-talk';field.setAttribute('aria-live','polite');
    this.node=document.createElement('p');this.node.hidden=true;
    field.append(this.node);hud.prepend(field)
  }
  /** `where` returns the point the driver speaks from. Without it the line is
   * the player's own and stays low on the screen. */
  say(text,where=null){
    this.where=where;this.text=text;
    this.node.hidden=!text;this.node.textContent=text||'';
    this.node.classList.toggle('mine',!where);
    this.box=text?this.node.getBoundingClientRect():null
  }
  update(camera){
    if(!this.text)return;
    const {width,height}=this.box,wide=innerWidth,tall=innerHeight;
    let x=wide*.5,y=tall*LOW,seen=false;
    if(this.where){
      const p=this.at.copy(this.where());
      camera.updateMatrixWorld();
      p.project(camera);
      seen=p.z<1&&Math.abs(p.x)<1&&Math.abs(p.y)<1;
      if(seen){x=(p.x+1)*wide*.5;y=(1-p.y)*tall*.5}
    }
    this.node.classList.toggle('tail',seen);
    const left=Math.max(EDGE,Math.min(wide-width-EDGE,x-width*.5));
    const top=Math.max(EDGE,Math.min(tall-height-EDGE,y-height-10));
    this.node.style.transform=`translate(${Math.round(left)}px,${Math.round(top)}px)`;
    this.node.style.setProperty('--tail',Math.max(18,Math.min(width-18,x-left))+'px')
  }
}
