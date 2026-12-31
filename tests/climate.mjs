// Sun times, seasons, live weather and the scene they add up to. No browser.
import assert from 'node:assert/strict';
import test from 'node:test';
import {madisonDate,madisonParts,clockText,sunAt,sunTimes} from '../src/madison-time.js';
import {SEASONS,seasonOf,snowCover} from '../src/seasons.js';
import {LiveWeather,readReport,weatherOf} from '../src/live-weather.js';
import {BAKED_SUN,DEFAULT_CLIMATE,TIMES,WEATHERS,choice,conditions} from '../src/climate.js';
import {ClimateSession} from '../src/climate-session.js';
import {climateNote,climateOptions,climatePopover,clockLabel,sceneryLink} from '../src/climate-panel.js';

const MINUTE=6e4;
const usual={season:'fall',weather:'clear',time:'morning'},auto={season:'auto',weather:'auto',time:'auto'};
const reading=(current={})=>({current:{weather_code:0,cloud_cover:0,temperature_2m:28,snow_depth:0,visibility:9000,...current}});
const reply=json=>async()=>({ok:true,json:async()=>json});

test('the clock and sun follow Madison, not the visitor',()=>{
  assert.equal(clockText(new Date('2026-12-31T06:46:00Z')),'12:46 AM');
  assert.equal(clockText(new Date('2026-07-10T17:00:00Z')),'12:00 PM');
  // Published sunrise and sunset for Madison, to within a few minutes.
  for(const [month,day,rise,set] of [[12,31,7+29/60,16+32/60],[6,21,5+18/60,20+41/60]]){
    const {sunrise,noon,sunset}=sunTimes(2026,month,day);
    for(const [at,hour] of [[sunrise,rise],[sunset,set]])
      assert.ok(Math.abs(at-madisonDate(2026,month,day,hour))<4*MINUTE,clockText(at));
    assert.ok(Math.abs(sunAt(noon).azimuth-180)<2)
  }
  for(const [month,day] of [[3,8],[11,1]]){
    const {hour,minute}=madisonParts(madisonDate(2026,month,day,15.5));
    assert.deepEqual([hour,minute],[15,30],'A day when the clocks change')
  }
});

test('seasons change on campus dates and snow cover follows its depth',()=>{
  for(const [month,day,season] of [[1,1,'winter'],[4,19,'winter'],[4,20,'spring'],[6,1,'summer'],[9,19,'summer'],[9,20,'fall'],[11,15,'winter'],[12,31,'winter']])
    assert.equal(seasonOf(madisonDate(2026,month,day,12)),season);
  assert.equal(snowCover(0),0);
  assert.ok(snowCover(.02)<snowCover(.06)&&snowCover(1)===1)
});

test('weather reports are read, refreshed and allowed to fail',async()=>{
  for(const [code,cloud,weather] of [[0,5,'clear'],[2,70,'cloudy'],[3,100,'cloudy'],[45,90,'fog'],[61,100,'rain'],[73,100,'snow'],[86,100,'snow'],[95,100,'rain']])
    assert.equal(weatherOf({weather_code:code,cloud_cover:cloud}),weather);
  assert.throws(()=>readReport({current:{}}));
  let calls=0,url;
  const live=new LiveWeather(async(address,options)=>{calls++;url=new URL(address);assert.equal(options.credentials,'omit');return reply(reading())()});
  assert.equal(await live.refresh(0),true);
  assert.equal(await live.refresh(MINUTE),false);
  assert.equal(calls,1);
  assert.deepEqual([...url.searchParams.keys()].sort(),['current','latitude','longitude','temperature_unit','timezone']);
  live.fetcher=async()=>{throw Error('offline')};
  await live.refresh(20*MINUTE);
  assert.ok(live.failed&&live.report,'A recent report outlives one failed request');
  await live.refresh(200*MINUTE);
  assert.equal(live.report,null)
});

test('the usual fall scenes keep their baked sun and no weather',()=>{
  for(const time of ['morning','afternoon']){
    const scene=conditions({...usual,time});
    assert.deepEqual(scene.key,BAKED_SUN[time]);
    assert.equal(scene.afternoon,time==='afternoon');
    for(const key of ['cloud','night','snow','wet','fog','bare','green'])assert.equal(scene[key],0,key);
    assert.deepEqual([scene.power,scene.litter,scene.falling],[1,1,null])
  }
});

test('every combination gives a usable light',()=>{
  const now=madisonDate(2026,12,31,13);
  for(const season of ['auto',...Object.keys(SEASONS)])for(const weather of ['auto',...Object.keys(WEATHERS)])for(const time of ['auto',...Object.keys(TIMES)]){
    const name=[season,weather,time].join(' '),scene=conditions({season,weather,time},now);
    assert.ok(Math.abs(Math.hypot(...scene.key)-1)<1e-6,name);
    assert.ok(scene.key[1]>=.139,name+' would cast endless shadows');
    for(const key of ['power','cloud','night','snow','wet'])assert.ok(scene[key]>=0&&scene[key]<=1,name+' '+key);
    if(time==='night')assert.ok(scene.night===1&&scene.moonlit,name);
    if(time==='noon')assert.equal(scene.night,0,name)
  }
  const noon=season=>conditions({...usual,season,time:'noon'}).key[1];
  assert.ok(noon('summer')>noon('fall')&&noon('fall')>noon('winter'))
});

test('live scenes use the report and the date',()=>{
  const now=madisonDate(2026,12,31,13);
  const report=readReport(reading({weather_code:73,cloud_cover:100,snow_depth:.12}));
  const scene=conditions(auto,now,report);
  assert.deepEqual([scene.season,scene.weather,scene.falling,scene.snow],['winter','snow','snow',1]);
  assert.equal(conditions(auto,now,readReport(reading())).snow,0,'No snow on the ground today');
  assert.equal(conditions(auto,now,null).weather,'clear');
  assert.equal(conditions({...auto,weather:'rain'},now,report).falling,'rain','A fixed choice wins')
});

test('a session only asks for weather it needs and keeps the sun moving',async()=>{
  let changes=0,calls=0;
  const live=new LiveWeather(async()=>{calls++;return reply(reading({weather_code:45,cloud_cover:90}))()});
  const settings={...usual},session=new ClimateSession(settings,()=>changes++,live);
  session.read(new Date(0));
  await session.tick(10*MINUTE);
  assert.deepEqual([calls,changes],[0,0]);
  assert.equal(clockLabel(session),'Morning · Fall · Clear');
  settings.time='auto';
  await session.tick(10*MINUTE);
  assert.deepEqual([calls,changes],[0,1]);
  assert.equal(session.follows,false,'Default fall and clear do not request live weather');
  assert.match(clockLabel(session),/^\d{1,2}:\d\d [AP]M · Fall · Clear$/);
  settings.weather='auto';
  assert.match(clockLabel(session),/^\d{1,2}:\d\d [AP]M · Fall · Auto$/);
  await session.tick(20*MINUTE);
  assert.deepEqual([calls,changes],[1,2]);
  assert.equal(session.read(new Date(20*MINUTE)).weather,'fog');
  assert.match(clockLabel(session),/^\d{1,2}:\d\d [AP]M · Fall · fog, 28°F$/);
  assert.match(climateNote(session),/Open-Meteo/);
  settings.season='auto';
  assert.match(clockLabel(session,madisonDate(2026,12,31,15)),/^3:00 PM · Winter · fog, 28°F$/);
  settings.time='morning';
  await session.tick(25*MINUTE);
  assert.equal(changes,2,'A fixed time needs no new shadows')
});
test('the downloaded edition never asks for the weather',async()=>{
  const {location}=globalThis;
  globalThis.location={protocol:'file:'};
  try{
    const live=new LiveWeather(()=>assert.fail('A request left the page'));
    await live.refresh(0);
    assert.equal(live.failed,true)
  }finally{if(location)globalThis.location=location;else delete globalThis.location}
});

test('unknown choices fall back, defaults stay clean and controls keep auto first',()=>{
  assert.deepEqual(DEFAULT_CLIMATE,{season:'fall',weather:'clear',time:'auto'});
  assert.deepEqual([choice(TIMES,'noon','morning'),choice(TIMES,'auto','morning'),choice(TIMES,'toString','morning'),choice(TIMES,null,'morning')],['noon','auto','morning','morning']);
  assert.deepEqual(sceneryLink(DEFAULT_CLIMATE),{light:'auto'});
  assert.deepEqual(sceneryLink(auto),{light:'auto',season:'auto',weather:'auto'});
  assert.deepEqual(sceneryLink({season:'winter',weather:'snow',time:'night'}),{light:'night',season:'winter',weather:'snow'});
  assert.deepEqual(sceneryLink({season:'fall',weather:'rain',time:'sunset'}),{light:'sunset',weather:'rain'});
  const optionsHtml=climateOptions(DEFAULT_CLIMATE);
  for(const id of ['season','weather','sunlight'])
    assert.match(optionsHtml,new RegExp(`id="${id}"><option value="auto"`),id+' keeps Auto first');
  const popHtml=climatePopover(DEFAULT_CLIMATE);
  for(const [field,val] of [['time','auto'],['weather','clear'],['season','fall']])
    assert.match(popHtml,new RegExp(`data-climate-field="${field}" data-climate-value="${val}" aria-pressed="true"`))
});
