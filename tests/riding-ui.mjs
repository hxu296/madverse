// Get on and off the motorcycle through the real main.js: buttons, keys, links, map and panels.
// Only the renderer is replaced, so this needs no WebGL. Run it against a Vite dev server.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=(process.env.URL||process.env.GAME_URL||'http://127.0.0.1:5174').replace(/\/$/,'');
const stub=`
import {readCampus} from '/src/geo.js';
import {Player} from '/src/player.js';
import {Drone} from '/src/drone.js';
export class Runtime{
  constructor(canvas,state,settings,audio,toast){
    Object.assign(this,{canvas,state,settings,audio,toast});
    this.optics={temporal:{reset(){}},rays:{reset(){}}};this.rays={generation:0};
    this.camera=new T.PerspectiveCamera(64,innerWidth/innerHeight,.065,11200);
    this.lake={fleet:[]};this.traffic={cars:[],people:[]};this.moto={horn(){}}
  }
  async prepare(){
    this.world=this.audio.world=await readCampus();
    this.player=new Player(this.world,this.state,this.audio,this.toast);
    this.player.ride.around=()=>this.traffic;
    this.drone=new Drone(this.world,this.player);
    this.ready=true;return this
  }
  async arrive(p,progress){this.player.relocate(p);progress(1)}
  render(){this.force=false;this.player.camera(this.camera,true)}
  launchDrone(){this.drone.launch(this.settings.reduce)}
  async landDrone(){this.drone.land()}
  setPiers(on){this.world.setPiers(on)}
}`;
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-gpu']});
const errors=[],sent=[];
async function open(query,{touch=false,saved}={}){
  const context=await browser.newContext({hasTouch:touch,isMobile:touch,viewport:touch?{width:390,height:844}:{width:1280,height:760}});
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.routeWebSocket(u=>u.protocol==='ws:',ws=>ws.onMessage(m=>sent.push(m)));
  await page.route(u=>u.pathname==='/src/runtime.js',async route=>{
    const three=(await(await route.fetch()).text()).match(/import \* as T from [^;]+;/)?.[0];
    return route.fulfill({contentType:'application/javascript',body:three+'\n'+stub})
  });
  if(saved)await page.addInitScript(s=>{if(!localStorage.length)localStorage.setItem('mendota.v1',JSON.stringify(s))},saved);
  await page.goto(base+'/'+query);await page.waitForSelector('#where svg');
  const hit=q=>touch?page.locator(q).first().tap():page.locator(q).first().click();
  const get=()=>page.evaluate(()=>{
    const {state:s,player:p}=tour,q=x=>document.querySelector(x);
    return {mode:s.mode,x:s.x,z:s.z,yaw:s.yaw,speed:s.speed,look:p.ride.look,view:tour.view(),
      pressed:[...document.querySelectorAll('#hud .modes [aria-pressed=true]')].map(b=>b.dataset.do).join(),
      text:q('#toast').classList.contains('visible')?q('#toast').textContent:'',
      limit:q('#limit').hidden?null:+q('#limit strong').textContent,bell:q('#speed button').getAttribute('aria-label'),
      nav:q('#nav').hidden?null:q('#nav-info').textContent}
  });
  const start=async()=>{await hit('#play');await page.waitForFunction(()=>window.tour?.view()==='game')};
  const says=text=>page.waitForFunction(([text,flags])=>{
    const t=document.querySelector('#toast');return t.classList.contains('visible')&&new RegExp(text,flags).test(t.textContent)
  },[text.source,text.flags]);
  return {page,context,hit,get,start,says,key:k=>page.keyboard.press(k)}
}
const onStreet=page=>page.evaluate(async()=>{
  const {streets}=await import('/src/streets.js'),{state:s,game}=tour;
  return streets(game.world).outside(s.x,s.z,s.yaw,s.foot)===0
});
try{
  // A link starts in the nearest lane and names the street. A place far from any starts on foot.
  {
    const {page,context,get,start,hit,says,key}=await open('?start=library&mode=moto');
    assert.equal(await page.getAttribute('#title [data-do=moto]','aria-pressed'),'true');
    await start();
    let s=await get();
    assert.equal(s.mode,'moto');await says(/^Motorcycle · Langdon Street, \d+ m away$/);
    await says(/^W to ride at the limit · Shift for 45 mph · Space to brake$/);
    assert.equal(s.limit,25);assert.equal(s.bell,'Sound horn');assert.ok(await onStreet(page));
    // W rides, a drag looks aside without steering, R sounds the horn and nothing rings the bell.
    await page.evaluate(()=>{const {audio,game}=tour;window.heard=[];audio.ring=()=>heard.push('bell');game.moto.horn=()=>heard.push('horn')});
    await page.keyboard.down('w');await page.waitForFunction(()=>tour.state.speed>5);
    const yaw=(await get()).yaw;
    await page.mouse.move(600,300);await page.mouse.down();await page.mouse.move(760,300,{steps:4});
    s=await get();assert.ok(s.look>15,'the view did not turn');assert.equal(s.yaw,yaw,'a look steered');
    await page.mouse.up();await page.keyboard.up('w');
    await key('r');await hit('#speed button');
    // Every panel, the map and photo mode leave it where it is.
    await page.keyboard.down('Space');await page.waitForFunction(()=>!tour.state.speed);await page.keyboard.up('Space');
    const {x,z}=await get();
    for(const k of ['Escape','h','v','o','i','m','p']){
      await key(k);await page.waitForFunction(()=>tour.view()!=='game');
      await key('Escape');await page.waitForFunction(()=>tour.view()==='game')
    }
    s=await get();assert.deepEqual([s.x,s.z,s.mode],[x,z,'moto']);
    // The drone flies from the motorcycle as well. The same keys steer the drone then, and the
    // motorcycle waits in its lane until its rider is back.
    await key('u');await page.keyboard.down('w');
    await page.waitForFunction(()=>Math.hypot(tour.game.drone.x-tour.state.x,tour.game.drone.z-tour.state.z)>30);
    await page.keyboard.up('w');
    for(const k of ['b','1','r'])await key(k);
    s=await get();assert.deepEqual([s.x,s.z,s.mode,s.speed],[x,z,'moto',0]);
    await key('u');await key('u');await page.waitForFunction(()=>!tour.game.drone.flying&&tour.view()==='game');
    await page.keyboard.down('w');await page.waitForFunction(()=>tour.state.speed>5);await page.keyboard.up('w');
    await page.keyboard.down('Space');await page.waitForFunction(()=>!tour.state.speed);await page.keyboard.up('Space');
    // The map has no routes for it yet. It says so, points the way and refuses Follow.
    await key('m');await page.locator('.atlas-entry',{hasText:'Bascom Hill'}).click();
    assert.match(await page.locator('.atlas-distance').textContent(),/Motorcycle routes come later/);
    await page.getByRole('button',{name:'Point the way'}).click();
    await page.waitForFunction(()=>!document.querySelector('#nav').hidden);
    s=await get();assert.match(s.text,/^Motorcycle routes come later/);assert.match(s.nav,/^Bascom Hill/);
    await key('g');assert.match((await get()).text,/^Follow can’t ride/);
    assert.equal(await page.evaluate(()=>tour.guide.active),false);
    // Off and on again. The view stays, and the arrow and a walking route take turns. Only a bicycle
    // rings on mounting.
    const seen=await page.evaluate(()=>{tour.player.turnView(70,0);return tour.player.ride.viewYaw});
    await key('1');s=await get();assert.equal(s.mode,'walk');assert.equal(s.limit,null);assert.equal(s.bell,'Ring bike bell');
    assert.equal(s.yaw,seen);
    const route=path=>page.waitForFunction(path=>{const {nav}=tour.atlas;return nav.mode===tour.state.mode&&nav.points.length>0===path},path);
    await route(true);await hit('#hud [data-do=moto]');assert.equal((await get()).mode,'moto');await route(false);
    await hit('#nav [data-do=clear]');
    assert.deepEqual(await page.evaluate(()=>heard),['horn','horn']);
    // It never lands on a car. A car on the nearest lane sends it farther along.
    await key('1');
    const lane=await page.evaluate(()=>{const {x,z,yaw}=tour.state,a=yaw*Math.PI/180;
      tour.game.traffic.cars=[{x,z,dx:Math.sin(a),dz:-Math.cos(a),half:2.23,width:.954,speed:0}];return [x,z]});
    await key('7');s=await get();
    assert.equal(s.mode,'moto');assert.ok(Math.hypot(s.x-lane[0],s.z-lane[1])>3,'placed on a car');
    assert.ok(await onStreet(page));
    // Travel by map keeps riding. At Picnic Point it stays on foot and says why.
    const go=async name=>{
      await key('m');await page.locator('.atlas-entry',{hasText:name}).click();
      await page.getByRole('button',{name:'Travel here'}).click();
      await page.waitForFunction(()=>tour.view()==='game')
    };
    await go('Union South');s=await get();
    assert.equal(s.mode,'moto');await says(/^Motorcycle · West Johnson Street, \d+ m away$/);
    await go('Picnic Point');s=await get();
    assert.equal(s.mode,'walk');assert.equal(s.pressed,'walk');assert.equal(s.limit,null);
    await says(/^No clear street within 200 m for the motorcycle · You’re on foot$/);
    // A bicycle there keeps rolling.
    await key('2');await key('7');await says(/^No clear street within 200 m for the motorcycle$/);
    s=await get();assert.equal(s.mode,'bike');assert.equal(s.bell,'Ring bike bell');await key('1');
    // From a boat the visitor steps ashore. Where a street is near, 7 leads straight to the motorcycle.
    const ashore=()=>page.evaluate(()=>tour.game.world.collide(tour.state.x,tour.state.z,.2)===null);
    await key('5');assert.equal((await get()).mode,'sail');
    await key('7');s=await get();assert.equal(s.mode,'walk');await says(/You’re on foot$/);assert.ok(await ashore());
    await go('Red Gym');
    for(const boat of ['4','5']){await key(boat);await key('7');assert.equal((await get()).mode,'moto');assert.ok(await onStreet(page))}
    // B leaves the motorcycle out. It goes round the other five, from a boat to foot beside the shore.
    const round=[];
    for(let n=0;n<7;n++){
      await key('b');s=await get();round.push(s.mode);
      if(n===5){assert.ok(await ashore());assert.equal(await onStreet(page),false,'B left a boat for the street')}
    }
    assert.deepEqual(round,['walk','bike','recumbent','kayak','sail','walk','bike']);
    await key('7');assert.equal((await get()).mode,'moto');assert.ok(await onStreet(page));
    // The street is named first. A landmark that this discovers follows.
    await key('1');
    await page.evaluate(()=>{tour.state.visited.delete('redgym');tour.player.relocate({x:121.2,z:106.8,yaw:181,pitch:0})});
    await key('7');await page.waitForFunction(()=>tour.state.visited.has('redgym'));
    await says(/^Motorcycle · Langdon Street, \d+ m away$/);await says(/^Discovered · Red Gym$/);
    // Someone who gets off again has nothing left to read about riding, so nothing waits for it.
    await key('1');await key('7');await says(/^Motorcycle · Langdon Street/);await key('1');
    await page.evaluate(()=>tour.state.visited.delete('redgym'));
    await page.waitForFunction(()=>tour.state.visited.has('redgym'));assert.equal((await get()).text,'Discovered · Red Gym');
    // After a beer the game suggests a walk. It never keeps anyone from riding.
    await key('1');
    await page.evaluate(async()=>{
      const {PRODUCTS}=await import('/src/dining.js'),{counters,game}=tour,all=[...PRODUCTS];
      window.sip=type=>{
        const [key,{item}]=all.find(([,p])=>p.item.type===type),{servings}=counters;
        counters.adult=true;counters.bag.bag.set(key,1);
        game.snack={key,busy:false,hold:()=>true,taste:()=>true,clear(){},quiet(){}};
        Object.assign(servings,{key,item,finished:false,info:{action:'Drink',portions:6}})
      }
    });
    const types=await page.evaluate(async()=>{const {PRODUCTS}=await import('/src/dining.js');return [...new Set([...PRODUCTS.values()].map(p=>p.item.type))]});
    for(const type of types.filter(t=>t!=='beer'&&t!=='goods')){
      await page.evaluate(t=>sip(t),type);await key('Space');
      assert.equal(await page.evaluate(()=>tour.player.ride.beer),false,type)
    }
    await key('k');await key('7');assert.equal((await get()).mode,'moto');await key('1');
    await page.evaluate(()=>sip('beer'));await key('Space');await key('k');
    await key('7');await says(/^Motorcycle · /);await says(/^You’ve had a beer · Maybe walk this time\?$/);
    await page.keyboard.down('w');await page.waitForFunction(()=>tour.state.mode==='moto'&&tour.state.speed>5);await page.keyboard.up('w');
    await context.close()
  }
  // A saved visit on the motorcycle, on a phone, with the button and the stick.
  {
    const {page,context,get,start,hit,says}=await open('',{touch:true,saved:{mode:'moto',origin:'stadium',sound:false}});
    await start();
    await page.evaluate(()=>tour.state.visited.delete('stadium'));
    let s=await get();assert.equal(s.mode,'moto');await says(/^Motorcycle · North Breese Terrace, \d+ m away$/);
    await says(/^Stick up to ride · Further for 45 mph · Down to brake$/);await says(/^Discovered · Camp Randall Stadium$/);
    await hit('#hud [data-do=walk]');assert.equal((await get()).mode,'walk');
    await hit('#hud [data-do=moto]');s=await get();assert.equal(s.mode,'moto');assert.ok(await onStreet(page));
    const box=await page.locator('#stick').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    const session=await context.newCDPSession(page);
    const finger=(type,...p)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:p.map(([x,y])=>({x,y,id:1}))});
    await finger('touchStart',[x,y]);await finger('touchMove',[x,y-box.height*.3]);
    await page.waitForFunction(()=>tour.state.speed>9);
    s=await get();assert.ok(s.speed<11.4,'the stick rides at the limit');
    await finger('touchMove',[x,y+box.height*.3]);await page.waitForFunction(()=>!tour.state.speed);
    await finger('touchEnd');assert.ok(await onStreet(page));
    // Friends get a bicycle at the same place. An invitation still asks for the motorcycle.
    sent.length=0;
    const link=await page.evaluate(async()=>{
      const {friends,state}=tour,{inviteURL}=await import('/src/room-meet.js');
      friends.worldEndpoint='ws://campus.example/';friends.start();
      return inviteURL('ABCDEFGHJKLMNPQR',friends.read().state)
    });
    assert.equal(new URL(link).searchParams.get('mode'),'moto');
    let first;
    for(let n=0;n<200&&!(first=sent.find(m=>m.startsWith('[')));n++)await page.waitForTimeout(50);
    assert.ok(first,'friends hear nothing from a motorcycle');
    s=await get();
    const [,x1,z1,,,mode]=JSON.parse(first);
    assert.equal(mode,1);assert.deepEqual([x1,z1],[Math.round(s.x*100),Math.round(s.z*100)]);
    await page.evaluate(()=>tour.friends.room.leave());
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('mendota.v1')).mode),'moto');
    await context.close()
  }
  // Whoever launches the drone at once reads how to fly. How to ride comes the next time they get on.
  {
    const {page,context,start,says,key}=await open('?start=avenue&mode=moto');
    await start();await says(/^Motorcycle · University Avenue/);await key('u');await says(/to fly/);
    await page.evaluate(()=>{
      window.read=[];const t=document.querySelector('#toast');
      new MutationObserver(()=>read.push(t.textContent)).observe(t,{childList:true,characterData:true,subtree:true})
    });
    await page.waitForTimeout(3400);
    assert.deepEqual(await page.evaluate(()=>[tour.game.drone.flying,read.filter(t=>/to ride/.test(t))]),[true,[]]);
    await key('u');await key('u');await page.waitForFunction(()=>!tour.game.drone.flying&&tour.view()==='game');
    await key('1');await key('7');await says(/^W to ride at the limit/);await context.close()
  }
  // A saved visit from before the motorcycle, and a mode nobody knows.
  for(const [query,saved,want] of [['?start=terrace',{mode:'recumbent',sound:false},'recumbent'],['?start=terrace&mode=car',{mode:'hover'},'walk']]){
    const {context,get,start}=await open(query,{saved});
    await start();assert.equal((await get()).mode,want);await context.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
console.log('riding interface ok');
