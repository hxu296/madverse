// Bascom Hill Bucky Badger mascot: waypoints, ground clearance, state machine,
// proximity/gesture reactions, mesh/draw budget, and climate shader compliance.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {Campus, dist} from '../src/geo.js';
import {
  buildBuckyGeometry,
  buckyFragment,
  buckyVertex,
  buckyDepthVertex,
  buckyDepthFragment,
  BUCKY_JOINT_COUNT,
  JOINT_INDEX
} from '../src/bucky-model.js';
import {createPose, evaluatePose, applyRig} from '../src/bucky-pose.js';
import {
  BASCOM_HOME,
  BASCOM_WAYPOINTS,
  BUCKY_STATES,
  BUCKY_REACTIONS,
  BUCKY_SLEEP_RADIUS,
  BUCKY_NOTICE_RADIUS,
  BUCKY_INTERACT_RADIUS,
  BuckyBrain
} from '../src/bucky.js';

function loadCampus() {
  const pack = JSON.parse(gunzipSync(readFileSync(new URL('../public/world/campus.gz', import.meta.url))).toString());
  const raw = gunzipSync(readFileSync(new URL('../public/world/height.gz', import.meta.url)));
  const elev = new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
  return new Campus(pack, elev);
}

const world = loadCampus();

test('every Bascom Hill waypoint is clear of buildings, trees, and monuments with valid groundY', () => {
  assert.ok(BASCOM_WAYPOINTS.length >= 8, 'Need rich roaming waypoints on Bascom Hill');
  for (const wp of BASCOM_WAYPOINTS) {
    const y = world.floor(wp.x, wp.z);
    assert.ok(Number.isFinite(y) && y > 20 && y < 36, `${wp.id} floor y=${y} out of Bascom Hill range`);
    assert.equal(world.collide(wp.x, wp.z, 0.85), null, `${wp.id} collides with ${world.collide(wp.x, wp.z, 0.85)}`);
    assert.ok(dist(wp.x, wp.z, BASCOM_HOME.x, BASCOM_HOME.z) < 55, `${wp.id} outside Bascom Hill bounds`);
    // Verify smooth floor continuity around each waypoint
    for (const [dx, dz] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) {
      const ny = world.floor(wp.x + dx, wp.z + dz);
      assert.ok(Number.isFinite(ny) && Math.abs(ny - y) < 0.35, `${wp.id} discontinuous ground at (${dx},${dz})`);
    }
  }
  // Start waypoint is visible right up the lawn from the Bascom Hill arrival spot (-226, 198)
  const start = BASCOM_WAYPOINTS[0];
  const dFromSpawn = dist(start.x, start.z, -226, 198);
  assert.ok(dFromSpawn >= 6 && dFromSpawn <= 18, `Start waypoint distance from Bascom spawn: ${dFromSpawn}`);
});

test('Bucky geometry stays within triangle/draw budget and stands grounded at mascot height', () => {
  const geo = buildBuckyGeometry();
  const tris = geo.index.count / 3;
  assert.ok(tris > 2000 && tris < 12000, `Expected sculpted mesh between 2k and 12k tris, got ${tris}`);
  assert.ok(geo.attributes.joint, 'Missing joint attribute');
  assert.ok(geo.attributes.normal, 'Missing normal attribute');
  assert.ok(geo.attributes.tint, 'Missing tint attribute');
  assert.ok(geo.attributes.tile, 'Missing tile attribute');

  // Verify rest pose standing height (~1.9-2.0 m) and grounded sole (y = 0)
  const mats = Array.from({length: BUCKY_JOINT_COUNT}, () => new T.Matrix4());
  const pose = createPose();
  applyRig(pose, mats);
  const posAttr = geo.attributes.position;
  const jAttr = geo.attributes.joint;
  let minY = Infinity, maxY = -Infinity;
  const v = new T.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    const j = Math.round(jAttr.getX(i));
    assert.ok(j >= 0 && j < BUCKY_JOINT_COUNT, `Invalid joint index ${j}`);
    v.fromBufferAttribute(posAttr, i).applyMatrix4(mats[j]);
    assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z));
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
  }
  assert.ok(Math.abs(minY) < 0.015, `Sneaker soles should ground near y=0, got ${minY}`);
  assert.ok(maxY >= 1.85 && maxY <= 2.05, `Mascot standing height should be ~1.9-2.0 m, got ${maxY}`);
  geo.dispose();
});

test('Bucky shaders comply with climate lighting, shadows, and no snow buildup', () => {
  assert.match(buckyFragment, /exposedSurface\s*=\s*0\.0?;/, 'Bucky must disable snow/rain accumulation');
  assert.match(buckyFragment, /\bvisibility\s*\(/, 'Bucky must sample world shadows via visibility()');
  assert.match(buckyFragment, /\bdaylight\s*\(/, 'Bucky must use physicallyBased daylight() shading');
  assert.match(buckyFragment, /\bfogged\s*\(/, 'Bucky must apply fogged() for haze, dusk, and night lamps');
  assert.match(buckyFragment, /\bsdWisconsinW\s*\(/, 'Bucky sweater must include crisp Wisconsin W crest');
  assert.match(buckyVertex, /uniform mat4 pose\[16\]/, 'Vertex shader must skin all 16 joints');
  assert.match(buckyDepthVertex, /uniform mat4 pose\[16\]/, 'Shadow depth shader must skin all 16 joints');
  assert.match(buckyDepthFragment, /blockerDepth/, 'Shadow depth shader must write blocker depth');
});

test('every mascot pose produces finite rig matrices, grounded pushups, and touching-thumb Wisconsin W pose', () => {
  const mats = Array.from({length: BUCKY_JOINT_COUNT}, () => new T.Matrix4());
  const pose = createPose();
  const pt = (joint, x, y, z) => new T.Vector3(x, y, z).applyMatrix4(mats[JOINT_INDEX[joint]]);

  for (const state of BUCKY_STATES) {
    for (const phase of [0, 0.4, 1.2, 2.5, 4.2]) {
      evaluatePose(pose, state, phase, {duration: 6.4, variant: 1, lookYaw: 0.2, lookPitch: -0.1});
      applyRig(pose, mats);
      for (const m of mats) {
        for (const e of m.elements) assert.ok(Number.isFinite(e), `NaN/Inf matrix in ${state}@${phase}`);
      }
    }
  }

  // Wisconsin "W" hand pose: thumbs meet right near x=0 in front of chest, fingers fan wide upward-outward!
  evaluatePose(pose, 'wiscPose', 0.0, {});
  applyRig(pose, mats);
  const lThumb = pt('lPaw', 0.118, -0.082, 0.018);
  const rThumb = pt('rPaw', -0.118, -0.082, 0.018);
  const lFinger = pt('lPaw', 0, -0.19, 0.008);
  const rFinger = pt('rPaw', 0, -0.19, 0.008);
  assert.ok(lThumb.distanceTo(rThumb) < 0.08, `W-pose thumbs should nearly touch, dist=${lThumb.distanceTo(rThumb)}`);
  assert.ok(lThumb.z > 0.24 && rThumb.z > 0.24, 'W-pose paws must be clearly in front of chest');
  assert.ok(lFinger.x > lThumb.x + 0.08 && rFinger.x < rThumb.x - 0.08, 'W-pose fingers must fan outward from thumbs');
  assert.ok(pose.pawSpread >= 0.9, 'W-pose must fan fingers open');

  // Pushups: body aligns to ground, hands and toes rest near y=0 without sinking underground!
  evaluatePose(pose, 'pushups', 1.2, {duration: 6.4});
  applyRig(pose, mats);
  const palm = pt('lPaw', 0, -0.06, 0);
  const toe = pt('lFoot', 0, -0.10, 0.22);
  assert.ok(pose.groundAlign > 0.9, 'Push-ups must align to terrain slope');
  assert.ok(palm.y > -0.05 && palm.y < 0.22, `Push-up palm y=${palm.y} should be near ground`);
  assert.ok(toe.y > -0.05 && toe.y < 0.22, `Push-up toe y=${toe.y} should be near ground`);

  // Jump Around lifts cleanly off the ground at hop peak!
  evaluatePose(pose, 'jumpAround', 0.5 / 2.35, {});
  assert.ok(pose.rootPos[1] > 0.22, `Jump Around should hop visibly off ground, got ${pose.rootPos[1]}`);
});

test('autonomous state machine roams Bascom Hill safely and visits varied antics', () => {
  const brain = new BuckyBrain(world, 2026);
  const seenStates = new Set([brain.state]);
  const startX = brain.x, startZ = brain.z;
  let maxMove = 0;

  // Simulate 160 seconds of autonomous Bascom Hill life
  for (let i = 0; i < 1600; i++) {
    brain.update(0.1, null);
    seenStates.add(brain.state);
    assert.ok(Number.isFinite(brain.x) && Number.isFinite(brain.y) && Number.isFinite(brain.z));
    assert.ok(dist(brain.x, brain.z, BASCOM_HOME.x, BASCOM_HOME.z) < 60, 'Bucky wandered off Bascom Hill');
    assert.equal(world.collide(brain.x, brain.z, 0.45), null, `Bucky collided at (${brain.x}, ${brain.z})`);
    maxMove = Math.max(maxMove, dist(brain.x, brain.z, startX, startZ));
  }

  assert.ok(maxMove > 10, `Bucky should roam across Bascom Hill, max displacement=${maxMove}`);
  for (const expected of ['strut', 'wiscPose', 'pushups', 'jumpAround', 'flex', 'silly']) {
    assert.ok(seenStates.has(expected), `Autonomous loop should visit state "${expected}", saw ${[...seenStates]}`);
  }
});

test('proximity greeting, direct interactions, gesture mirroring, and ineligibility guards work cleanly', () => {
  const brain = new BuckyBrain(world, 42);

  // Far away: no notice, no interact, no speech
  brain.update(0.1, {x: 40, z: 30, y: 2, eligible: true});
  assert.equal(brain.noticed, false);
  assert.equal(brain.nearInteract, false);
  assert.equal(brain.speech, '');

  // Approach within notice radius (< 9 m): Bucky notices, greets, and speaks!
  brain.update(0.1, {x: brain.x + 6.5, z: brain.z, y: brain.y + 1.6, eligible: true});
  assert.equal(brain.noticed, true);
  assert.equal(brain.nearInteract, false);
  assert.equal(brain.state, 'greet');
  assert.ok(brain.speech.length > 0, 'Bucky should greet with a speech quip');

  // Step within interact radius (< 4.5 m): nearInteract becomes true
  const closePlayer = {x: brain.x + 2.8, z: brain.z, y: brain.y + 1.6, eligible: true};
  brain.update(0.1, closePlayer);
  assert.equal(brain.nearInteract, true);

  // Trigger all 5 cycling interactive reactions (including Wisconsin W pose!)
  const triggered = [];
  for (let i = 0; i < BUCKY_REACTIONS.length; i++) {
    const res = brain.interact(closePlayer);
    triggered.push(res.state);
    assert.equal(brain.state, res.state);
    assert.equal(brain.speech, res.quip);
  }
  assert.deepEqual(triggered, ['wiscPose', 'highFive', 'pushups', 'jumpAround', 'flex']);

  // Player wave nearby triggers friendly mirror reaction
  brain.update(0.1, {...closePlayer, gesture: {kind: 'wave', started: 1000}});
  assert.ok(brain.state === 'wiscPose' || brain.state === 'greet');
  assert.ok(brain.speech.length > 0);

  // Player dance nearby triggers Jump Around celebration!
  brain.update(0.1, {...closePlayer, gesture: {kind: 'groove', started: 2000}});
  assert.equal(brain.state, 'jumpAround');
  assert.match(brain.speech, /Jump Around/i);

  // Ineligible (indoors / photo / drone / minigame): clears notice, interact, and speech immediately
  brain.update(0.1, {...closePlayer, eligible: false});
  assert.equal(brain.noticed, false);
  assert.equal(brain.nearInteract, false);
  assert.equal(brain.speech, '');
  assert.ok(BUCKY_SLEEP_RADIUS >= 150 && BUCKY_NOTICE_RADIUS === 9 && BUCKY_INTERACT_RADIUS === 4.5);
});
