import assert from 'node:assert/strict';
import {holdToTalk,TALK_CODE} from '../src/voice-keys.js';

const events=[];
const voice={pttReady:true,setPtt:held=>events.push(held)};
const press=(options={})=>holdToTalk({code:'Backquote',target:{},preventDefault(){events.push('handled')},...options},voice);

// Keep G available to assist() even when the microphone is armed.
assert.equal(press({code:'KeyG'}),false);
for(const target of [{tagName:'INPUT'},{tagName:'TEXTAREA'},{isContentEditable:true}]){
  assert.equal(press({target}),false)
}
assert.equal(press({isComposing:true}),false);
voice.pttReady=false;
assert.equal(press(),false);
assert.deepEqual(events,[]);
voice.pttReady=true;
assert.equal(TALK_CODE,'Backquote');
assert.equal(press(),true);
assert.equal(press({repeat:true}),true);
assert.deepEqual(events,['handled',true,'handled']);
console.log('Voice key preserves route following, composition and text entry.');
