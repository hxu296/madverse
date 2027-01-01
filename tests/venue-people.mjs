// node tests/venue-people.mjs
// Gym visitors against the same skinned figures the renderers draw: soles on
// the floor, hands on the bar, nobody walks through anybody, time decides all.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {decodeVisitors} from '../src/visitor-library.js';
import {People} from '../src/people.js';
import {CROWD,VenuePeople,standing,track} from '../src/venue-people.js';
import {FIT} from '../src/venue-motion.js';
import {position,parts} from './visitor-skin.mjs';

const raw=gunzipSync(readFileSync(new URL('../public/world/visitors.gz',import.meta.url)));
const visitors=decodeVisitors(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
const light={solid:new T.ShaderMaterial(),u:{},sun:new T.Vector3(.6,.6,.5),visitors};
const people=new People(new T.Scene(),{walls:[],street:{near:()=>[]},collide:()=>false,floor:()=>0},light);
const away=new T.Vector3(300,1.6,300),still={blocked:()=>false};
const camera=new T.PerspectiveCamera(120,1.8,.05,300);
function look(x,y,z,a,b,c){
  camera.position.set(x,y,z);camera.lookAt(a,b,c);camera.updateMatrixWorld();camera.updateProjectionMatrix()
}
const gym=(movers,settings={},more={})=>new VenuePeople({floor:0,scene:new T.Scene(),movers,...still,...more},people,settings);
const limbs=['lthigh','lshin','larm','lfore','rthigh','rshin','rarm','rfore'];
const oval=[[-12,-4],[-10,-8],[10,-8],[12,-4],[10,0],[-10,0]];
// Distance from the nearest skin of each hand to what it holds.
const reach=(a,to)=>[13,14].map(j=>Math.min(...parts(a,j).map(i=>to(position(a,i),j-13))));

test('feet and hands stay where they belong in every act',()=>{
  look(0,2.5,5,0,.8,-3);
  const at=[0,-2],cases=[
    ...['squat','press','curl'].map(move=>({act:'lift',move,at})),
    ...['treadmill','bike','bench','stretch','shoot'].map(act=>({act,at})),{act:'talk',at,count:2},
    {act:'walk',path:[[-5,-2],[5,-2]]},{act:'jog',path:oval,loop:true},
    {act:'skate',path:oval,loop:true},{act:'swim',path:[[-6,-2],[6,-2]],y:0},{act:'climb',at,high:2}];
  for(const o of cases){
    const v=gym([{...o,yaw:180,seed:5}]),name=o.act+(o.move||''),last=[];
    for(let f=0;f<560;f++){
      v.tick(20+f/60,1/60,camera,2,away);
      const e=v.movers[0],a=e.actor,m=a.matrices;
      assert(a.mesh.visible,name);
      for(const j of limbs){
        const q=m[j].elements;
        assert(Math.abs(Math.hypot(q[4],q[5],q[6])-1)<.012,name+' stretches '+j);
        assert(q.every(Number.isFinite),name);
        // No joint moves faster than a hand can during a jump shot.
        const p=new T.Vector3().setFromMatrixPosition(m[j]),speed=last[j]?.distanceTo(p)*60||0;
        assert(speed<(o.act==='shoot'?11:10),name+' jumps at '+j+' '+speed);
        last[j]=p
      }
      if(f%5)continue;
      const low=[5,10].map(j=>Math.min(...parts(a,j).map(i=>position(a,i).y)));
      if(o.act==='swim'){assert(Math.max(...low)<.05,'feet stay in the water');continue}
      if(o.act==='climb'){
        // The wall is .55 m ahead. Nobody reaches through it or the floor.
        assert(Math.min(...low)>-.007,'a climber below the mat '+low);
        for(const j of [5,10,13,14])for(const i of parts(a,j))assert(position(a,i).z<.62,'a climber in the wall '+position(a,i).z);
        continue
      }
      if(o.act==='bike'){
        for(const [i,y] of low.entries()){
          const C=FIT.bike.crank,pedal=C.y+C.r*Math.sin(e.turn+i*Math.PI);
          assert(Math.abs(y-pedal)<.05,'a foot leaves the pedal '+(y-pedal))
        }
      }else if(!e.air){
        const floor=o.act==='skate'?.072:o.act==='stretch'?FIT.mat.top:0,flight=o.act==='jog'||o.act==='treadmill'?.05:.006;
        assert(Math.min(...low)>floor-.007&&Math.min(...low)<floor+flight,name+' sole '+low)
      }
      const gap=e.bar?reach(a,p=>Math.hypot(p.y-e.bar.y,p.z-e.bar.z)):e.bells?reach(a,(p,i)=>p.distanceTo(e.bells[i])):
        e.held?reach(a,p=>p.distanceTo(e.ball)-.12):o.act==='bike'?reach(a,p=>Math.hypot(p.y-FIT.bike.bar.y,p.z-FIT.bike.bar.z)):null;
      if(gap)assert(Math.max(...gap)<.032&&Math.min(...gap)>-.045,name+' loses its grip '+gap)
    }
    v.dispose()
  }
});

test('a planted foot does not slide on the floor or the belt',()=>{
  look(0,2.5,5,0,.8,-3);
  for(const o of [{act:'walk',path:[[-9,-3],[9,-3]]},{act:'jog',path:oval,loop:true},{act:'treadmill',at:[0,-2],speed:2.8}]){
    const v=gym([{...o,seed:2}]),e=v.movers[0],was=[];
    let held=0,worst=0;
    for(let f=0;f<400;f++){
      const t=3+f/120;v.tick(t,1/120,camera,2,away);
      const a=e.actor;
      for(const [i,key] of ['lshoe','rshoe'].entries()){
        const q=a.matrices[key].elements,flat=Math.abs(q[9])<.02&&q[13]<.0835;
        const p=new T.Vector3().setFromMatrixPosition(a.matrices[key]).applyMatrix4(a.mesh.matrix);
        if(!e.track)p.z-=2.8*t;
        if(flat&&was[i]){held++;worst=Math.max(worst,Math.hypot(p.x-was[i].x,p.z-was[i].z)*120)}
        was[i]=flat?p:null
      }
    }
    assert(held>40,o.act);assert(worst<(o.act==='jog'?.3:.12),o.act+' slides '+worst+' m/s');
    v.dispose()
  }
});

test('people on a path keep apart and let the visitor be',()=>{
  look(0,9,9,0,0,-4);
  const list=[{act:'jog',path:oval,loop:true,count:8,lanes:2,width:1,seed:3},{act:'walk',path:[[-9,-12],[9,-12]],count:6,seed:8},
    {act:'walk',path:[[0,-15],[0,-9.5]],count:1,seed:4}];
  const wall=(x,z)=>z<-13.2||z>.9&&z<2;
  const v=gym(list,{},{blocked:wall});
  assert.equal(v.movers.length,15);
  const visitor=new T.Vector3(0,1.6,0);let least=9,nearest=9;
  for(let f=0;f<60*90;f++){
    // Stand on the track, then in the walkway, then leave.
    visitor.set(...f<2400?[0,1.6,-.1]:f<4200?[3,1.6,-12.4]:[80,1.6,80]);
    v.tick(f/60,1/60,camera,2,visitor);
    if(f<120)continue;
    for(const [i,a] of v.movers.entries()){
      nearest=Math.min(nearest,Math.hypot(a.x-visitor.x,a.z-visitor.z));
      for(const b of v.movers.slice(i+1))least=Math.min(least,Math.hypot(a.x-b.x,a.z-b.z))
    }
  }
  assert(least>.45,'two people meet '+least);assert(nearest>.5,'someone walks through the visitor '+nearest);
  // Once alone they return to the place the clock gives them. The last one
  // crosses the walkers' way, so those may still wait now and then.
  const late=()=>v.movers.slice(8,14).reduce((n,e)=>n+e.lag,0),before=late();
  for(let f=0;f<20*240;f++)v.tick(90+f/20,1/20,camera,2,away);
  for(const e of v.movers.slice(0,8))assert(e.lag<.01&&Math.abs(e.slide)<.02,'someone stays behind '+e.lag);
  assert(before>10&&late()<before/2,'the walkers catch up '+late());
  v.dispose()
});

test('time and seed decide where everyone is, and a pause holds them',()=>{
  look(0,4,7,0,0,-4);
  const list=[{act:'jog',path:oval,loop:true,count:5,seed:3},{act:'shoot',at:[0,-4],seed:1},{act:'lift',at:[3,-3],seed:2}];
  const a=gym(list),b=gym(list);
  for(let t=10;t<14;t+=1/60)a.tick(t,1/60,camera,2,away);
  for(let t=12.5;t<14;t+=1/30)b.tick(t,1/30,camera,2,away);
  a.tick(14,0,camera,2,away);b.tick(14,0,camera,2,away);
  const shape=v=>v.movers.flatMap(e=>[e.x,e.z,...limbs.flatMap(j=>[...e.actor.matrices[j].elements])]);
  const p=shape(a),q=shape(b);
  p.forEach((x,i)=>assert(Math.abs(x-q[i])<1e-6));
  // Paused or in photo mode nobody reacts, not even to someone beside them.
  const near=new T.Vector3(a.movers[0].x+.9,1.6,a.movers[0].z);
  for(let i=0;i<30;i++)a.tick(14,0,camera,2,near);
  assert.deepEqual(shape(a),p);
  a.dispose();b.dispose()
});

test('the crowd has a limit, a level and a calm version',()=>{
  look(0,1.6,8,0,1,-4);
  const many=[{act:'talk',at:[0,0],count:3},...Array.from({length:30},(_,i)=>({act:'treadmill',at:[i%10*1.2-6,-2-Math.floor(i/10)*2],seed:i}))];
  const levels=[{y:0},{y:5}],v=gym([...many,{act:'bike',at:[0,2],level:1}],{},{levels});
  const shown=v=>v.movers.filter(e=>e.actor?.mesh.visible);
  v.tick(1,1/60,camera,2,away);
  assert.equal(v.movers.at(-1).y,5);
  assert(!shown(v).includes(v.movers.at(-1)),'another floor stays hidden');
  assert(shown(v).length<=CROWD&&shown(v).length>CROWD-5,shown(v).length);
  const far=Math.max(...shown(v).map(e=>e.d));
  assert(v.movers.slice(0,3).every(e=>shown(v).includes(e)&&e.d<far));
  // Neighbors wear different clothes.
  for(let i=1;i<9;i++)assert.notEqual(v.movers[i].agent.character+v.movers[i].agent.dye,v.movers[i-1].agent.character+v.movers[i-1].agent.dye);
  assert.equal(standing({floor:0},many).length,33);
  v.dispose();

  const settings={reduce:true},calm=gym([{act:'jog',path:oval,loop:true,count:6}],settings);
  let fast=0;
  for(let f=0;f<120;f++){
    const was=calm.movers.map(e=>[e.x,e.z]);calm.tick(f/60,1/60,camera,2,away);
    if(f>1)calm.movers.forEach((e,i)=>fast=Math.max(fast,Math.hypot(e.x-was[i][0],e.z-was[i][1])*60))
  }
  assert.equal(calm.movers.filter(e=>!e.hidden).length,3);assert(fast<1.5,'nobody runs '+fast);
  calm.dispose()
});

test('paths close on themselves without a jump',()=>{
  for(const [line,loop] of [[oval,true],[[[0,0],[8,0],[8,6]],false]]){
    const t=track(line,loop,{offset:loop?.5:.45,smooth:.4});
    for(let s=0;s<t.length+1;s+=.05){
      const a=t.at(s),b=t.at(s+.05),step=Math.hypot(a.x-b.x,a.z-b.z);
      assert(step<.0505&&step>.02,'step '+step);assert(a.dx*b.dx+a.dz*b.dz>.88,'turn at '+s)
    }
  }
});

test('a path with heights leads up a stair, and a climber comes down again',()=>{
  look(0,4,9,0,2,-4);
  const v=gym([{act:'walk',path:[[-6,-3,0],[-3,-3,0],[3,-3,3.4],[6,-3,3.4]],count:1,seed:1},{act:'climb',at:[-5,-6],high:3,seed:2}],{},{floorAt:x=>3.4*Math.min(1,Math.max(0,(x+3)/6))}),[walker,climber]=v.movers,heights=[],tops=[];
  for(let t=0;t<40;t+=1/30){
    v.tick(t,1/30,camera,2,away);
    const want=3.4*Math.min(1,Math.max(0,(walker.x+3)/6));
    assert(Math.abs(walker.y-want)<.13,'off the stair at '+walker.x+': '+(walker.y-want));
    heights.push(walker.y);tops.push(climber.actor.matrices.body.elements[13])
  }
  assert(Math.min(...heights)<.1&&Math.max(...heights)>3.3);
  assert(Math.max(...tops)>3.5&&Math.min(...tops)<1.05,'climbs from '+Math.min(...tops)+' to '+Math.max(...tops));
  v.dispose()
});
