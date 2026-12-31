import assert from 'node:assert/strict';
import {FriendRoom} from '../src/friend-room.js';
import {roomCode,sample} from '../src/room-wire.js';

const state={x:0,z:0,foot:0,mode:'walk',yaw:0},player={forward:0,side:0};
const input={state,player,interior:0};
const room=new FriendRoom({code:roomCode(),endpoint:'local',read:()=>input});
room.direct=true;
room.status='live';
const track={},a='a'.repeat(24),b='b'.repeat(24),me='c'.repeat(24);
room.setLocalAudioTrack(track);
let seq=0;
function snapshot(x,interior=0,y=0,age=0){
  const pose=(x,inside,y)=>sample(++seq,{...state,x,foot:y},player,inside,0,false,true);
  room.links({peer:me,incoming:[],members:[
    [me,0,0,pose(0,0,0)],[a,1,age,pose(x,interior,y)],[b,2,0,pose(45,0,0)]
  ]});
  room.routeVoice(input)
}
snapshot(34.99);
const first=room.connections.get(a),second=room.connections.get(b);
assert.equal(first.localTrack,track);
assert.equal(second.localTrack,null);
snapshot(35);
assert.equal(first.localTrack,null);
snapshot(2,3);
assert.equal(first.localTrack,null);
input.interior=3;
snapshot(2,3,4.54);
assert.equal(first.localTrack,null);
snapshot(2,3);
assert.equal(first.localTrack,track);
room.routeVoice(input,performance.now()+2300);
assert.equal(first.localTrack,null);
snapshot(2,3,0,3000);
assert.equal(first.localTrack,null);
input.interior=0;
snapshot(2);
assert.equal(first.localTrack,track);
state.x=45;
room.routeVoice(input);
assert.equal(first.localTrack,null);
assert.equal(second.localTrack,track);
room.setLocalAudioTrack(null);
assert.equal(second.localTrack,null);
console.log('Outbound friend voice gates passed for distance, floor, interior, stale positions, movement and Off.');
