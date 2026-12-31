import assert from 'node:assert/strict';
import {RoomLink} from '../src/room-link.js';

const ids=['a'.repeat(24),'b'.repeat(24)];
const tracks=[{kind:'audio',id:1},{kind:'audio',id:2}];
const data='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
class Connection{
  signalingState='stable';
  iceGatheringState='complete';
  createDataChannel(label){return {label,readyState:'connecting',bufferedAmount:0,close(){this.readyState='closed'}}}
  addTransceiver(track){
    const sender={track:track.kind?track:null,async replaceTrack(next){this.track=next}};
    return this.audio={sender,receiver:{track:{kind:'audio'}}}
  }
  getTransceivers(){return [this.audio]}
  async createOffer(){return {type:'offer',sdp:data+(this.audio?'m=audio 9 UDP/TLS/RTP/SAVPF 111\r\n':'')}}
  async createAnswer(){return {type:'answer',sdp:this.remote.sdp}}
  async setLocalDescription(d){this.localDescription=d;this.signalingState=d.type==='offer'?'have-local-offer':'stable'}
  async setRemoteDescription(d){
    this.remote=d;
    this.signalingState=d.type==='offer'?'have-remote-offer':'stable';
    if(!this.audio&&d.sdp.includes('m=audio'))this.addTransceiver('audio')
  }
  close(){this.signalingState='closed'}
}
globalThis.RTCPeerConnection=Connection;
for(const [a,b,early] of [[5,5,false],[7,99,false],[91,3,true],[null,35,false]]){
  const signals=[],offers=[];
  const links=ids.map((id,i)=>new RoomLink({remote:ids[1-i],send:([,gen,type,sdp])=>{
    if(type==='offer')offers.push(i);
    signals.push(()=>links[1-i].handle([id,gen,type,sdp],i===1))
  }}));
  const [first,second]=links;
  const enable=()=>Promise.all([a&&first.setAudioTrack(tracks[0],a),second.setAudioTrack(tracks[1],b)]);
  const start=first.start(1);
  if(early)await enable();
  await start;
  await signals.shift()();
  await signals.shift()();
  const channel=second.pc.createDataChannel('poses-v1');
  second.accept(second.pc,channel);
  for(const [i,l] of links.entries()){
    l.channel.readyState='open';
    l.channel.send=data=>links[1-i].channel.onmessage({data})
  }
  const pcs=links.map(l=>l.pc);
  for(const l of links)l.channel.onopen();
  if(!early)await enable();
  await new Promise(setImmediate);
  assert.deepEqual(offers,[0,0],'only the lower ID upgrades the existing channel');
  await signals.shift()();
  await signals.shift()();
  for(const [i,l] of links.entries()){
    assert.equal(l.pc,pcs[i]);
    assert.equal(l.pc.signalingState,'stable');
    assert.equal(l.audioSender.track,i===0&&!a?null:tracks[i]);
    await l.setAudioTrack(null);
    assert.equal(l.audioSender.track,null);
    await l.setAudioTrack(tracks[i]);
    assert.equal(l.audioSender.track,tracks[i])
  }
  assert.equal(signals.length,0);
  second.audioSender.replaceTrack=async()=>{throw Error('replace failed')};
  await second.setAudioTrack(null);
  assert.equal(second.pc,null,'failed detach closes transport');
  first.close()
}
console.log('Simultaneous, early and one-sided Friend Room voice upgrades passed.');
