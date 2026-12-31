// Everything the game needs for the rider: the view from the seat and the sound.
//   const moto=new MotorcycleSeat(light,audio);             // builds nothing yet
//   moto.wear(id);                                          // sleeves of the chosen character
//   moto.render(renderer,camera,player,dt,photo,reduced);   // every frame, in every mode
//   moto.raising=1;                                         // after a jump, no fade
//   moto.horn();  moto.dispose();
// The machine is built when the rider first gets on and is drawn as soon as the
// browser has its shaders. That first time takes a few frames, less than the
// move to the lane does.
import {MotorcycleCockpit} from './motorcycle-cockpit.js';
import {MotorcycleSound} from './motorcycle-sound.js';
import {Engine} from './motorcycle-engine.js';

export class MotorcycleSeat{
  constructor(light,audio,mode='moto'){
    this.light=light;this.mode=mode;this.raising=0;
    this.engine=new Engine();this.sound=new MotorcycleSound(audio,this.engine)
  }
  wear(id){this.character=id;this.view?.wear(id)}
  render(renderer,cam,p,dt,photo,reduced){
    const riding=p.state.mode===this.mode;
    if(riding&&!photo)this.sound.update(p.ride?.values,dt);
    else{
      this.sound.stop();
      if(!riding)this.engine.reset()
    }
    if(!this.view){
      if(!riding)return;
      this.view=new MotorcycleCockpit(this.light,this.engine,this.mode);
      this.view.wear(this.character);
      const ready=()=>{this.ready=true};
      if(renderer.compileAsync)renderer.compileAsync(this.view.scene,this.view.cam).then(ready,ready);else ready()
    }
    if(!this.ready)return;
    this.view.raising=this.raising;
    this.view.render(renderer,cam,p,dt,photo,reduced);
    this.raising=this.view.raising
  }
  horn(){this.sound.horn()}
  dispose(){this.sound.stop();this.view?.dispose();this.view=null;this.ready=false}
}
