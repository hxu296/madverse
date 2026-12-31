// A quiet engine and a horn from oscillators, so no recording is needed.
const IDLE=41,REVS=118,GEARS=[0,8,15,23,33,45,60];
function revs(speed){
  const gear=GEARS.findIndex((v,i)=>speed>=v&&speed<GEARS[i+1]);
  const from=GEARS[gear],to=GEARS[gear+1];
  return (gear?.32:0)+(1-(gear?.32:0))*(speed-from)/(to-from)
}
export class CarSound{
  others=new Set();
  constructor(ctx,out){
    this.ctx=ctx;
    const gain=this.gain=ctx.createGain(),filter=this.filter=ctx.createBiquadFilter();
    gain.gain.value=0;filter.type='lowpass';filter.frequency.value=260;
    this.voices=[['sawtooth',1,.6],['triangle',.5,1]].map(([type,pitch,level])=>{
      const voice=ctx.createOscillator(),part=ctx.createGain();
      voice.type=type;part.gain.value=level;
      voice.connect(part);part.connect(filter);voice.start();
      return {voice,pitch}
    });
    filter.connect(gain);gain.connect(out);this.out=out
  }
  engine(on,speed=0){
    const t=this.ctx.currentTime,r=revs(speed);
    this.gain.gain.setTargetAtTime(on?.05+.045*r:0,t,on?.12:.07);
    if(!on)return;
    this.filter.frequency.setTargetAtTime(230+520*r,t,.12);
    for(const {voice,pitch} of this.voices)voice.frequency.setTargetAtTime((IDLE+REVS*r)*pitch,t,.09)
  }
  /** `other` marks someone else's horn, which `quiet` cuts short. */
  horn({level=.075,pitch=1,length=.32,other=false}={}){
    const {ctx,out}=this,t=ctx.currentTime,gain=ctx.createGain();
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(level,t+.02);
    gain.gain.setValueAtTime(level,t+length);gain.gain.linearRampToValueAtTime(0,t+length+.07);
    gain.connect(out);
    if(other)this.others.add(gain);
    for(const note of [415,523]){
      const voice=ctx.createOscillator();
      voice.type='square';voice.frequency.value=note*pitch;
      voice.connect(gain);voice.start(t);voice.stop(t+length+.08);
      voice.onended=()=>voice.disconnect()
    }
    setTimeout(()=>{gain.disconnect();this.others.delete(gain)},1000*length+300)
  }
  quiet(){
    const t=this.ctx.currentTime;
    for(const {gain} of this.others){gain.cancelScheduledValues(t);gain.setTargetAtTime(0,t,.02)}
    this.others.clear()
  }
}
