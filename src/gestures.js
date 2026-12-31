import {DANCES,DANCE_MS} from './room-dance.js';
import './gestures.css';

const moves=[{kind:'wave',name:'Wave'},...DANCES];
const drawing={
  wave:'M14 15l-6 4-3 6M18 15l6-3 2-7M16 23l-5 9M16 23l5 9M29 3l1 4M23 2l-1 4',
  step:'M13 15l-6 1-4-5M17 15l5 4 6-1M15 23l-9 8M15 23l4 8M22 28h8l-3-3m3 3-3 3',
  twist:'M12 15l-6 5 6 1M18 15l6 3-5 4M14 23l-3 9M14 23l7 2-3 7M5 11q4-3 7-2M22 10q9 3 7 7l-3-2',
  groove:'M13 15l-6-3-2-8M19 15l6-3 2-8M16 23l-7 9M16 23l7 9M12 3l1-2M20 3l-1-2'
};
const figure=kind=>`<svg width="37" height="39" viewBox="0 0 33 36" aria-hidden="true"
  fill="none" stroke="currentColor" stroke-width="2.55" stroke-linejoin="round" stroke-linecap="round">
  <circle cx="16" cy="9" r="3.45" fill="currentColor" stroke="none"/>
  <path stroke-width="5.6" d="M16 15l${kind==='twist'?'-2':'0'} 7"/>
  <path d="${drawing[kind]}"/></svg>`;

function blocked({player,state,drone,fishing,snack,interior},kind){
  if(drone?.flying)return 'Land your drone to dance.';
  if(fishing?.busy)return 'Put the fishing rod away to dance.';
  if(state.mode!=='walk')return 'Switch to Walk to dance.';
  if(kind!=='wave'&&interior?.quietAt?.(state.x,state.z,state.foot))return 'Quiet space. Step out to dance.';
  if(player.chair)return 'Stand up to dance.';
  if(player.airborne||player.perched)return 'Stand on solid ground to dance.';
  if(snack?.active)return 'Put your food or drink away to dance.';
  return ''
}

// A local pose also works on older servers. Only a live activity-capable
// connection receives dances. Waves use the original greeting counter.
export class Gestures{
  constructor(friends,activity){
    this.friends=friends;
    this.activity=activity;
    this.button=document.getElementById('gesture-button');
    this.caption=this.button.querySelector('span');
    this.show('Gestures')
  }
  get shared(){
    const room=this.friends.room;
    return room?.status==='live'&&room.activity!==undefined
  }
  get dance(){return this.pose?.kind!=='wave'&&this.shared?this.pose:undefined}
  show(text){
    this.caption.textContent=text;
    this.button.title=text+' (N)';
    this.button.setAttribute('aria-label',text);
    this.button.classList.toggle('reply',!!this.reply);
    this.button.classList.toggle('performing',!!this.pose);
    if(this.reply||this.pose)this.button.removeAttribute('aria-haspopup');
    else this.button.setAttribute('aria-haspopup','dialog')
  }
  clearReply(){
    if(!this.reply)return;
    clearTimeout(this.timer);
    this.reply=this.source=null;
    this.show('Gestures')
  }
  offer(kind,ms,source){
    const {game,view}=this.friends;
    if(this.pose||this.reply||view()!=='game'||game.drone?.flying||game.fishing?.busy||
      kind!=='wave'&&blocked(game))return;
    this.reply=kind;this.source=source;
    this.show(kind==='wave'?'Wave back':'Join dance');
    this.timer=setTimeout(()=>this.clearReply(),ms)
  }
  toggle(){
    if(this.pose)return this.stop();
    if(this.reply)return this.play(this.reply);
    this.friends.popup('gestures')
  }
  mount(){
    this.clearReply();
    const {game,room,panel}=this.friends;
    const live=room?.status==='live';
    const reason=blocked(game);
    const note=reason||(!live?'Solo preview. Join friends to share your moves.':
      !this.shared?'Others can see waves. Dances are a local preview on this server.':
      'Players nearby can see your moves. Move to stop.');
    const box=panel.querySelector('#gestures');
    box.innerHTML=`<div class="gesture-grid">${moves.map(({kind,name})=>
      `<button type="button" data-move="${kind}" ${kind!=='wave'&&reason?'disabled':''}>
        ${figure(kind)}<span>${name}</span></button>`).join('')}</div>
      <p class="note">${note}</p>`;
    box.onclick=e=>{
      const b=e.target.closest('[data-move]');
      if(!b||b.disabled)return;
      this.friends.dismiss();
      this.play(b.dataset.move)
    };
    box.querySelector('button').focus({preventScroll:true})
  }
  play(kind){
    const {game,room,view,toast}=this.friends;
    if(view()!=='game'||!moves.some(m=>m.kind===kind))return;
    const wave=kind==='wave',reason=blocked(game,kind),now=performance.now();
    if(!wave&&reason){this.clearReply();toast(reason);return}
    if(wave&&now-this.wavedAt<1280)return;
    this.clearReply();
    this.stop();
    this.activity?.();
    const live=room?.status==='live';
    const audience=live&&room.peers.size;
    if(!reason&&!game.player.goal&&game.player.speed<.05){
      this.pose={kind,started:now};
      this.show('Stop');
      game.force=true
    }
    if(wave){
      this.wavedAt=now;
      if(audience)room.wave();
      if(!this.pose||!audience)toast(audience?'You waved':this.pose?'Wave · Solo preview':'Wave to a nearby player on foot.',1650,'Hand')
    }else if(!this.pose)toast('Stop moving to dance.');
    else if(this.shared)room.gesture()
  }
  tick(){
    if(!this.pose)return;
    const {game}=this.friends;
    const {kind,started}=this.pose;
    if(blocked(game,kind)||game.player.goal||game.player.speed>.05||
        performance.now()-started>=(kind==='wave'?1900:DANCE_MS))this.stop()
  }
  stop(){
    if(!this.pose)return;
    const share=!!this.dance;
    this.pose=null;
    this.show('Gestures');
    this.friends.game.force=true;
    if(share)this.friends.room.gesture()
  }
  reset(){this.clearReply();this.stop()}
}
