// node tests/motorcycle-sound.mjs
// Gears and revs of the motorcycle, and its sound on a fake audio context.
import assert from 'node:assert/strict';
import {Engine,idle,redline,perMeter} from '../src/motorcycle-engine.js';
import {MotorcycleSound} from '../src/motorcycle-sound.js';

const mph=.44704,near=(a,b,e,text)=>assert(Math.abs(a-b)<=e,`${text}: ${a}, not ${b}`);
// ---- Gears
{
  const e=new Engine();
  const run=(seconds,ride,each,dt=1/60)=>{for(let t=0;t<seconds;t+=dt){e.update(ride(t),dt);each?.(t)}};
  let low=Infinity,high=0,last=0;
  run(3,()=>({speed:0}),()=>{low=Math.min(low,e.rpm);high=Math.max(high,e.rpm)});
  assert.equal(e.gear,0);assert(low>idle-60&&high<idle+60&&high-low>5,`idle from ${low} to ${high}`);
  // Pull away gently to 25 mph and on to 45: up through the gears, one by one.
  const ups=[];let v=0;
  const step=(to,rate,ride)=>run(12,()=>{v+=Math.max(-rate/60,Math.min(rate/60,to-v));return {speed:v,...ride()}},()=>{
    assert(e.rpm>1100&&e.rpm<=redline,'revs '+e.rpm);
    if(e.gear!==last){ups.push(e.gear);last=e.gear}
  });
  step(25*mph,3,()=>({throttle:v<25*mph-.2?1:.56}));
  assert.deepEqual(ups,[1,2,3]);near(e.rpm,25*mph*perMeter[3],20,'revs in third');
  step(45*mph,6.5,()=>({throttle:1}));
  assert.deepEqual(ups,[1,2,3,4,5]);assert(e.load>.4);
  // Brake to a stop: back down, shut, and into neutral after a moment.
  ups.length=0;step(0,5,()=>({brake:1}));
  assert(ups.at(-1)===0&&ups.at(-2)===1&&ups.every((g,i)=>!i||g<ups[i-1]),'down through '+ups);
  assert(e.load<.05);
  // A steady speed with a little wobble never hunts between two gears.
  for(let speed=1;speed<=46;speed++){
    e.reset();run(5,t=>({speed:Math.min(speed*mph,t*6),throttle:.6}));
    let gear=e.gear,shifts=0;
    run(20,t=>({speed:speed*mph+.18*Math.sin(t*3),throttle:.6}),()=>{if(e.gear!==gear){gear=e.gear;shifts++}});
    assert(shifts<2,'hunts between gears at '+speed+' mph');
    assert(e.rpm<6000,'screams at '+speed+' mph')
  }
  // The same ride at 15, 60 and 144 pictures a second ends the same way.
  const ends=[15,60,144].map(fps=>{e.reset();run(9,t=>({speed:Math.min(15,t*2.5),throttle:.7}),null,1/fps);return [e.gear,e.rpm]});
  for(const [gear,rpm] of ends){assert.equal(gear,ends[0][0]);near(rpm,ends[0][1],25,'revs')}
  // A jump to a high speed finds its gear at once. Odd input is harmless.
  e.reset();run(.6,()=>({speed:20,throttle:1}));assert(e.gear>=4);
  run(.5,()=>({speed:.1,throttle:0}));assert.equal(e.gear,1);
  e.update();e.update({},0);e.update({speed:-.6,throttle:0},9);assert(Number.isFinite(e.rpm)&&e.rpm>=1100)
}

// ---- A small audio context that keeps its graph and follows its automation
class Param{
  constructor(value=0){this.initial=value;this.events=[]}
  set value(v){this.initial=v;this.events=[]}
  get value(){return this.at(clock)}
  setTargetAtTime(value,time,ease){
    assert([value,time,ease].every(Number.isFinite)&&ease>0&&time>=0);
    this.events.push({value,time,ease});this.events.sort((a,b)=>a.time-b.time)
  }
  cancelScheduledValues(time){this.events=this.events.filter(e=>e.time<time)}
  at(t){
    let v=this.initial;
    this.events.forEach((e,i)=>{
      if(e.time>t)return;
      const until=Math.min(t,this.events[i+1]?.time??t);
      v=e.value+(v-e.value)*Math.exp(-(until-e.time)/e.ease)
    });
    return v
  }
}
let clock=0,all=[];
class Node{
  constructor(kind,params){
    this.kind=kind;this.to=new Set();all.push(this);
    for(const [k,v] of Object.entries(params))this[k]=new Param(v)
  }
  connect(to){assert(to instanceof Node||to instanceof Param);this.to.add(to);return to}
  disconnect(){this.to.clear();this.gone=true}
  start(t=clock){assert(!this.started);this.started=true;this.from=t}
  stop(t=clock){this.end=t}
  setPeriodicWave(w){this.wave=w}
}
const context=()=>({
  state:'running',sampleRate:8000,get currentTime(){return clock},
  createGain:()=>new Node('gain',{gain:1}),
  createBiquadFilter:()=>new Node('filter',{frequency:350,Q:1,gain:0}),
  createWaveShaper:()=>new Node('shaper',{}),
  createOscillator:()=>new Node('oscillator',{frequency:440}),
  createBufferSource:()=>new Node('noise',{playbackRate:1}),
  createPeriodicWave:(re,im)=>{assert.equal(re.length,im.length);return {re,im}},
  createBuffer:(channels,length)=>{const q=new Float32Array(length);return {length,getChannelData:()=>q}}
});
// Time passes. Sources that have ended tell so, as a browser does.
const pass=s=>{clock+=s;for(const n of all)if(n.started&&n.end<=clock&&!n.ended){n.ended=true;n.onended?.()}};
const sounding=()=>all.filter(n=>n.started&&!(n.end<=clock));
const setup=()=>{
  all=[];
  const ctx=context(),mix=ctx.createGain();
  mix.main=true;
  return {enabled:true,zone:'game',ctx,mix}
};
// Loudness of a source at the mixer: the gains on its way, filters left aside.
const level=(n,mix)=>n===mix?1:[...n.to].filter(t=>t instanceof Node).reduce((s,t)=>s+(t.gain&&t.kind==='gain'&&t!==mix?t.gain.at(clock):1)*level(t,mix),0);
const ride={speed:25*mph,throttle:.56,brake:0,limit:25};
const frames=(sound,n,values=ride)=>{for(let i=0;i<n;i++){sound.update(values,1/60);pass(1/60)}};
{
  const audio=setup(),sound=new MotorcycleSound(audio);
  frames(sound,1);
  const made=all.length;frames(sound,240);
  assert.equal(all.length,made,'the graph is built once');
  // Everything leads to the game's own mixer and nothing goes round it.
  const reaches=(n,seen=new Set())=>n===audio.mix||!seen.has(n)&&(seen.add(n),[...n.to].some(t=>t instanceof Param?all.some(m=>Object.values(m).includes(t)&&reaches(m,seen)):reaches(t,seen)));
  assert(all.every(n=>reaches(n)));
  assert(all.filter(n=>n.to.has(audio.mix)).length===1);
  const [beat,breath,noise]=['oscillator','oscillator','noise'].map((k,i)=>all.filter(n=>n.kind===k)[i%2]??all.find(n=>n.kind===k));
  assert(noise.loop&&beat.started&&breath.started&&noise.started);
  // One turn of the wave is two turns of the crank with two firings, 180
  // and 540 degrees apart: gaps of 23 and 69 ms at 1,300 rpm.
  const {re,im}=beat.wave,wave=Array.from({length:1440},(_,i)=>{let s=0;for(let k=1;k<re.length;k++){const a=2*Math.PI*k*i/1440;s+=re[k]*Math.cos(a)+im[k]*Math.sin(a)}return s});
  const top=wave.indexOf(Math.max(...wave)),far=wave.map((v,i)=>[v,i]).filter(([,i])=>Math.min(Math.abs(i-top),1440-Math.abs(i-top))>120).sort((a,b)=>b[0]-a[0])[0];
  const gap=Math.min(Math.abs(far[1]-top),1440-Math.abs(far[1]-top))/1440;
  near(gap,.25,.004,'second firing');assert(far[0]>.6*wave[top]&&far[0]<wave[top],'the second pulse is the softer one');
  near(gap*120/1300,.0231,.0004,'short gap at idle');near((1-gap)*120/1300,.0692,.0004,'long gap at idle');
  near(beat.frequency.at(clock),sound.engine.rpm/120,.05,'pitch follows the revs');
  // Louder with load and speed, yet always soft.
  const at=(values,n=180)=>{frames(sound,n,values);return level(beat,audio.mix)};
  const still=at({speed:0,throttle:0}),cruise=at(ride),pull=at({speed:20,throttle:1});
  assert(still>.01&&cruise>still&&pull>cruise&&pull<.06,`levels ${still}, ${cruise}, ${pull}`);
  assert(level(noise,audio.mix)<.08);
  // The updates end, on pause or in a hidden tab, and so does the sound.
  frames(sound,30);const [out]=all.filter(n=>n.to.has(audio.mix));
  assert(out.gain.at(clock)>.95);
  assert(out.gain.at(clock+.15)>.8,'one slow picture must not interrupt it');
  assert(out.gain.at(clock+.8)<.01,'it should fall silent by itself');
  sound.stop();pass(1);assert.equal(sounding().length,0)
}
// The sound switch, pause, the title, a suspended context and a hidden tab
// end it. It returns on the next picture, and leaves nothing behind.
{
  const audio=setup(),sound=new MotorcycleSound(audio);
  const off=[()=>{audio.enabled=false;return ()=>audio.enabled=true},()=>{audio.zone='pause';return ()=>audio.zone='game'},
    ()=>{audio.zone='title';return ()=>audio.zone='game'},()=>{audio.ctx.state='suspended';return ()=>audio.ctx.state='running'},
    ()=>{globalThis.document={hidden:true};return ()=>delete globalThis.document}];
  for(const silence of off){
    frames(sound,20);assert.equal(sounding().length,3);
    const back=silence();frames(sound,1);
    assert(!sound.nodes);sound.horn();assert(sounding().length<=3,'a horn in silence');
    pass(.5);assert.equal(sounding().length,0,'still sounding');back()
  }
  for(let i=0;i<40;i++){frames(sound,3);sound.stop();sound.stop();pass(.4)}
  assert(all.every(n=>n.gone||n===audio.mix),'nodes are left connected');
  // Without any audio, for a visitor who keeps it off, nothing happens.
  for(const none of [null,undefined,{},{enabled:true,zone:'game'}]){const s=new MotorcycleSound(none);s.start();s.update(ride,1/60);s.horn();s.stop();assert(s.engine.rpm>0)}
}
// The horn: two steady tones between 400 and 500 Hz, once per press.
{
  const audio=setup(),sound=new MotorcycleSound(audio);
  sound.horn();sound.horn();
  const tones=all.filter(n=>n.kind==='oscillator');
  assert.equal(tones.length,2);
  for(const t of tones){const f=t.frequency.at(clock);assert(f>=400&&f<=500);assert(level(t,audio.mix)===0)}
  pass(.15);const loud=level(tones[0],audio.mix);assert(loud>.02&&loud<.05);
  pass(.3);assert(level(tones[0],audio.mix)<.002);
  pass(.4);assert.equal(sounding().length,0);assert(all.every(n=>n.gone||n===audio.mix));
  sound.horn();assert.equal(sounding().length,2,'it can be used again')
}
console.log('Motorcycle sound and gears passed')
