// node tests/venue-gear.mjs
// Gym equipment: solids hold what is drawn, people fit their machines, and
// gym clothes reach both renderers.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {GEAR,drawGear,gearMovers,gearPlaces,gearSolids} from '../src/venue-gear.js';
import {VenueBuilder} from '../src/venue-build.js';
import {VenuePlan} from '../src/venue-plan.js';
import {ACTS,FIT,glide} from '../src/venue-motion.js';
import {VenuePeople,onPlan} from '../src/venue-people.js';
import {writeVisitor} from '../src/native-visitors.js';
import {decodeVisitors} from '../src/visitor-library.js';
import {People} from '../src/people.js';
import {position,parts} from './visitor-skin.mjs';

const plan={name:'Gear',origin:{x:0,z:0},angle:0,floor:0,levels:[{y:0,h:5},{y:5,h:5}],spawn:{u:0,v:0,yaw:0},exits:[],floors:[]};
const RAD=Math.PI/180,draw=rows=>{const b=new VenueBuilder(plan,new VenuePlan(plan));drawGear(b,rows);return b.end()};
// Meters that a point lies outside of a solid.
const outside=(s,x,y,z)=>{
  const c=Math.cos(s.turn*RAD),q=Math.sin(s.turn*RAD),a=x-s.u,b=z-s.v,low=5*s.level+s.y;
  return Math.max(Math.abs(a*c+b*q)-s.w/2,Math.abs(b*c-a*q)-s.d/2,y-low-s.h,low-y)
};
const big={bleacher:1400,tower:2600,curtain:700};

test('every type has solids around it, closed faces and few triangles',()=>{
  for(const type of GEAR){
    const row={type,u:3,v:-2,yaw:30,level:1,zone:'a',n:2,pitch:3,act:{fraction:.5,seed:2}},solids=gearSolids([row]),model=draw([row]);
    assert.ok(model.triangles/2<=(big[type]||670),type+' '+model.triangles/2);
    for(const {xyz,norm,idx,count} of model.parts){
      for(let i=0;i<idx.length;i+=3){
        const [a,e,f]=[0,1,2].map(k=>new T.Vector3().fromArray(xyz,3*idx[i+k])),n=e.sub(a).cross(f.sub(a));
        assert.ok(n.dot(new T.Vector3().fromArray(norm,3*idx[i]))>=-1e-7,type+' is inside out')
      }
      for(let i=0;i<count;i++){
        const [x,y,z]=xyz.subarray(3*i,3*i+3);
        if(y>5.005&&y<6.8)assert.ok(Math.min(...solids.map(s=>outside(s,x,y,z)))<.03,`${type} sticks out at ${y-5}`)
      }
    }
  }
  assert.ok(draw([{type:'treadmill',n:20}]).triangles<9000);
  assert.throws(()=>draw([{type:'sundial'}]),/sundial/)
});

test('rows and people follow the same plain numbers',()=>{
  const line=o=>gearPlaces({u:1,v:2,n:3,pitch:2,...o}).map(p=>[p.u,p.v].map(x=>Math.round(x*10)/10+0));
  assert.deepEqual(line({yaw:0}),[[-1,2],[1,2],[3,2]]);
  assert.deepEqual(line({yaw:90}),[[1,0],[1,2],[1,4]]);
  assert.deepEqual(line({yaw:90,along:true}),[[-1,2],[1,2],[3,2]]);
  assert.deepEqual(line({items:[[5,6,90],[7,8]]}),[[5,6],[7,8]]);
  // Nobody lifts a long bar beside another long bar.
  const racks=gearMovers([{type:'rack',n:12,pitch:2.05,act:{fraction:1,seed:4}}]);
  assert.ok(racks.length>3);
  for(const a of racks)for(const b of racks)assert.ok(a===b||Math.hypot(a.at[0]-b.at[0],a.at[1]-b.at[1])>2.2);
  const rows=['treadmill','elliptical','bike','rower','stepper','rack','bench','dumbbells','kettlebells','cable','mat','hoop','desk'].map((type,i)=>({type,u:i*6,v:3,yaw:i*50,n:2,pitch:3,level:1,act:{fraction:1,seed:i}}));
  const all=gearMovers(rows),solids=gearSolids(rows);
  assert.equal(all.length,26);assert.deepEqual(all,gearMovers(rows));
  for(const m of all){
    assert.ok(ACTS.includes(m.act));
    assert.ok(solids.some(s=>outside(s,m.at[0],5.3,m.at[1])<0),m.act+' can be walked through')
  }
  // A used machine leaves its moving parts to the person.
  for(const type of ['rack','bench','elliptical','bike','rower','stepper'])assert.ok(draw([{type}]).triangles>draw([{type,act:{fraction:1}}]).triangles,type)
});

const raw=gunzipSync(readFileSync(new URL('../public/world/visitors.gz',import.meta.url)));
const visitors=decodeVisitors(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
const people=new People(new T.Scene(),{walls:[],street:{near:()=>[]},collide:()=>false,floor:()=>0},{solid:new T.ShaderMaterial(),u:{},sun:new T.Vector3(.6,.6,.5),visitors});
const camera=new T.PerspectiveCamera(120,1.8,.05,300),away=new T.Vector3(300,1.6,300);
camera.position.set(0,2.5,5);camera.lookAt(0,.8,-3);camera.updateMatrixWorld();camera.updateProjectionMatrix();
const crowd=movers=>new VenuePeople({floor:0,scene:new T.Scene(),movers,blocked:()=>false},people,{});
const walk=new VenuePlan(plan);

test('hands and feet stay on the moving machines',()=>{
  for(const type of ['elliptical','rower','stepper']){
    const v=crowd(onPlan(walk,gearMovers([{type,u:0,v:-2,yaw:180,act:{fraction:1,seed:3}}]))),e=v.movers[0];
    let last;
    for(let f=0;f<240;f++){
      v.tick(20+f/60,1/60,camera,2,away);
      const a=e.actor,low=[5,10].map(j=>parts(a,j).map(i=>position(a,i).clone()).reduce((p,q)=>q.y<p.y?q:p));
      const near=at=>[13,14].map((j,i)=>Math.min(...parts(a,j).map(k=>position(a,k).distanceTo(at(i?1:-1,i)))));
      const shin=new T.Vector3().setFromMatrixPosition(a.matrices.lshin);
      assert.ok(!last||shin.distanceTo(last)*60<7,type+' jumps');last=shin;
      for(const j of ['lthigh','lshin','lfore','rfore']){const q=a.matrices[j].elements;assert.ok(Math.abs(Math.hypot(q[4],q[5],q[6])-1)<.012,type+' stretches '+j)}
      if(f%6)continue;
      if(type==='elliptical'){
        e.links.forEach((l,i)=>{
          const gap=Math.min(...parts(a,i?10:5).map(k=>position(a,k).clone()).map(p=>p.y-l.pedal[0]-(p.z-l.pedal[1])*Math.tan(l.slope)));
          assert.ok(Math.abs(gap)<.035,'a foot leaves its pedal '+gap)
        });
        const P=FIT.elliptical.pole;
        assert.ok(Math.max(...near((s,i)=>new T.Vector3(s*P.x,P.y+.82*Math.cos(e.links[i].pole),P.z+.82*Math.sin(e.links[i].pole))))<.06)
      }else if(type==='rower')assert.ok(Math.max(...near(s=>e.grip.clone().add(new T.Vector3(s*.17,0,0))))<.05);
      else{
        const {x,y,z}=FIT.stepper.rail;
        assert.ok(Math.max(...near(s=>new T.Vector3(s*x,y,z)))<.06);
        for(const p of low)assert.ok(p.y>FIT.stepper.y-2*FIT.stepper.rise&&p.y<FIT.stepper.y+.2,'a foot misses the stair '+p.y)
      }
    }
  }
  assert.ok(glide(1).y!==glide(2).y)
});

test('gym clothes reach WebGL and WebGPU',()=>{
  const v=crowd([{act:'talk',at:[0,-2],wear:['m16',undefined,{pants:[.1,.2,.3],hem:.56,calf:[.6,.5,.4]}]},{act:'talk',at:[1,-2],wear:'m16'}]);
  v.tick(1,1/60,camera,2,away);
  const [a,b]=v.movers.map(e=>e.actor.visitor.shader),pack=m=>{const r={bones:0,skin:new Float32Array(160)};writeVisitor(r,new Float32Array(64),0,m);return [...r.skin].map(x=>Math.round(x*1000)/1000)};
  assert.equal(a.defines.SPORT,1);assert.equal(b.defines.SPORT,undefined);
  assert.deepEqual(pack(a).slice(12,16),[.1,.2,.3,.56]);assert.deepEqual([3,7,11].map(i=>pack(a)[i]),[.6,.5,.4]);
  // Nobody else changes.
  assert.ok(pack(b).slice(12,28).every(x=>x===0));assert.deepEqual([3,7,11].map(i=>pack(b)[i]),[0,0,0])
});
