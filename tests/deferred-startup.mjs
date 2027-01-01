// Regression tests for deferred visitor library & on-demand vehicle startup:
// - Company peer actor upgrades when light.visitors arrives (across LODs)
// - SailingCrew materializes skipper & vest once light.visitors arrives
// - NativeRays.upload succeeds cleanly with no kayak allocated yet
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {People} from '../src/people.js';
import {Company} from '../src/room-avatars.js';
import {SailingCrew} from '../src/sailing-crew.js';
import {NativeRays} from '../src/native-rays.js';
import {decodeVisitors} from '../src/visitor-library.js';

const raw=gunzipSync(readFileSync(new URL('../public/world/visitors.gz',import.meta.url)));
const visitors=decodeVisitors(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));

const scene=new T.Scene();
const light={
  solid:new T.ShaderMaterial(),
  u:{
    rayHeader:{value:new T.Vector4(1,2,3,4)},
    rayMoving:{value:new T.Vector2(5,6)},
  },
  sun:new T.Vector3(.61,.64,.48),
  visitors:null,
};
const world={floor:()=>0,walls:[],street:{near:()=>[]},collide:()=>false};
const game={scene,light,world,settings:{reduce:false},life:{people:new People(scene,world,light)}};

// 1. Company peer actor drawn before light.visitors exists -> upgrades across LODs.
{
  const company=new Company(game,1);
  const peer={id:'p1',name:'Peer',seat:2,character:'m06'};
  const s={mode:'walk',x:0,z:0,y:0,yaw:180,forward:0,side:0,interior:0,character:'m06'};
  company.begin();company.draw(peer,s,Infinity,1,.04,3,2);company.end();
  assert(!company.records.get('p1').actor.visitor,'should start on placeholder');

  light.visitors=visitors;
  for(const d of [3,36,2]){
    company.begin();company.draw(peer,s,Infinity,2,.04,d,2);company.end();
    const actor=company.records.get('p1').actor;
    assert.equal(actor.source?.id,'m06','peer should upgrade to m06 at d='+d);
    assert(actor.visitor,'peer should have Visitor rig at d='+d);
  }
  company.dispose();
}

// 2. SailingCrew created before visitors load -> materializes on ensure()/update() once loaded.
{
  light.visitors=null;
  const root=new T.Group();
  const crew=new SailingCrew(root,light,light.solid,'f09',false);
  assert(!crew.visitor,'should wait before visitors arrive');
  light.visitors=visitors;
  assert.equal(crew.ensure(),true,'SailingCrew.ensure() should build skipper once visitors arrive');
  assert(crew.visitor&&crew.mesh&&crew.vest,'skipper mesh & vest should be attached');
  crew.dispose();
}

// 3. NativeRays.upload with no kayak allocated yet initializes neutral boat direction (0, 1).
{
  let written=null;
  const nr=Object.create(NativeRays.prototype);
  nr.options=new Float32Array(28);
  nr.previous=new T.Matrix4();
  nr.age=1;
  nr.params={};
  nr.renderer={
    game:{kayak:undefined,light,q:1,software:false,compact:false},
    device:{queue:{writeBuffer:(_buf,_off,data)=>{written=new Float32Array(data)}}},
    optics:{photo:false,capturing:false},
  };
  const cam=new T.PerspectiveCamera();
  nr.upload(cam);
  assert(written,'writeBuffer should be called');
  assert.equal(written[6],0,'neutral boat direction X');
  assert.equal(written[7],1,'neutral boat direction Y');
}

console.log('deferred-startup ok');
