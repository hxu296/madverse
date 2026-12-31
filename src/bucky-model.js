import * as T from 'three';
import {Batch, rgb, unit, cross, vec} from './mesh.js';
import {PI, TAU, clamp, mix} from './geo.js';
import {common, relief, material} from './light.js';
import {physicallyBased} from './surface.js';
import {writeBlocker} from './penumbra.js';

export const BUCKY_JOINTS = [
  'root', 'torso', 'head', 'tail',
  'lUpperArm', 'lForearm', 'lPaw',
  'rUpperArm', 'rForearm', 'rPaw',
  'lThigh', 'lShin', 'lFoot',
  'rThigh', 'rShin', 'rFoot'
];

export const JOINT_INDEX = Object.fromEntries(BUCKY_JOINTS.map((name, i) => [name, i]));
export const BUCKY_JOINT_COUNT = BUCKY_JOINTS.length;

// Rest offsets of each bone relative to its parent (in meters).
// +Z is forward, +Y is up, +X is Bucky's left, -X is Bucky's right.
export const BUCKY_RIG = [
  {name: 'root', parent: -1, pos: [0, 0.78, 0]},
  {name: 'torso', parent: 0, pos: [0, 0.06, 0]},
  {name: 'head', parent: 1, pos: [0, 0.58, 0.015]},
  {name: 'tail', parent: 0, pos: [0, -0.02, -0.17]},
  {name: 'lUpperArm', parent: 1, pos: [0.255, 0.445, 0.0]},
  {name: 'lForearm', parent: 4, pos: [0, -0.255, 0]},
  {name: 'lPaw', parent: 5, pos: [0, -0.235, 0]},
  {name: 'rUpperArm', parent: 1, pos: [-0.255, 0.445, 0.0]},
  {name: 'rForearm', parent: 7, pos: [0, -0.255, 0]},
  {name: 'rPaw', parent: 8, pos: [0, -0.235, 0]},
  {name: 'lThigh', parent: 0, pos: [0.142, -0.055, 0]},
  {name: 'lShin', parent: 10, pos: [0, -0.325, 0]},
  {name: 'lFoot', parent: 11, pos: [0, -0.28, 0]},
  {name: 'rThigh', parent: 0, pos: [-0.142, -0.055, 0]},
  {name: 'rShin', parent: 13, pos: [0, -0.325, 0]},
  {name: 'rFoot', parent: 14, pos: [0, -0.28, 0]}
];

const CARDINAL = 0xc5050c;
const CREAM = 0xf2ede2;
const DARK_BROWN = 0x3b2312;
const DEEP_BROWN = 0x311c0d;
const PAW_BROWN = 0x6a4420;
const NOSE_DARK = 0x1a0f08;
const MOUTH_DARK = 0x120a06;

// Signed power helper for soft-cornered super-ellipse pillow forms.
const spow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);

// Smooth loft along Y with optional super-ellipse cross-section and vertex modulation.
function loftY(batch, sections, sides, tile, color = CREAM, mod = null, superExp = 1.0) {
  const start = batch.tile.length;
  const rings = sections.map((sec, k) => {
    const [y, rx, rz = rx, cz = 0, cx = 0] = sec;
    const pts = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * TAU;
      const s = superExp === 1.0 ? Math.sin(a) : spow(Math.sin(a), superExp);
      const c = superExp === 1.0 ? Math.cos(a) : spow(Math.cos(a), superExp);
      let x = cx + rx * s;
      let z = cz + rz * c;
      let yy = y;
      if (mod) {
        const res = mod(x, yy, z, a, k, sections.length);
        x = res[0]; yy = res[1]; z = res[2];
      }
      pts.push([x, yy, z]);
    }
    return pts;
  });

  const col = rgb(color);
  for (let k = 0; k < rings.length; k++) {
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides;
      const prev = (j + sides - 1) % sides;
      const p = rings[k][j];
      const tanA = vec(rings[k][prev], rings[k][next]);
      const kPrev = Math.max(0, k - 1);
      const kNext = Math.min(rings.length - 1, k + 1);
      const tanB = vec(rings[kPrev][j], rings[kNext][j]);
      let n = cross(tanA, tanB);
      if (Math.hypot(...n) < 1e-6) {
        n = [0, k === 0 ? -1 : 1, 0];
      } else {
        n = unit(n);
      }
      batch.v(p, n, col, j / sides, k / Math.max(1, rings.length - 1), tile);
      if (k > 0) {
        const a = start + (k - 1) * sides + j;
        const b = start + (k - 1) * sides + next;
        batch.idx.push(a, b, b + sides, a, b + sides, a + sides);
      }
    }
  }
  // Cap bottom & top poles cleanly with outward-facing normals
  for (const top of [false, true]) {
    const k = top ? rings.length - 1 : 0;
    const ring = rings[k];
    const center = [0, 0, 0];
    for (const p of ring) { center[0] += p[0]; center[1] += p[1]; center[2] += p[2]; }
    center[0] /= sides; center[1] /= sides; center[2] /= sides;
    const cIdx = batch.tile.length;
    batch.v(center, [0, top ? 1 : -1, 0], col, 0.5, top ? 1 : 0, tile);
    const ringStart = start + k * sides;
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides;
      if (top) batch.idx.push(cIdx, ringStart + j, ringStart + next);
      else batch.idx.push(cIdx, ringStart + next, ringStart + j);
    }
  }
}

// Smooth loft along Z with automatic outward winding & pole caps (for muzzle, tail, sneakers).
function loftZ(batch, sections, sides, tile, color = CREAM, mod = null) {
  const start = batch.tile.length;
  const forward = sections[sections.length - 1][0] >= sections[0][0];
  const rings = sections.map((sec, k) => {
    const [z, rx, ry = rx, cy = 0, cx = 0] = sec;
    const pts = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * TAU;
      const c = Math.cos(a), s = Math.sin(a);
      let x = cx + rx * c;
      let y = cy + ry * s;
      let zz = z;
      if (mod) {
        const res = mod(x, y, zz, a, k, sections.length);
        x = res[0]; y = res[1]; zz = res[2];
      }
      pts.push([x, y, zz]);
    }
    return pts;
  });

  const col = rgb(color);
  for (let k = 0; k < rings.length; k++) {
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides;
      const prev = (j + sides - 1) % sides;
      const p = rings[k][j];
      const tanA = vec(rings[k][prev], rings[k][next]);
      const kPrev = Math.max(0, k - 1);
      const kNext = Math.min(rings.length - 1, k + 1);
      const tanB = vec(rings[kPrev][j], rings[kNext][j]);
      let n = forward ? cross(tanA, tanB) : cross(tanB, tanA);
      if (Math.hypot(...n) < 1e-6) {
        const zDir = forward ? (k === 0 ? -1 : 1) : (k === 0 ? 1 : -1);
        n = [0, 0, zDir];
      } else {
        n = unit(n);
      }
      batch.v(p, n, col, j / sides, k / Math.max(1, rings.length - 1), tile);
      if (k > 0) {
        const a = start + (k - 1) * sides + j;
        const b = start + (k - 1) * sides + next;
        if (forward) batch.idx.push(a, b, b + sides, a, b + sides, a + sides);
        else batch.idx.push(a, a + sides, b + sides, a, b + sides, b);
      }
    }
  }
  // Cap front & back poles cleanly
  for (const end of [false, true]) {
    const k = end ? rings.length - 1 : 0;
    const ring = rings[k];
    const center = [0, 0, 0];
    for (const p of ring) { center[0] += p[0]; center[1] += p[1]; center[2] += p[2]; }
    center[0] /= sides; center[1] /= sides; center[2] /= sides;
    const zSign = (end === forward) ? 1 : -1;
    const cIdx = batch.tile.length;
    batch.v(center, [0, 0, zSign], col, 0.5, end ? 1 : 0, tile);
    const ringStart = start + k * sides;
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides;
      if (zSign > 0) batch.idx.push(cIdx, ringStart + j, ringStart + next);
      else batch.idx.push(cIdx, ringStart + next, ringStart + j);
    }
  }
}

function addPart(batch, joints, jointName, fn) {
  const from = batch.tile.length;
  fn();
  const idx = JOINT_INDEX[jointName];
  for (let i = from; i < batch.tile.length; i++) joints.push(idx);
}

// Smooth tapered capsule between point a and point b (for chunky plush fingers, thumbs, ears).
function addCapsule(batch, a, b, ra, rb, color, tile, segs = 8) {
  const dir = unit(vec(a, b));
  const ref = Math.abs(dir[1]) > 0.92 ? [0, 0, 1] : [0, 1, 0];
  const right = unit(cross(dir, ref));
  const up = unit(cross(right, dir));
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const rings = [];
  const capSteps = 2;

  const pushRing = (center, radius, axialNormalBias = 0) => {
    const ring = [];
    for (let j = 0; j < segs; j++) {
      const th = (j / segs) * TAU;
      const c = Math.cos(th), s = Math.sin(th);
      const radial = [
        c * right[0] + s * up[0],
        c * right[1] + s * up[1],
        c * right[2] + s * up[2]
      ];
      const pos = [
        center[0] + radial[0] * radius,
        center[1] + radial[1] * radius,
        center[2] + radial[2] * radius
      ];
      const perp = Math.sqrt(Math.max(0.01, 1 - axialNormalBias * axialNormalBias));
      const n = unit([
        radial[0] * perp + dir[0] * axialNormalBias,
        radial[1] * perp + dir[1] * axialNormalBias,
        radial[2] * perp + dir[2] * axialNormalBias
      ]);
      ring.push([pos, n]);
    }
    rings.push(ring);
  };

  for (let i = 0; i <= capSteps; i++) {
    const phi = -PI * 0.5 + (i / capSteps) * PI * 0.5;
    const t = Math.sin(phi) * ra;
    const r = Math.max(0.001, Math.cos(phi) * ra);
    pushRing([a[0] + dir[0] * t, a[1] + dir[1] * t, a[2] + dir[2] * t], r, Math.sin(phi));
  }
  if (len > 0.01) {
    const mid = [mix(a[0], b[0], 0.5), mix(a[1], b[1], 0.5), mix(a[2], b[2], 0.5)];
    pushRing(mid, (ra + rb) * 0.5, 0);
  }
  for (let i = 0; i <= capSteps; i++) {
    const phi = (i / capSteps) * PI * 0.5;
    const t = Math.sin(phi) * rb;
    const r = Math.max(0.001, Math.cos(phi) * rb);
    pushRing([b[0] + dir[0] * t, b[1] + dir[1] * t, b[2] + dir[2] * t], r, Math.sin(phi));
  }

  const col = rgb(color);
  const start = batch.tile.length;
  for (let k = 0; k < rings.length; k++) {
    for (let j = 0; j < segs; j++) {
      const [pos, n] = rings[k][j];
      batch.v(pos, n, col, j / segs, k / (rings.length - 1), tile);
      if (k > 0) {
        const next = (j + 1) % segs;
        const i0 = start + (k - 1) * segs + j;
        const i1 = start + (k - 1) * segs + next;
        batch.idx.push(i0, i0 + segs, i1 + segs, i0, i1 + segs, i1);
      }
    }
  }
}

export function buildBuckyGeometry() {
  const m = new Batch();
  const joints = [];

  // 0. ROOT: Plush Dark-Chocolate-Brown Furry Pelvis under the loose sweater hem
  addPart(m, joints, 'root', () => {
    loftY(m, [
      [-0.145, 0.195, 0.165, -0.005],
      [-0.08, 0.235, 0.192, -0.005],
      [0.00, 0.242, 0.195, 0.0],
      [0.075, 0.215, 0.175, 0.0]
    ], 18, 9, DEEP_BROWN);
  });

  // 1. TORSO: Relaxed, Bloused Vertical-Striped Collegiate Turtleneck Sweater
  // Solid red bottom hem band hanging over hips -> vertical red/white torso -> thick vertical-striped turtleneck!
  addPart(m, joints, 'torso', () => {
    loftY(m, [
      [-0.135, 0.232, 0.185, 0.002],
      [-0.115, 0.278, 0.218, 0.006], // solid red ribbed bottom hem
      [-0.065, 0.288, 0.226, 0.010], // loose bloused waist drape
      [0.025, 0.286, 0.226, 0.014],
      [0.125, 0.284, 0.224, 0.018],
      [0.235, 0.285, 0.222, 0.020],
      [0.345, 0.288, 0.216, 0.016],
      [0.435, 0.285, 0.202, 0.010],
      [0.495, 0.235, 0.178, 0.008],
      // Thick ribbed vertical-striped turtleneck collar hugging under Bucky's chin
      [0.525, 0.188, 0.168, 0.010],
      [0.568, 0.194, 0.174, 0.010],
      [0.612, 0.192, 0.172, 0.010],
      [0.635, 0.165, 0.150, 0.010]
    ], 32, 7, CREAM, (x, y, z, a) => {
      // Gentle natural fabric blousing fold just above the red bottom hem
      const blouse = Math.exp(-(((y + 0.05) / 0.06) ** 2)) * (0.007 * Math.cos(a * 5 + y * 9));
      return [x * (1 + blouse), y, z * (1 + blouse)];
    }, 0.88);
  });

  // 2. HEAD: Iconic Official Costumed Bucky Badger Head!
  // Wide soft-cornered pillow-trapezoid silhouette with gently dipped crown, integrated
  // small dark-brown corner ears at top-left & top-right, plush white cheeks, dark-brown muzzle,
  // and big cheerful open smile!
  addPart(m, joints, 'head', () => {
    loftY(m, [
      [-0.010, 0.145, 0.135, 0.010],
      [0.022, 0.235, 0.188, 0.016],
      [0.065, 0.282, 0.212, 0.018],
      [0.125, 0.305, 0.222, 0.018],
      [0.195, 0.312, 0.224, 0.015],
      [0.268, 0.308, 0.222, 0.010],
      [0.340, 0.300, 0.216, 0.005],
      [0.408, 0.290, 0.205, 0.000],
      [0.460, 0.272, 0.184, -0.004],
      [0.492, 0.225, 0.145, -0.006],
      [0.506, 0.135, 0.085, -0.006],
      [0.510, 0.028, 0.022, -0.006]
    ], 36, 1, CREAM, (x, y, z, a) => {
      const ax = Math.abs(x);
      // Integrated top-left & top-right corner ear peaks + gentle dip across the center crown!
      const topT = clamp((y - 0.36) / 0.15);
      const earCorner = Math.exp(-(((ax - 0.255) / 0.088) ** 2)) * Math.exp(-(((z - 0.01) / 0.115) ** 2));
      const centerDip = Math.exp(-((ax / 0.125) ** 2));
      const dy = topT * (0.056 * earCorner - 0.028 * centerDip);
      // Slight trapezoid widening at upper corners + plump pillowy lower cheeks
      const earFlare = topT * earCorner * 0.022;
      const cheekFull = Math.exp(-(((y - 0.175) / 0.085) ** 2)) * Math.max(0, Math.abs(Math.sin(a)) - 0.25) * 0.016;
      // Gently flatten the front plane slightly around the eyes so brows & cheeks frame the muzzle cleanly
      const frontDoming = Math.max(0, Math.cos(a)) * Math.exp(-(((y - 0.24) / 0.14) ** 2)) * 0.012;
      return [
        x + Math.sign(x) * (earFlare + cheekFull),
        y + dy,
        z + frontDoming
      ];
    }, 0.78);

    // Subtle 3D plush ear-tip accents nestled cleanly on the top-left & top-right corners
    for (const s of [-1, 1]) {
      m.oval(s * 0.258, 0.472, 0.008, 0.048, 0.048, 0.042, DARK_BROWN, 12, 8, 6);
    }

    // Plump, rounded DARK-CHOCOLATE-BROWN plush badger muzzle projecting from center of face!
    // Matches bucky-hero.jpg: broad warm-dark-brown pillowy snout sitting right over the happy open smile!
    loftZ(m, [
      [0.165, 0.118, 0.072, 0.218],
      [0.215, 0.116, 0.070, 0.216],
      [0.265, 0.102, 0.062, 0.218],
      [0.308, 0.076, 0.048, 0.220],
      [0.336, 0.045, 0.030, 0.222],
      [0.350, 0.016, 0.012, 0.222]
    ], 22, 2, DARK_BROWN);

    // Smooth dark nose button nestled on the upper-front tip of the brown muzzle
    m.oval(0, 0.232, 0.340, 0.042, 0.025, 0.026, NOSE_DARK, 14, 8, 3);

    // Wide, joyful U-shaped open mascot smile tucked directly beneath the plump brown muzzle!
    // Soft plush cream lower chin cushion cradling the smile
    m.oval(0, 0.076, 0.206, 0.136, 0.054, 0.078, CREAM, 18, 8, 1);
    // Wide cheerful U-shaped dark open smile cavity cradled right under the brown snout
    m.oval(0, 0.146, 0.242, 0.104, 0.042, 0.042, MOUTH_DARK, 18, 10, 5);
    // Cheerful upturned smile corners hugging up alongside the plump brown muzzle
    for (const s of [-1, 1]) {
      addCapsule(m, [s * 0.068, 0.146, 0.264], [s * 0.118, 0.180, 0.232], 0.016, 0.008, MOUTH_DARK, 5, 7);
    }

    // Sleek, slightly tilted-inward dark almond eyes tucked cleanly beneath the dark-brown V-brow
    // (angled down slightly toward the snout bridge — confident fierce-happy Bucky look, no bulging white sclera!)
    for (const s of [-1, 1]) {
      addCapsule(
        m,
        [s * 0.094, 0.299, 0.230],
        [s * 0.136, 0.311, 0.218],
        0.017, 0.021, NOSE_DARK, 4, 10
      );
    }
  });

  // 3. TAIL: Cute Short Bushy Dark-Chocolate-Brown Badger Tail
  addPart(m, joints, 'tail', () => {
    loftZ(m, [
      [0.02, 0.055, 0.052, 0.0],
      [-0.05, 0.082, 0.078, -0.012],
      [-0.13, 0.095, 0.090, -0.024],
      [-0.21, 0.080, 0.076, -0.032],
      [-0.27, 0.042, 0.040, -0.030],
      [-0.295, 0.012, 0.012, -0.025]
    ], 14, 12, DEEP_BROWN);
  });

  // 4-9. RELAXED HORIZONTAL-STRIPED LONG SLEEVES & CHUNKY 4-FINGERED MEDIUM-BROWN PLUSH PAWS!
  for (const [side, upper, fore, paw] of [
    [1, 'lUpperArm', 'lForearm', 'lPaw'],
    [-1, 'rUpperArm', 'rForearm', 'rPaw']
  ]) {
    // Relaxed long sleeve upper arm (horizontal cardinal red & white stripes!)
    addPart(m, joints, upper, () => {
      m.oval(0, -0.005, 0, 0.104, 0.102, 0.104, CARDINAL, 12, 7, 7);
      loftY(m, [
        [-0.275, 0.078, 0.078],
        [-0.23, 0.084, 0.084],
        [-0.13, 0.095, 0.095],
        [-0.04, 0.102, 0.102],
        [0.01, 0.084, 0.084]
      ], 16, 7, CREAM);
      m.oval(0, -0.255, 0, 0.082, 0.082, 0.082, CARDINAL, 10, 6, 7);
    });

    // Relaxed forearm sleeve with horizontal stripes + solid red ribbed wrist cuff!
    addPart(m, joints, fore, () => {
      loftY(m, [
        [-0.245, 0.062, 0.062],
        [-0.215, 0.070, 0.070],
        [-0.190, 0.078, 0.078],
        [-0.105, 0.082, 0.082],
        [-0.02, 0.082, 0.082],
        [0.015, 0.074, 0.074]
      ], 16, 7, CREAM);
    });

    // CHUNKY WARM MEDIUM-BROWN PLUSH 4-FINGERED MASCOT HAND (1 plump thumb + 3 plump rounded fingers!)
    // Anatomical rest pose: fingers point -Y, palm faces +Z, thumb is lateral (+side*X)
    // so both thumbs kiss cleanly at x=0 in the Wisconsin "W" hand pose!
    addPart(m, joints, paw, () => {
      // Plump rounded mascot glove palm
      m.oval(0, -0.056, 0.0, 0.076, 0.070, 0.046, PAW_BROWN, 14, 8, 8);
      // 3 chunky rounded plush fingers fanned cleanly across the palm (NO spiky white claws!)
      const fingers = [
        [-0.042, -0.094, -0.064, -0.178, 0.026],
        [0.000, -0.102, 0.000, -0.196, 0.027],
        [0.042, -0.094, 0.064, -0.178, 0.026]
      ];
      for (const [x0, y0, x1, y1, rad] of fingers) {
        addCapsule(m, [side * x0, y0, 0.004], [side * x1, y1, 0.006], rad, rad * 0.90, PAW_BROWN, 8, 8);
      }
      // 1 chunky rounded plush THUMB extending laterally (+side * X)
      addCapsule(
        m,
        [side * 0.054, -0.046, 0.010],
        [side * 0.128, -0.084, 0.016],
        0.028, 0.024, PAW_BROWN, 8, 8
      );
    });
  }

  // 10-15. THICK PLUSH FUZZY DARK-CHOCOLATE-BROWN FURRY LEGS & BRIGHT CARDINAL-RED SNEAKERS!
  for (const [side, thigh, shin, foot] of [
    [1, 'lThigh', 'lShin', 'lFoot'],
    [-1, 'rThigh', 'rShin', 'rFoot']
  ]) {
    // Thick, fuzzy dark-chocolate-brown furry upper mascot leg
    addPart(m, joints, thigh, () => {
      m.oval(0, 0, 0, 0.124, 0.118, 0.124, DEEP_BROWN, 12, 6, 9);
      loftY(m, [
        [-0.340, 0.106, 0.108],
        [-0.260, 0.118, 0.120],
        [-0.160, 0.128, 0.130],
        [-0.050, 0.130, 0.130],
        [0.020, 0.115, 0.115]
      ], 16, 9, DEEP_BROWN, (x, y, z, a) => {
        const fluff = 1.0 + 0.032 * Math.sin(a * 7 + y * 18);
        return [x * fluff, y, z * fluff];
      });
      m.oval(0, -0.325, 0, 0.106, 0.106, 0.106, DEEP_BROWN, 10, 6, 9);
    });

    // Thick, plush dark-chocolate-brown furry lower leg all the way down to the sneaker ankle!
    addPart(m, joints, shin, () => {
      loftY(m, [
        [-0.285, 0.094, 0.098], // soft furry cuff right over sneaker collar
        [-0.220, 0.106, 0.108],
        [-0.130, 0.104, 0.106],
        [-0.040, 0.106, 0.108],
        [0.020, 0.096, 0.096]
      ], 16, 9, DEEP_BROWN, (x, y, z, a) => {
        const fluff = 1.0 + 0.035 * Math.cos(a * 6 - y * 20);
        return [x * fluff, y, z * fluff];
      });
    });

    // Bright Cardinal-Red Athletic Sneaker with crisp white laces & white sole trim (sole at y = -0.12)
    addPart(m, joints, foot, () => {
      m.oval(0, -0.015, 0.0, 0.078, 0.048, 0.084, CARDINAL, 10, 5, 11);
      loftZ(m, [
        [-0.096, 0.050, 0.036, -0.068],
        [-0.068, 0.086, 0.056, -0.062],
        [-0.015, 0.096, 0.062, -0.060],
        [0.055, 0.098, 0.060, -0.062],
        [0.125, 0.098, 0.054, -0.068],
        [0.186, 0.084, 0.042, -0.076],
        [0.224, 0.048, 0.026, -0.086],
        [0.238, 0.016, 0.010, -0.092]
      ], 16, 11, CARDINAL, (x, y, z) => {
        return [x + side * 0.005, Math.max(-0.120, y), z];
      });
    });
  }

  const geometry = m.geometry();
  geometry.setAttribute('joint', new T.Float32BufferAttribute(joints, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

const buckySkinSnippet = `
uniform mat4 pose[${BUCKY_JOINT_COUNT}];
uniform vec4 emote; // x=blink, y=happy, z=pawCurl, w=pawSpread
vec3 skinPos(vec3 pos, int j, out vec3 localMod) {
  vec3 p = pos;
  // Subtle paw finger articulation (curl into fist for flex, fan gently for W pose & waves)
  if ((j == 6 || j == 9) && p.y < -0.08) {
    float f = smoothstep(-0.08, -0.19, p.y);
    float curl = emote.z * f;
    p.z += curl * 0.060;
    p.y += curl * 0.050;
    p.x += emote.w * f * (p.x * 0.14);
  }
  localMod = p;
  return (pose[j] * vec4(p, 1.0)).xyz;
}
`;

export const buckyVertex = `
attribute float joint;
attribute vec3 tint;
attribute float tile;
${buckySkinSnippet}
varying vec3 vP, vN, vColor, vLocal;
varying vec2 vUv;
varying float vTile, vBone;
void main() {
  int j = int(joint + 0.5);
  vec3 localMod;
  vec3 rigged = skinPos(position, j, localMod);
  vec3 nRig = mat3(pose[j]) * normal;
  vec4 world = modelMatrix * vec4(rigged, 1.0);
  vP = world.xyz;
  vN = mat3(modelMatrix) * nRig;
  vColor = tint;
  vLocal = localMod;
  vUv = uv;
  vTile = tile;
  vBone = joint;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const buckyDepthVertex = `
attribute float joint;
${buckySkinSnippet}
void main() {
  int j = int(joint + 0.5);
  vec3 localMod;
  vec3 rigged = skinPos(position, j, localMod);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(rigged, 1.0);
}
`;

export const buckyDepthFragment = writeBlocker + `
void main() {
  gl_FragColor = blockerDepth(0.0);
}
`;

export const buckyFragment = common + physicallyBased + relief + `
uniform vec4 emote;
varying vec3 vP, vN, vColor, vLocal;
varying vec2 vUv;
varying float vTile, vBone;

float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(1e-6, dot(ba, ba)), 0.0, 1.0);
  return length(pa - ba * h);
}

// Sharp geometric box SDF (crisp corners, zero rounded cartoon caps).
float sdBox(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

// Sharp straight slanted bar clipped cleanly at horizontal yMin..yMax (exact parallelogram SDF).
float sdSlantBar(vec2 p, vec2 a, vec2 b, float halfW, float yMin, float yMax) {
  vec2 dir = normalize(b - a);
  vec2 perp = vec2(-dir.y, dir.x);
  float side = abs(dot(p - a, perp)) - halfW;
  float caps = max(yMin - p.y, p.y - yMax);
  return max(side, caps);
}

// Crisp, sharply slanted UW-Madison "Motion W" with geometric athletic corners, serifs & deep notches!
float sdWisconsinW(vec2 p) {
  // Bold forward athletic slant to the right (authentic Motion W shear!)
  vec2 s = vec2(p.x - p.y * 0.25, p.y);
  float w = 0.145;
  // 4 crisp slanted varsity strokes clipped flat at top/bottom
  float d1 = sdSlantBar(s, vec2(-0.78, 0.50), vec2(-0.44, -0.50), w, -0.50, 0.50);
  float d2 = sdSlantBar(s, vec2(-0.44, -0.50), vec2(-0.02, 0.26), w * 0.94, -0.50, 0.26);
  float d3 = sdSlantBar(s, vec2(-0.02, 0.26), vec2(0.40, -0.50), w * 0.94, -0.50, 0.26);
  float d4 = sdSlantBar(s, vec2(0.40, -0.50), vec2(0.76, 0.50), w, -0.50, 0.50);
  // Crisp flat athletic top serifs (sharp rectangular bars, no rounded blobs!)
  float sL = sdBox(s - vec2(-0.77, 0.435), vec2(0.24, 0.068));
  float sR = sdBox(s - vec2(0.76, 0.435), vec2(0.24, 0.068));
  // Subtle crisp top-center apex cap bridging the middle peak cleanly
  float midPeak = sdBox(s - vec2(-0.02, 0.18), vec2(0.11, 0.08));
  return min(min(min(d1, d2), min(d3, d4)), min(min(sL, sR), midPeak));
}

// Curved dark-brown cheek-tuft swoosh hugging the lower-outer curve of Bucky's plush white cheeks,
// cleanly separated from the muzzle & smile (matching bucky-hero.jpg)!
float sdCheekSwoosh(vec2 q) {
  float d1 = sdSeg(q, vec2(0.272, 0.265), vec2(0.258, 0.202));
  float d2 = sdSeg(q, vec2(0.258, 0.202), vec2(0.214, 0.160));
  float d3 = sdSeg(q, vec2(0.214, 0.160), vec2(0.168, 0.158));
  return min(d1, min(d2, d3));
}

void main() {
  exposedSurface = 0.0;
  vec3 n = normalize(vN);
  vec3 view = normalize(cameraPosition - vP);
  float d = distance(cameraPosition, vP);
  float fade = 1.0 - smoothstep(4.0, 26.0, d);
  float id = floor(vTile + 0.5);
  float bone = floor(vBone + 0.5);
  vec3 p = vLocal;
  vec3 base = vColor;
  float rough = 0.88;
  float gloss = 0.12;
  float ao = 1.0;
  float fuzz = 0.22;

  vec3 CARDINAL = vec3(0.79, 0.032, 0.052);
  vec3 WHITE = vec3(0.96, 0.95, 0.92);
  vec3 CREAM = vec3(0.945, 0.925, 0.875);
  vec3 DARK_BROWN = vec3(0.195, 0.108, 0.052);
  vec3 DEEP_BROWN = vec3(0.155, 0.082, 0.038);
  vec3 PAW_BROWN = vec3(0.395, 0.238, 0.102);
  vec3 INK_BLACK = vec3(0.035, 0.032, 0.036);

  vec2 furUV = vec2(p.x + p.z * 0.61, p.y - p.z * 0.37);
  float noiseLo = tex(31.0, furUV * 4.6).r - 0.5;
  float noiseHi = tex(31.0, furUV * 22.0).g - 0.5;
  float furMicro = tex(31.0, furUV * 48.0).b - 0.5;

  if (id == 1.0) {
    // OFFICIAL COSTUMED BUCKY BADGER HEAD:
    // Rich dark-chocolate-brown forehead cap sweeping into crisp V-brow, narrow crisp cream-white
    // vertical center blaze, big plush cream-white cheeks with two iconic curved dark-brown
    // cheek-tuft swooshes, and dark-chocolate-brown back hood!
    float ax = abs(p.x);
    float y = p.y;
    float z = p.z;
    float furEdge = 0.007 * noiseLo + 0.004 * noiseHi;

    // 1. Broad dark-brown forehead cap with bold V-shaped brow line over the eyes:
    // Lowest at center brow (y=0.282), sweeping cleanly up & out to ear temples (y=0.415)!
    float browY = 0.282 + 0.46 * ax + 0.014 * exp(-pow((ax - 0.112) / 0.052, 2.0));
    float foreCap = smoothstep(browY - 0.011, browY + 0.011, y + furEdge);

    // 2. Crisp narrow vertical cream-white center stripe splitting the dark-brown forehead!
    float blazeHalf = mix(0.017, 0.027, smoothstep(0.28, 0.48, y));
    float centerBlaze = (1.0 - smoothstep(blazeHalf - 0.007, blazeHalf + 0.007, ax + furEdge * 0.6))
                      * smoothstep(-0.08, 0.06, z) * smoothstep(0.25, 0.30, y);

    // 3. Two iconic curved dark-brown cheek-tuft swooshes hugging the outer white cheeks (clean gap from mouth)!
    float swooshDist = sdCheekSwoosh(vec2(ax, y));
    float swooshWidth = mix(0.018, 0.030, smoothstep(0.165, 0.235, ax)) * (1.0 - 0.40 * smoothstep(0.24, 0.28, y));
    float cheekSwoosh = (1.0 - smoothstep(swooshWidth - 0.009, swooshWidth + 0.009, swooshDist + furEdge * 0.8))
                      * smoothstep(0.04, 0.14, z);

    // 4. Back of mascot head / hood wraps cleanly into rich dark chocolate brown behind the white cheeks
    float backHood = smoothstep(-0.015, -0.095, z + furEdge * 1.4) * smoothstep(0.02, 0.12, y);

    float brownMask = clamp(max(max(foreCap, backHood), cheekSwoosh) * (1.0 - centerBlaze), 0.0, 1.0);
    base = mix(CREAM, DARK_BROWN, brownMask);

    // Soft subtle shading under jaw and around muzzle crease
    ao *= 0.86 + 0.14 * smoothstep(0.0, 0.11, y);
    float furH = noiseLo * 0.40 + noiseHi * 0.45 + furMicro * 0.25;
    n = surfaceNormal(vP, n, furH, 0.0014 * fade);
    base *= 1.0 + fade * (0.075 * noiseLo + 0.065 * noiseHi + 0.03 * furMicro);
    rough = 0.91;
    gloss = 0.10;
    fuzz = mix(0.26, 0.18, brownMask);
  } else if (id == 2.0) {
    // PLUMP DARK-CHOCOLATE-BROWN PLUSH MUZZLE
    base = DARK_BROWN * (0.94 + 0.12 * smoothstep(0.16, 0.26, p.y));
    float furH = noiseLo * 0.4 + noiseHi * 0.5;
    n = surfaceNormal(vP, n, furH, 0.0012 * fade);
    base *= 1.0 + fade * (0.06 * noiseLo + 0.05 * noiseHi);
    rough = 0.89;
    gloss = 0.12;
    fuzz = 0.20;
  } else if (id == 3.0) {
    // SMOOTH DARK-BROWN/BLACK PLUSH NOSE BUTTON
    base = vec3(0.075, 0.044, 0.028);
    rough = 0.42;
    gloss = 0.55;
    fuzz = 0.04;
  } else if (id == 4.0) {
    // SLEEK DARK ALMOND MASCOT EYES (tilted downward-inward toward snout bridge, matching bucky-hero.jpg!)
    // Rich glossy dark-brown/black almond with crisp tiny white specular glint dot — NO bulging white sclera!
    float s = sign(p.x);
    vec2 center = vec2(s * 0.113, 0.305);
    vec2 dxy = p.xy - center;
    float cs = 0.96, sn = 0.28 * s;
    vec2 rot = vec2(cs * dxy.x + sn * dxy.y, -sn * dxy.x + cs * dxy.y);
    vec2 q = rot / vec2(0.036, 0.017);
    // Smooth eyelid blink curtain (closes down to cream/brown fur on blink)
    float lid = smoothstep(0.85 - emote.x * 1.9, 1.0 - emote.x * 1.9, q.y);
    vec3 eyeCol = vec3(0.028, 0.018, 0.015);
    // Subtle tiny bright white specular glint dot on the upper-center iris!
    float glint = 1.0 - smoothstep(0.14, 0.28, length(q - vec2(-s * 0.10, 0.18)));
    eyeCol = mix(eyeCol, vec3(0.98, 0.97, 0.95), glint * 0.95 * (1.0 - lid));
    eyeCol = mix(eyeCol, DARK_BROWN, lid);
    base = eyeCol;
    rough = mix(0.22, 0.90, lid);
    gloss = mix(0.92, 0.10, lid);
    fuzz = mix(0.0, 0.18, lid);
  } else if (id == 5.0) {
    // WIDE CHEERFUL OPEN DARK MOUTH INTERIOR
    base = vec3(0.055, 0.032, 0.024);
    ao *= 0.65;
    rough = 0.88;
    gloss = 0.08;
    fuzz = 0.02;
  } else if (id == 6.0) {
    // DARK-CHOCOLATE-BROWN PLUSH CORNER EARS
    base = DARK_BROWN;
    n = surfaceNormal(vP, n, noiseLo * 0.45 + noiseHi * 0.5, 0.0013 * fade);
    base *= 1.0 + fade * (0.07 * noiseLo + 0.05 * noiseHi);
    rough = 0.91;
    gloss = 0.10;
    fuzz = 0.22;
  } else if (id == 7.0) {
    // OFFICIAL BUCKY BADGER SWEATER:
    // - VERTICAL cardinal-red & white stripes on TORSO AND TURTLENECK COLLAR!
    // - SOLID CARDINAL-RED bottom hem band!
    // - HORIZONTAL cardinal-red & white stripes on relaxed LONG SLEEVES with solid red cuffs!
    // - LARGE BOLD RED "MOTION W" WITH THICK BLACK OUTLINE on front chest!
    bool isTorso = bone < 1.5;
    bool isFore = bone == 5.0 || bone == 8.0;

    if (isTorso) {
      // Cylindrical vertical stripe coordinate (~14 full stripe pairs around torso = ~7 crisp bars across front)
      float ang = atan(p.x, p.z);
      float sCoord = ang / 6.2831853 * 13.0 + 0.25;
      float band = fract(sCoord);
      float fw = max(0.008, fwidth(sCoord));
      float isWhite = smoothstep(0.5 - fw, 0.5 + fw, band) * (1.0 - smoothstep(1.0 - fw, 1.0, band));
      // Solid cardinal red bottom hem band around the loose waist!
      bool isHem = p.y < -0.072;
      base = isHem ? CARDINAL : mix(CARDINAL, WHITE, isWhite);

      // Ribbed vertical knit bump (stronger on turtleneck collar & bottom hem)
      bool isCollar = p.y > 0.50;
      float ribFreq = (isCollar || isHem) ? 88.0 : 54.0;
      float rib = sin(ang * ribFreq + noiseLo * 1.4) * (1.0 - smoothstep(1.2, 3.0, fwidth(ang * ribFreq)));
      float knitH = rib * ((isCollar || isHem) ? 0.58 : 0.26) + noiseHi * 0.42 + noiseLo * 0.22;
      n = surfaceNormal(vP, n, knitH, 0.0011 * fade);
      base *= 1.0 + fade * (0.045 * rib + 0.05 * noiseHi);

      // LARGE BOLD SLANTED RED "MOTION W" WITH CRISP THICK BLACK OUTLINE on front chest!
      if (p.z > 0.12 && p.y > 0.01 && p.y < 0.47) {
        vec2 cp = (p.xy - vec2(0.0, 0.235)) / vec2(0.158, 0.148);
        if (abs(cp.x) < 1.35 && abs(cp.y) < 0.95) {
          float wDist = sdWisconsinW(cp);
          float wFw = max(0.012, fwidth(wDist));
          // Crisp geometric black border (wDist <= 0.095) + sharp bold cardinal red Motion W fill (wDist <= 0.0)!
          float blackBorder = 1.0 - smoothstep(0.088 - wFw, 0.098 + wFw, wDist);
          float redFill = 1.0 - smoothstep(-wFw, wFw, wDist);
          base = mix(base, INK_BLACK, blackBorder);
          base = mix(base, CARDINAL * 1.06, redFill);
        }
      }
      // Subtle ambient occlusion under mascot head & collar seam
      ao *= 0.86 + 0.14 * smoothstep(0.58, 0.48, p.y);
    } else {
      // LONG SLEEVES: HORIZONTAL cardinal-red & white stripes with solid red wrist cuffs!
      float sCoord = isFore ? (-p.y + 0.02) / 0.068 : (-p.y + 0.02) / 0.068;
      float band = fract(sCoord * 0.5);
      float fw = max(0.006, fwidth(sCoord) * 0.5);
      float isWhite = smoothstep(0.5 - fw, 0.5 + fw, band) * (1.0 - smoothstep(1.0 - fw, 1.0, band));
      bool isCuff = isFore && p.y < -0.195;
      base = isCuff ? CARDINAL : mix(CARDINAL, WHITE, isWhite);
      float rib = sin(vUv.x * 6.2831853 * (isCuff ? 64.0 : 44.0)) * 0.32;
      n = surfaceNormal(vP, n, rib + noiseHi * 0.45 + noiseLo * 0.2, 0.0010 * fade);
      base *= 1.0 + fade * (0.04 * rib + 0.05 * noiseHi);
    }
    rough = 0.86;
    gloss = 0.14;
    fuzz = 0.18;
  } else if (id == 8.0) {
    // CHUNKY WARM MEDIUM-BROWN PLUSH 4-FINGERED MASCOT GLOVES/PAWS!
    base = PAW_BROWN;
    // Gentle warm palm shading on inner palm (+Z)
    float palmAO = (1.0 - smoothstep(0.02, 0.07, length(p.xy - vec2(0.0, -0.058)))) * smoothstep(0.01, 0.04, p.z);
    base *= 1.0 - 0.14 * palmAO;
    n = surfaceNormal(vP, n, noiseLo * 0.45 + noiseHi * 0.5, 0.0012 * fade);
    base *= 1.0 + fade * (0.07 * noiseLo + 0.05 * noiseHi);
    rough = 0.90;
    gloss = 0.11;
    fuzz = 0.22;
  } else if (id == 9.0 || id == 12.0) {
    // THICK PLUSH FUZZY DARK-CHOCOLATE-BROWN FURRY LEGS & TAIL!
    base = DEEP_BROWN;
    float furH = noiseLo * 0.45 + noiseHi * 0.55 + furMicro * 0.30;
    n = surfaceNormal(vP, n, furH, 0.0018 * fade);
    base *= 1.0 + fade * (0.11 * noiseLo + 0.09 * noiseHi + 0.05 * furMicro);
    rough = 0.93;
    gloss = 0.08;
    fuzz = 0.28;
  } else if (id == 11.0) {
    // BRIGHT CARDINAL-RED ATHLETIC SNEAKERS WITH WHITE LACES & WHITE SOLE TRIM!
    float soleTrim = 1.0 - smoothstep(-0.104, -0.096, p.y);
    float tread = 1.0 - smoothstep(-0.117, -0.112, p.y);
    float laces = (1.0 - smoothstep(0.030, 0.044, abs(p.x)))
                * smoothstep(0.00, 0.02, p.z) * (1.0 - smoothstep(0.13, 0.15, p.z))
                * smoothstep(-0.026, -0.008, p.y);
    float laceBar = 0.5 + 0.5 * sin(p.z * 160.0);
    // Subtle white athletic side accent stripe
    float sideAccent = (1.0 - smoothstep(0.009, 0.016, abs((p.y + 0.068) - (p.z - 0.03) * 0.15)))
                     * smoothstep(0.072, 0.088, abs(p.x)) * smoothstep(-0.02, 0.11, p.z) * (1.0 - soleTrim);
    base = CARDINAL;
    base = mix(base, WHITE, clamp(soleTrim * 0.92 + sideAccent * 0.78, 0.0, 1.0));
    base = mix(base, WHITE, laces * smoothstep(0.25, 0.65, laceBar) * 0.94);
    base = mix(base, vec3(0.14, 0.12, 0.12), tread);
    rough = mix(0.54, 0.44, soleTrim);
    gloss = mix(0.36, 0.48, soleTrim);
    fuzz = 0.04;
  }

  float sh = visibility(vP, n);
  vec3 col = daylight(base, n, vP, sh, rough, ao, gloss);
  float fres = pow(1.0 - clamp(dot(view, n), 0.0, 1.0), 2.8);
  // Soft matte plush velvet/fur rim sheen (dims naturally at night)
  col += fuzz * fres * mix(vec3(0.95, 0.92, 0.88), vec3(1.0, 0.90, 0.78), lowSun())
       * (0.26 + 0.44 * sh) * (1.0 - 0.65 * climate.y);
  gl_FragColor = vec4(fogged(col, vP), 1.0);
}
`;

export function createBuckyMaterials(light) {
  const pose = Array.from({length: BUCKY_JOINT_COUNT}, () => new T.Matrix4());
  const emote = new T.Vector4(0, 0, 0, 0);
  const uniforms = {
    ...light.u,
    pose: {value: pose},
    emote: {value: emote}
  };
  const surface = material(uniforms, buckyVertex, buckyFragment, {side: T.FrontSide});
  const depth = material({pose: uniforms.pose, emote: uniforms.emote}, buckyDepthVertex, buckyDepthFragment, {side: T.DoubleSide});
  return {surface, depth, pose, emote};
}

// Lightweight terrain-conforming ground contact shadow under Bucky (1 draw call, 72 tris)
export function createBuckyShadow(light) {
  const segs = 6;
  const g = new T.PlaneGeometry(2.1, 2.1, segs, segs);
  g.rotateX(-PI * 0.5);
  const shadowUniforms = {
    ...light.u,
    buckyCenter: {value: new T.Vector3()},
    buckyShadow: {value: new T.Vector4(0.55, 0.55, 0.48, 0.0)}
  };
  const mat = material(
    shadowUniforms,
    `
    varying vec2 vLocalXZ;
    varying vec3 vWorldPos;
    void main() {
      vLocalXZ = uv * 2.0 - 1.0;
      vec4 w = modelMatrix * vec4(position, 1.0);
      vWorldPos = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
    common + `
    uniform vec4 buckyShadow;
    varying vec2 vLocalXZ;
    varying vec3 vWorldPos;
    void main() {
      vec2 q = vLocalXZ / max(vec2(0.15), buckyShadow.xy);
      float r = length(q);
      float core = 1.0 - smoothstep(0.18, 0.92, r);
      float soft = 1.0 - smoothstep(0.0, 1.0, r);
      float sh = visibility(vWorldPos, vec3(0.0, 1.0, 0.0));
      float a = (0.34 * core + 0.16 * soft) * buckyShadow.z * (0.45 + 0.55 * sh) * (1.0 - 0.45 * climate.y);
      if (a < 0.004) discard;
      gl_FragColor = vec4(0.04, 0.042, 0.055, a);
    }`,
    {
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      polygonOffset: true,
      polygonOffsetFactor: -1.5,
      polygonOffsetUnits: -3,
      side: T.FrontSide
    }
  );
  const mesh = new T.Mesh(g, mat);
  mesh.name = 'Bucky contact shadow';
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  return {mesh, uniforms: shadowUniforms, segs};
}
