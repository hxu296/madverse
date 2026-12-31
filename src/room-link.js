// One data-only connection per pair. The lower public ID always initiates,
// even if both devices join together. Wait for ICE candidates in a single
// description so signaling remains bounded on a slow connection.
import {validSample,validSignal} from './room-wire.js';
import {validActivity} from './presence.js';

function gathering(pc){
  if(pc.iceGatheringState==='complete')return Promise.resolve();
  return new Promise(resolve=>{
    const complete=()=>{if(pc.iceGatheringState==='complete')finish()};
    const timeout=setTimeout(finish,2200);
    function finish(){
      clearTimeout(timeout);pc.removeEventListener('icegatheringstatechange',complete);resolve()
    }
    pc.addEventListener('icegatheringstatechange',complete)
  })
}
export class RoomLink {
  constructor({remote,send,receive,activity,onTrack,localTrack=null,iceServers}){
    Object.assign(this,{remote,signal:send,receive,activity,onTrack,localTrack,iceServers});
    this.generation=0;
    this.retry=0;
    this.last=0;
    this.audioSender=null;
    this.renegotiating=false
  }
  // A dead channel can read as open for minutes, and ICE also reports a weak
  // signal that heals by itself. Ten silent seconds tell the two apart.
  get open(){
    return this.channel?.readyState==='open'&&
      !(performance.now()-this.last>10000&&/disconnected|failed/.test(this.pc?.iceConnectionState))
  }
  close(){
    const c=this.pc,d=this.channel;
    this.pc=this.channel=this.audioSender=null;
    this.renegotiating=false;
    if(d){d.onmessage=null;d.close()}
    if(c){c.ondatachannel=null;c.ontrack=null;c.close()}
  }
  connect(){
    this.close();
    this.retry=performance.now()+16000;
    const pc=this.pc=new RTCPeerConnection({iceServers:this.iceServers});
    pc.ondatachannel=e=>this.accept(pc,e.channel);
    pc.ontrack=e=>{
      if(pc!==this.pc||e.track?.kind!=='audio')return;
      const stream=e.streams?.[0]||(typeof MediaStream==='function'?new MediaStream([e.track]):null);
      if(stream)this.onTrack?.(stream,e.track)
    };
    return pc
  }
  async attachAudio(pc){
    if(pc!==this.pc||!this.localTrack||typeof pc.addTrack!=='function')return;
    const existing=pc.getTransceivers?.().find(t=>t.receiver?.track?.kind==='audio'||t.sender?.track?.kind==='audio');
    if(existing){
      await existing.sender.replaceTrack(this.localTrack);
      try{existing.direction='sendrecv'}catch{}
      this.audioSender=existing.sender
    }else{
      this.audioSender=pc.addTrack(this.localTrack)
    }
  }
  async setAudioTrack(track,minGeneration=1){
    this.localTrack=track||null;
    const pc=this.pc;
    if(!pc)return;
    if(this.audioSender){
      await this.audioSender.replaceTrack(this.localTrack).catch(()=>{});
      return
    }
    if(!this.localTrack||!this.open||pc.signalingState!=='stable'||this.renegotiating)return;
    this.renegotiating=true;
    const generation=Math.max(this.generation+1,minGeneration);
    this.generation=generation;
    try{
      await this.attachAudio(pc);
      if(pc===this.pc)await this.describe(pc,generation,await pc.createOffer())
    }catch{}
    finally{this.renegotiating=false}
  }
  accept(pc,c){
    if(pc!==this.pc||this.channel||c.label!=='poses-v1'){c.close();return}
    this.channel=c;
    this.sentActivity=0;
    c.onmessage=e=>{
      if(typeof e.data!=='string'||e.data.length>210||c!==this.channel)return;
      let frame;
      try{frame=JSON.parse(e.data)}catch{return}
      if(validSample(frame)){this.last=performance.now();this.receive(frame)}
      else if(validActivity(frame?.activity)&&Number.isInteger(frame.seq)&&frame.seq>0&&frame.seq<=2147483647&&
        Object.keys(frame).length===2)this.activity?.(frame.activity,frame.seq)
    }
  }
  async describe(pc,generation,description){
    if(pc!==this.pc)return;
    await pc.setLocalDescription(description);
    await gathering(pc);
    if(pc!==this.pc||!pc.localDescription)return;
    const {sdp,type}=pc.localDescription;
    const outgoing=[this.remote,generation,type,sdp];
    if(validSignal(outgoing))this.signal(outgoing)
  }
  async start(generation){
    this.generation=generation;
    try{
      const pc=this.connect();
      this.accept(pc,pc.createDataChannel('poses-v1',{ordered:false,maxRetransmits:0}));
      if(this.localTrack)await this.attachAudio(pc);
      await this.describe(pc,generation,await pc.createOffer())
    }catch{if(this.generation===generation)this.close()}
  }
  async handle([from,generation,type,sdp],leader){
    if(from!==this.remote)return;
    try{
      if(type==='answer'&&this.pc?.signalingState==='have-local-offer'&&generation===this.generation){
        await this.pc.setRemoteDescription({type,sdp})
      }else if(type==='offer'&&generation>this.generation){
        const hasAudio=sdp.includes('\r\nm=audio ');
        const liveChannel=this.pc&&this.channel?.readyState==='open';
        if(liveChannel&&hasAudio&&(this.pc.signalingState==='stable'||(!leader&&this.pc.signalingState==='have-local-offer'))){
          this.generation=generation;
          const pc=this.pc;
          if(pc.signalingState==='have-local-offer')await pc.setLocalDescription({type:'rollback'});
          await pc.setRemoteDescription({type,sdp});
          if(pc===this.pc&&this.localTrack&&!this.audioSender)await this.attachAudio(pc);
          if(pc===this.pc)await this.describe(pc,generation,await pc.createAnswer())
        }else if(!leader){
          this.generation=generation;
          const pc=this.connect();
          await pc.setRemoteDescription({type,sdp});
          if(pc===this.pc&&this.localTrack)await this.attachAudio(pc);
          if(pc===this.pc)await this.describe(pc,generation,await pc.createAnswer())
        }
      }
    }catch{if(this.generation===generation)this.close()}
  }
  send(text){
    if(this.open&&this.channel.bufferedAmount<2048){
      try{this.channel.send(text);return true}catch{this.close()}
    }
    return false
  }
}
