// Cars and buses stay out of shared sessions. Two real player sessions on the
// room-enabled dev server: npm run dev:rooms, then URL=http://127.0.0.1:<port>/
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.URL||'http://127.0.0.1:5227/';
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding']});
const errors=[];
async function enter(){
  const context=await browser.newContext({viewport:{width:900,height:560}}),page=await context.newPage();
  page.setDefaultTimeout(60000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('?start=avenue&mode=walk&quality=performance&rt=off',base).href);
  await page.click('#play');
  await page.waitForFunction(()=>window.tour?.view()==='game'&&tour.game.life?.traffic.flow&&tour.game.bus.buses.length);
  return page
}
const join=(page,code)=>page.evaluate(code=>tour.friends.start(code),code);
const live=(page,n)=>page.waitForFunction(n=>tour.friends.room?.status==='live'&&tour.friends.room.peers.size===n,n);
const mode=page=>page.evaluate(()=>tour.state.mode);
const hidden=(page,sel)=>page.locator(sel).isHidden();
// Puts a bus at its first stop and the player at its door.
const meetBus=page=>page.evaluate(()=>{
  const {bus,player}=tour.game,v=bus.buses[0],stop=v.lane.berths[0],p=v.lane.at(stop.s);
  Object.assign(v,{s:stop.s-.5,berth:0,speed:0,dwell:0,...v.lane.at(stop.s-.5)});
  player.relocate({x:p.x-p.dz*2.9+p.dx*4.76,z:p.z+p.dx*2.9+p.dz*4.76,yaw:-90,pitch:0})
});
const meetCar=page=>page.evaluate(()=>{
  const {life:{street},player,world,cars}=tour.game;
  for(const o of street.parkedCars(tour.state.x,tour.state.z,500))for(const side of [1.6,-1.6]){
    const x=o.x+Math.cos(o.a)*side,z=o.z+Math.sin(o.a)*side;
    if(world.collide(x,z,.4))continue;
    player.relocate({x,z,yaw:0,pitch:0});
    if(cars.find()?.kind==='parked')return true
  }
  return false
});
try{
  const [host,guest]=await Promise.all([enter(),enter()]);
  const code='ABCD2345EFGH6789',seen=()=>guest.evaluate(()=>{
    const [p]=tour.friends.room.peers.values(),s=p?.motion.samples.at(-1);return s&&{mode:s.mode,x:s.x,z:s.z}
  });
  // Joining from a seat on the bus: out at an official stop, then online.
  await meetBus(host);await host.waitForSelector('#bus-near:visible');
  await host.keyboard.press('Enter');
  await host.waitForFunction(()=>tour.game.bus.seated&&tour.game.bus.bus.speed>2);
  await join(host,code);
  const off=await host.evaluate(()=>{
    const {bus,world}=tour.game,{x,z}=tour.state,{lane}=bus.buses[0];
    return {riding:bus.riding,road:!!world.roadway(x,z),stop:Math.min(...lane.berths.map(b=>Math.hypot(b.x-x,b.z-z)))}
  });
  assert(!off.riding&&!off.road&&off.stop<18,JSON.stringify(off));
  await join(guest,code);await Promise.all([live(host,1),live(guest,1)]);
  await guest.waitForFunction(()=>[...tour.friends.room.peers.values()][0].motion.samples.length);
  assert.equal((await seen()).mode,'walk','others see a walker');
  // Neither is offered in the room, by button or by key.
  await meetBus(host);await host.waitForFunction(()=>tour.game.bus.find());
  await host.keyboard.press('Enter');
  assert(await host.evaluate(()=>!tour.game.bus.riding)&&await hidden(host,'#bus-near'));
  assert(await meetCar(host),'a parked car nearby');
  await host.waitForTimeout(400);await host.keyboard.press('Enter');
  assert.equal(await mode(host),'walk');assert(await hidden(host,'#car-near'));
  // Back on their own, they can drive. Joining again parks the car first.
  await host.evaluate(()=>tour.friends.leave());
  assert(await meetCar(host));await host.waitForSelector('#car-near:visible');
  await host.keyboard.press('Enter');
  await host.waitForFunction(()=>tour.state.mode==='car');
  await join(host,code);assert.equal(await mode(host),'walk');
  await live(host,1);await live(guest,1);
  await guest.waitForFunction(()=>[...tour.friends.room.peers.values()][0]?.motion.samples.length);
  assert.equal((await seen()).mode,'walk');
  assert.deepEqual(errors,[]);
  console.log('Two sessions: cars and buses are left before joining and not offered online')
}finally{await browser.close()}
