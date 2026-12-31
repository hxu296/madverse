// The same HUD and gesture dialog used in the game, without a GPU or a server.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const fixture=`
import '/src/style.css';
import '/src/hud.css';
import '/src/activities.css';
import '/src/panels.css';
import '/src/atlas.css';
import '/src/room-ui.css';
import '/src/drone.css';
import '/src/indoors.css';
import {decorate,showPage,$} from '/src/interface.js';
import {Gestures} from '/src/gestures.js';
decorate();
document.body.classList.add('playing','still');
$('#title').hidden=$('#tools [data-do=options]').hidden=true;
for(const el of document.querySelectorAll('#hud,#tools [data-do=chat],#tools [data-do=pause],#tools [data-do=friends]'))el.hidden=false;
$('#nav-info').textContent='Memorial Library · 330 m';
window.game={state:{mode:'walk'},player:{speed:0}};
window.sent=[];
window.room={status:'live',peers:new Map([[1,{}]]),gesture(){sent.push(g.dance?.kind||'-')},wave(){sent.push('wave')}};
const panel=$('#panel');
window.g=new Gestures({
  game,room,panel,toast(){},view:()=>panel.open?'popup':'game',dismiss:()=>panel.close(),
  popup(name){showPage(name,{});g.mount()}
});
g.button.onclick=()=>g.toggle();
`;
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-webgl','--disable-gpu']});
try{
  const page=await browser.newPage({hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.routeWebSocket(u=>u.protocol==='ws:',()=>{});
  await page.route(u=>u.pathname==='/src/main.js',r=>r.fulfill({body:fixture,contentType:'application/javascript'}));
  await page.goto(process.env.URL||'http://127.0.0.1:5174/');
  await page.waitForFunction(()=>window.g);
  await page.evaluate(()=>document.fonts.ready);
  const button=page.locator('#gesture-button');
  const choice=kind=>page.locator('[data-move='+kind+']');
  const sizes=[[320,480],[320,568],[375,667],[390,844],[430,932],[512,330],[568,320],[667,375],
    [844,390],[852,393],[900,412],[960,540],[744,574],[768,1024],[820,618],[966,660],[1024,768],[1280,720],[1440,900]];
  const conflicts=[];
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    const issues=await page.evaluate(()=>{
      const issues=[],nav=document.getElementById('nav');
      for(const route of [false,true]){
        nav.hidden=!route;
        for(const reply of [false,true]){
          if(reply)g.offer('step',4200);
          const r=g.button.getBoundingClientRect();
          if(!r.width){
            if(!route&&innerHeight>=450)issues.push('hidden');
          }else{
            if(r.width<44||r.height<44||r.right>innerWidth||r.top<0)issues.push('size');
            for(const el of document.querySelectorAll('#tools,#hud button,#nav,#compass,.location')){
              if(el===g.button)continue;
              const o=el.getBoundingClientRect();
              if(o.width&&r.right>o.left&&r.left<o.right&&r.top<o.bottom&&r.bottom>o.top)
                issues.push([el.id||el.dataset.do||el.className,route,reply]);
            }
          }
          const play=document.getElementById('games-button');
          const box=play.getBoundingClientRect();
          if(!route&&!reply&&innerHeight>=450&&!box.width)issues.push('games hidden');
          if(box.width){
            const at=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
            if(!play.contains(at)||box.width<44||box.height<44)issues.push('games blocked');
            for(const el of document.querySelectorAll('#tools,#hud button,#nav,#compass,.location')){
              if(el===play)continue;
              const o=el.getBoundingClientRect();
              if(o.width&&box.right>o.left&&box.left<o.right&&box.top<o.bottom&&box.bottom>o.top)
                issues.push(['games',el.id||el.dataset.do||el.className,route,reply])
            }
          }
          g.clearReply();
        }
      }
      nav.hidden=true;
      g.toggle();
      for(const el of document.querySelectorAll('[data-move]')){
        const r=el.getBoundingClientRect();
        if(r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight||r.height<44)issues.push(el.dataset.move);
      }
      document.getElementById('panel').close();
      return issues
    });
    if(issues.length)conflicts.push({width,height,issues})
  }
  assert.deepEqual(conflicts,[]);
  await button.tap();
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.move),'wave');
  assert.match(await page.locator('#gestures p').textContent(),/local preview/i);
  await choice('twist').tap();
  assert.equal(await page.evaluate(()=>g.pose.kind),'twist');
  await button.tap();
  assert.deepEqual(await page.evaluate(()=>sent),[]);
  await page.evaluate(()=>{room.activity=0;g.offer('wave',4800)});
  assert.equal(await button.innerText(),'Wave back');
  await button.tap();
  await page.evaluate(()=>{g.reset();g.offer('groove',4200)});
  assert.equal(await button.innerText(),'Join dance');
  await button.tap();
  await page.evaluate(()=>{game.player.speed=1;g.tick();g.tick()});
  assert.deepEqual(await page.evaluate(()=>sent),['wave','groove','-']);
  await page.evaluate(()=>{game.player.speed=0;game.snack={active:true};g.offer('twist',4200)});
  await button.tap();
  assert(await choice('twist').isDisabled());
  assert(await choice('wave').isEnabled());
  await page.evaluate(()=>{document.getElementById('panel').close();game.snack.active=false;
    g.friends.room=null;g.play('step');g.pose.started-=4900;g.tick()});
  assert.equal(await button.innerText(),'Gestures');
  assert.deepEqual(await page.evaluate(()=>sent),['wave','groove','-']);
  // A quiet space takes waves but no dances, and offers none to join.
  const quiet=await page.evaluate(()=>{
    const at=[],said=[];
    Object.assign(game.state,{x:3,z:4,foot:5});
    game.interior={quietAt:(...p)=>(at.push(p.join()),true)};
    g.friends.toast=text=>said.push(text);
    g.play('twist');g.offer('groove',4200);
    const danced=!!(g.pose||g.reply);
    delete g.wavedAt;g.play('wave');
    const waved=g.pose?.kind;
    g.stop();g.toggle();
    return {at:[...new Set(at)],said:said[0],danced,waved}
  });
  assert.deepEqual(quiet,{at:['3,4,5'],said:'Quiet space. Step out to dance.',danced:false,waved:'wave'});
  assert.match(await page.locator('#gestures p').textContent(),/^Quiet space/);
  for(const kind of ['step','twist','groove'])assert(await choice(kind).isDisabled());
  assert(await choice('wave').isEnabled());
  assert.deepEqual(errors,[]);
  console.log('Gesture controls, replies, offline, legacy and live rooms passed at',sizes.length,'sizes')
}finally{await browser.close()}
