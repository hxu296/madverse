// The motorcycle's sound, made in code and played through the game's mixer.
//   const sound=new MotorcycleSound(audio);        // audio is the game's Outdoors
//   sound.update({speed,throttle,brake,limit},dt);   // every frame while riding
//   sound.stop();  sound.horn();
// update() starts the engine when needed. It follows the sound switch, and it
// falls silent by itself soon after the updates end: on pause, indoors, in
// photo mode or in a hidden tab. No sound is fetched.
import {PI,clamp} from './geo.js';
import {Engine} from './motorcycle-engine.js';

// Two pulses per two turns of the crank, half a turn apart, so the gaps
// between them are one to three. That uneven beat is the voice of a twin.
function pulses(ctx,parts,width,second){
  const re=new Float32Array(parts+1),im=new Float32Array(parts+1);
  for(let k=1;k<=parts;k++){
    const a=Math.exp(-((k/width)**1.15));
    re[k]=a*(1+second*Math.cos(k*PI/2));im[k]=a*second*Math.sin(k*PI/2)
  }
  return ctx.createPeriodicWave(re,im)
}
function soften(n=513){
  return Float32Array.from({length:n},(_,i)=>Math.tanh(1.8*(2*i/(n-1)-1))/Math.tanh(1.8))
}
// Steady noise for the intake, the tires and the wind, the same on every start.
function hush(ctx){
  const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),q=buffer.getChannelData(0);
  let seed=77031;
  for(let i=0;i<q.length;i++){seed=Math.imul(seed^seed>>>15,2246822519)+i|0;q[i]=(seed>>>0)/2147483648-1}
  return buffer
}

export class MotorcycleSound{
  constructor(audio,engine=new Engine()){this.audio=audio;this.engine=engine;this.nodes=null;this.beep=0}
  // The same conditions under which the rest of the game may be heard.
  get audible(){
    const a=this.audio;
    return !!(a?.enabled&&a.zone==='game'&&a.ctx&&a.mix&&a.ctx.state==='running'&&!globalThis.document?.hidden)
  }
  start(){
    if(this.nodes||!this.audible)return;
    const {ctx,mix}=this.audio,made=[];
    const node=(kind,set={},...to)=>{
      const n=ctx['create'+kind]();made.push(n);
      for(const [k,v] of Object.entries(set))if(n[k]?.setTargetAtTime)n[k].value=v;else n[k]=v;
      for(const t of to)n.connect(t);
      return n
    };
    const out=node('Gain',{gain:0},mix);
    // Exhaust: the pulses, a soft clip that bites with load, then the pipe.
    const tone=node('Gain',{gain:0},out);
    const floor=node('BiquadFilter',{type:'highpass',frequency:42,Q:.6},tone);
    const body=node('BiquadFilter',{type:'peaking',frequency:640,Q:.9,gain:4},floor);
    const box=node('BiquadFilter',{type:'peaking',frequency:310,Q:1.1,gain:4},body);
    const pipe=node('BiquadFilter',{type:'peaking',frequency:112,Q:1.1,gain:3},box);
    const low=node('BiquadFilter',{type:'lowpass',frequency:500,Q:.5},pipe);
    const shape=node('WaveShaper',{curve:soften()},low),drive=node('Gain',{gain:.5},shape);
    const beat=node('Oscillator',{frequency:11},drive);beat.setPeriodicWave(pulses(ctx,128,21,.9));
    // Intake hiss that breathes with the same beat.
    const noise=node('BufferSource',{buffer:this.hush??=hush(ctx),loop:true});
    const hiss=node('Gain',{gain:0},out),gate=node('Gain',{gain:.35},hiss);
    const band=node('BiquadFilter',{type:'bandpass',frequency:900,Q:.7},gate);noise.connect(band);
    const depth=node('Gain',{gain:.5},gate.gain);
    const breath=node('Oscillator',{frequency:11},depth);breath.setPeriodicWave(pulses(ctx,24,8,.9));
    // Air over the helmet, and tires on the road.
    const wind=node('Gain',{gain:0},out),air=node('BiquadFilter',{type:'lowpass',frequency:420,Q:.4},wind);noise.connect(air);
    const tires=node('Gain',{gain:0},out),road=node('BiquadFilter',{type:'bandpass',frequency:760,Q:.5},tires);noise.connect(road);
    const sources=[beat,breath,noise];
    for(const s of sources)s.start();
    this.nodes={ctx,out,tone,low,drive,beat,breath,band,hiss,wind,air,tires,sources,made};
    this.watch()
  }
  update(values={},dt=0){
    const e=this.engine.update(values,dt);
    if(!this.audible)return this.stop();
    this.start();
    const n=this.nodes,now=n.ctx.currentTime,{rpm,load}=e;
    const go=(p,v,ease=.03)=>p.setTargetAtTime(v,now,ease);
    const pace=clamp(Math.abs(values.speed||0)/27);
    go(n.beat.frequency,rpm/120);go(n.breath.frequency,rpm/120);
    go(n.drive.gain,.42+.5*load);
    go(n.low.frequency,390+rpm*.075+1500*load,.05);
    go(n.tone.gain,.029+.015*load+.008*rpm/1e4,.05);
    go(n.band.frequency,700+rpm*.13);go(n.hiss.gain,.0025+.008*load,.05);
    go(n.wind.gain,.055*pace*pace,.2);go(n.air.frequency,300+380*pace,.2);
    go(n.tires.gain,.011*pace,.12);
    // Fade out by itself if the next update never comes.
    const {gain}=n.out;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(1,now,.07);gain.setTargetAtTime(0,now+.3,.07);
    this.heard=now
  }
  // Let go of the silent graph once the updates have ended for good.
  watch(){
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>{
      if(!this.nodes)return;
      if(this.nodes.ctx.currentTime-(this.heard??0)>1)this.stop();else this.watch()
    },1500);
    this.timer.unref?.()
  }
  stop(){
    const n=this.nodes;
    if(!n)return;
    this.nodes=null;clearTimeout(this.timer);
    const now=n.ctx.currentTime,{gain}=n.out;
    gain.cancelScheduledValues(now);gain.setTargetAtTime(0,now,.04);
    n.sources[0].onended=()=>{for(const m of n.made)m.disconnect()};
    for(const s of n.sources)s.stop(now+.3)
  }
  // Two steady tones, one short friendly beep.
  horn(){
    if(!this.audible)return;
    const {ctx,mix}=this.audio,now=ctx.currentTime;
    if(now<this.beep)return;
    this.beep=now+.3;
    const amp=ctx.createGain(),soft=ctx.createBiquadFilter();
    soft.type='lowpass';soft.frequency.value=1900;
    amp.gain.value=0;amp.gain.setTargetAtTime(.034,now,.012);amp.gain.setTargetAtTime(0,now+.32,.03);
    soft.connect(amp);amp.connect(mix);
    const tones=[415,500].map(f=>{
      const o=ctx.createOscillator();
      o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(8),Float32Array.from([0,1,.55,.42,.24,.16,.1,.06])));
      o.frequency.value=f;o.connect(soft);o.start(now);o.stop(now+.6);return o
    });
    tones[1].onended=()=>{for(const n of [...tones,soft,amp])n.disconnect()}
  }
}
