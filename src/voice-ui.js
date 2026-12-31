// PUBG-style proximity voice HUD pill and Friends panel voice controls.
import './voice-ui.css';
import {TALK_LABEL} from './voice-keys.js';
import {icon} from './interface.js';

export function voicePanelMarkup(voice,room){
  const mode=voice?.mode||'off';
  const deafened=!!voice?.deafened;
  const unsupported=room?.public&&room.voiceSupported===false;
  const waitingDirect=!room?.public&&mode!=='off'&&room?.peers?.size>0&&!room.fast;
  const note=unsupported
    ?'Proximity voice is not enabled on this server.'
    :mode==='off'
      ?'Opt-in proximity voice · Hear nearby players within 35 m. Your microphone stays off until you turn voice on.'
      :deafened
        ?'Deafened · Your microphone and incoming proximity voices are muted.'
        :mode==='listen'
          ?'Listen-only · Hearing nearby players within 35 m without a microphone.'
          :waitingDirect
            ?'Waiting for friends to enable Voice or Direct connection.'
            :mode==='ptt'
              ?`Hold ${TALK_LABEL} (backquote) or the HUD button to speak within 35 m.`
              :'Open mic active · Speaks automatically when you talk within 35 m.';
  return `<div class="voice-card" data-voice-panel>
    <div class="voice-card-head">
      <strong>${icon(mode==='off'||deafened?'MicOff':'Mic',16)}Proximity voice</strong>
      <button type="button" class="voice-deafen-btn" data-voice-action="deafen"
        aria-pressed="${deafened}" ${mode==='off'||unsupported?'disabled':''}
        title="${deafened?'Undeafen':'Deafen (mute mic & incoming voices)'}">
        ${icon(deafened?'HeadphoneOff':'Headphones',15)}<span>${deafened?'Deafened':'Deafen'}</span>
      </button>
    </div>
    <div class="voice-modes" role="group" aria-label="Voice mode">
      <button type="button" data-voice-mode="off" aria-pressed="${mode==='off'}">Off</button>
      <button type="button" data-voice-mode="ptt" aria-pressed="${mode==='ptt'}" ${unsupported?'disabled':''}>Push-to-Talk <kbd>${TALK_LABEL}</kbd></button>
      <button type="button" data-voice-mode="open" aria-pressed="${mode==='open'}" ${unsupported?'disabled':''}>Open Mic</button>
    </div>
    <small class="voice-card-note">${note}</small>
  </div>`
}

export class VoiceHUD{
  constructor(voice,hud){
    this.voice=voice;
    this.hud=hud||document.getElementById('hud');
    const root=this.root=document.createElement('div');
    if(typeof root?.setAttribute!=='function'||typeof root?.querySelector!=='function'){
      this.mounted=false;
      return
    }
    this.mounted=true;
    root.id='voice-hud';
    root.hidden=true;
    root.setAttribute('role','group');
    root.setAttribute('aria-label','Proximity voice');
    root.innerHTML=`
      <button type="button" class="glass voice-pill" data-voice="main" aria-pressed="false">
        <span class="voice-icon"></span><span class="voice-label">Voice off</span>
      </button>
      <button type="button" class="glass voice-deafen" data-voice="deafen" aria-pressed="false"
        aria-label="Deafen" title="Deafen (mute mic & incoming voices)" hidden>
        ${icon('Headphones',17)}
      </button>`;
    this.main=root.querySelector('[data-voice="main"]');
    this.iconBox=root.querySelector('.voice-icon');
    this.label=root.querySelector('.voice-label');
    this.deafenBtn=root.querySelector('[data-voice="deafen"]');
    this.holdPointer=null;
    this.installEvents();
    this.hud?.append?.(root);
    this.render()
  }
  installEvents(){
    if(!this.mounted||!this.main||!this.deafenBtn)return;
    const stopHold=()=>{
      if(this.holdPointer===null)return;
      this.holdPointer=null;
      this.voice.setPtt(false)
    };
    this.main.addEventListener('pointerdown',e=>{
      if(e.button!==0&&e.pointerType==='mouse')return;
      if(this.voice.mode==='ptt'&&!this.voice.deafened){
        this.holdPointer=e.pointerId;
        this.main.setPointerCapture?.(e.pointerId);
        this.voice.setPtt(true)
      }
    });
    this.main.addEventListener('pointerup',stopHold);
    this.main.addEventListener('pointercancel',stopHold);
    this.main.addEventListener('lostpointercapture',stopHold);
    this.main.addEventListener('click',()=>{
      const v=this.voice;
      if(v.mode==='off'){v.setMode(v.preferredMode);return}
      if(v.deafened){v.setDeafened(false);return}
      if(v.mode==='listen'){v.setMode(v.preferredMode);return}
      if(v.mode==='open'){v.setMode('ptt');return}
      // In PTT mode, pointerdown/up already acted as hold-to-talk.
    });
    this.deafenBtn.addEventListener('click',()=>{
      this.voice.setDeafened(!this.voice.deafened)
    })
  }
  render(){
    if(!this.mounted)return;
    const v=this.voice;
    const show=v.active&&!(v.room?.public&&v.room.voiceSupported===false);
    this.root.hidden=!show;
    if(!show)return;
    const mode=v.mode,deaf=v.deafened,talking=v.speaking;
    let symbol='MicOff',text='Voice off',title='Enable proximity voice';
    if(deaf){
      symbol='HeadphoneOff';text='Deafened';title='Click to undeafen voice'
    }else if(mode==='ptt'){
      symbol='Mic';
      text=talking?'Talking':`Hold ${TALK_LABEL}`;
      title=`Hold ${TALK_LABEL} (backquote) or press and hold to talk`
    }else if(mode==='open'){
      symbol='Mic';
      text=talking?'Talking':'Open mic';
      title='Open mic active · Click to switch to Push-to-Talk'
    }else if(mode==='listen'){
      symbol='Headphones';
      text='Listen only';
      title='Listening to nearby voice · Click to retry microphone'
    }
    this.root.dataset.state=deaf?'deafened':talking?'talking':mode;
    this.main.setAttribute('aria-pressed',String(mode!=='off'&&!deaf));
    this.main.title=title;
    if(this.lastSymbol!==symbol){
      this.lastSymbol=symbol;
      this.iconBox.innerHTML=icon(symbol,17)
    }
    if(this.label.textContent!==text)this.label.textContent=text;
    const showDeafen=mode!=='off';
    this.deafenBtn.hidden=!showDeafen;
    this.deafenBtn.setAttribute('aria-pressed',String(deaf));
    this.deafenBtn.title=deaf?'Undeafen voice':'Deafen (mute mic & incoming voices)';
    this.deafenBtn.setAttribute('aria-label',deaf?'Undeafen voice':'Deafen voice');
    const dSym=deaf?'HeadphoneOff':'Headphones';
    if(this.lastDeafenSymbol!==dSym){
      this.lastDeafenSymbol=dSym;
      this.deafenBtn.innerHTML=icon(dSym,17)
    }
  }
  dispose(){
    this.root.remove()
  }
}
