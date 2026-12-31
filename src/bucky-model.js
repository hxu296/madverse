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
  {name: 'head', parent: 1, pos: [0, 0.565, 0.018]},
  {name: 'tail', parent: 0, pos: [0, -0.02, -0.18]},
  {name: 'lUpperArm', parent: 1, pos: [0.272, 0.445, 0.0]},
  {name: 'lForearm', parent: 4, pos: [0, -0.255, 0]},
  {name: 'lPaw', parent: 5, pos: [0, -0.235, 0]},
  {name: 'rUpperArm', parent: 1, pos: [-0.272, 0.445, 0.0]},
  {name: 'rForearm', parent: 7, pos: [0, -0.255, 0]},
  {name: 'rPaw', parent: 8, pos: [0, -0.235, 0]},
  {name: 'lThigh', parent: 0, pos: [0.150, -0.055, 0]},
  {name: 'lShin', parent: 10, pos: [0, -0.325, 0]},
  {name: 'lFoot', parent: 11, pos: [0, -0.28, 0]},
  {name: 'rThigh', parent: 0, pos: [-0.150, -0.055, 0]},
  {name: 'rShin', parent: 13, pos: [0, -0.325, 0]},
  {name: 'rFoot', parent: 14, pos: [0, -0.28, 0]}
];

const CARDINAL = 0xc5050c;
const CREAM = 0xf4efe2;
const DARK_BROWN = 0x361e0f;
const ESPRESSO = 0x2f190c;
const PAW_BROWN = 0x6d4521;
const NOSE_DARK = 0x160c06;
const MOUTH_DARK = 0x140a07;

const spow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);

// Smooth loft along Y with optional super-ellipse cross-section, vertex modulation, and outward pole caps.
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
      if (Math.hypot(...n) < 1e-6) n = [0, k === 0 ? -1 : 1, 0];
      else n = unit(n);
      batch.v(p, n, col, j / sides, k / Math.max(1, rings.length - 1), tile);
      if (k > 0) {
        const a = start + (k - 1) * sides + j;
        const b = start + (k - 1) * sides + next;
        batch.idx.push(a, b, b + sides, a, b + sides, a + sides);
      }
    }
  }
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

// Smooth loft along Z with automatic outward winding & pole caps (muzzle, tail, chunky sneakers).
function loftZ(batch, sections, sides, tile, color = CREAM, mod = null, superExp = 1.0) {
  const start = batch.tile.length;
  const forward = sections[sections.length - 1][0] >= sections[0][0];
  const rings = sections.map((sec, k) => {
    const [z, rx, ry = rx, cy = 0, cx = 0] = sec;
    const pts = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * TAU;
      const c = superExp === 1.0 ? Math.cos(a) : spow(Math.cos(a), superExp);
      const s = superExp === 1.0 ? Math.sin(a) : spow(Math.sin(a), superExp);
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

// Smooth tapered capsule between point a and point b (chunky plush fingers, thumbs, almond eyes).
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

  // 0. ROOT: Plush Espresso-Chocolate Furry Pelvis tucked cleanly under the bloused sweater hem
  addPart(m, joints, 'root', () => {
    loftY(m, [
      [-0.155, 0.215, 0.180, -0.005],
      [-0.085, 0.258, 0.210, -0.005],
      [0.00, 0.264, 0.212, 0.0],
      [0.080, 0.232, 0.190, 0.0]
    ], 18, 9, ESPRESSO);
  });

  // 1. TORSO: Relaxed Athletic Pullover Sweater with Chunky Ribbed Waistband & Folded Turtleneck Collar!
  // Broad padded mascot shoulders, slight knit puff/blousing over the chunky red ribbed hem,
  // and thick horizontally folded turtleneck collar hugging seamlessly up into Bucky's plush chin.
  addPart(m, joints, 'torso', () => {
    loftY(m, [
      [-0.145, 0.244, 0.196, 0.004], // tucked bottom edge of red ribbed waistband
      [-0.125, 0.280, 0.222, 0.006], // solid cardinal red ribbed waistband
      [-0.082, 0.284, 0.226, 0.008], // top of waistband
      [-0.042, 0.306, 0.242, 0.014], // natural bloused knit puff over waistband!
      [0.045, 0.302, 0.240, 0.018],
      [0.145, 0.298, 0.236, 0.022],
      [0.250, 0.300, 0.234, 0.022],
      [0.355, 0.308, 0.226, 0.016],  // broad padded mascot chest/shoulders
      [0.445, 0.306, 0.212, 0.010],
      [0.495, 0.258, 0.190, 0.008],
      // Chunky folded vertical-striped turtleneck collar (two soft horizontal knit collar folds!)
      [0.522, 0.222, 0.194, 0.012],
      [0.556, 0.234, 0.204, 0.014],  // lower thick collar roll
      [0.585, 0.222, 0.194, 0.014],  // collar fold crease
      [0.618, 0.232, 0.202, 0.014],  // upper thick collar roll tucking directly into mascot head!
      [0.648, 0.205, 0.180, 0.012]
    ], 36, 7, CREAM, (x, y, z, a) => {
      // Soft knit pullover drape creases around lower torso and subtle collar bunching
      const drape = Math.exp(-(((y + 0.02) / 0.11) ** 2)) * (0.011 * Math.cos(a * 5 + y * 11) + 0.006 * Math.sin(a * 9 - y * 8));
      const chestPuff = Math.exp(-(((y - 0.24) / 0.16) ** 2)) * Math.max(0, Math.cos(a)) * 0.012;
      return [x * (1 + drape), y, z * (1 + drape) + chestPuff];
    }, 0.86);
  });

  // 2. HEAD: Official Costumed Bucky Badger Plush Head!
  // Broad pillow-trapezoid silhouette, wider & plumper furry lower cheek jowls, gentle crown dip
  // between the two compact dark-brown corner ear peaks, subtle 3D brow overhang & recessed eye sockets,
  // fuller projecting dark-brown muzzle with glossy nose pad, and wide joyful upturned mascot grin!
  addPart(m, joints, 'head', () => {
    loftY(m, [
      [-0.018, 0.195, 0.175, 0.014], // tucks cleanly inside the chunky turtleneck (zero thin neck gap!)
      [0.018, 0.278, 0.212, 0.020],
      [0.068, 0.324, 0.232, 0.022],  // plump wide furry lower cheek jowls!
      [0.132, 0.344, 0.238, 0.020],  // widest plush cheek fullness (bucky-hero.jpg silhouette!)
      [0.205, 0.342, 0.236, 0.016],
      [0.275, 0.330, 0.230, 0.010],
      [0.345, 0.316, 0.224, 0.005],
      [0.412, 0.305, 0.212, 0.000],
      [0.464, 0.286, 0.190, -0.004],
      [0.496, 0.238, 0.150, -0.006],
      [0.512, 0.145, 0.090, -0.006],
      [0.516, 0.032, 0.024, -0.006]
    ], 40, 1, CREAM, (x, y, z, a) => {
      const ax = Math.abs(x);
      const front = Math.max(0, Math.cos(a));
      const side = Math.abs(Math.sin(a));

      // 1. Integrated top-left & top-right triangular-rounded corner ears + gentle center crown dip!
      const topT = clamp((y - 0.365) / 0.15);
      const earCorner = Math.exp(-(((ax - 0.278) / 0.092) ** 2)) * Math.exp(-(((z - 0.01) / 0.12) ** 2));
      const centerDip = Math.exp(-((ax / 0.135) ** 2));
      const dy = topT * (0.062 * earCorner - 0.030 * centerDip);
      const earFlare = topT * earCorner * 0.028;

      // 2. Plush wide cheek jowls & subtle furry tuft contour along outer cheeks
      const cheekBand = Math.exp(-(((y - 0.165) / 0.088) ** 2));
      const cheekJowl = cheekBand * Math.pow(side, 1.4) * (0.024 + 0.005 * Math.cos(a * 10 + y * 24));

      // 3. Subtle 3D V-brow overhang & soft plush eye-socket dimple right below it!
      const browLineY = 0.286 + 0.44 * ax;
      const browRidge = front * Math.exp(-(((y - (browLineY + 0.022)) / 0.036) ** 2)) * smoothstepJS(0.03, 0.12, ax) * (1 - smoothstepJS(0.22, 0.30, ax)) * 0.019;
      const eyeSocket = front * Math.exp(-(((ax - 0.118) / 0.044) ** 2) - (((y - 0.302) / 0.026) ** 2)) * 0.013;

      // 4. Gentle front facial fullness around muzzle & plush smile cheeks
      const frontDome = front * Math.exp(-(((y - 0.21) / 0.15) ** 2)) * 0.014;
      return [
        x + Math.sign(x) * (earFlare + cheekJowl),
        y + dy,
        z + frontDome + browRidge - eyeSocket
      ];
    }, 0.76);

    // Subtle sculpted 3D corner ear pads tucked cleanly on the top-left & top-right corners
    for (const s of [-1, 1]) {
      m.oval(s * 0.282, 0.478, 0.008, 0.052, 0.052, 0.044, DARK_BROWN, 12, 8, 6);
    }

    // Fuller, projecting plush DARK-CHOCOLATE-BROWN badger muzzle with subtle upper-lip swell!
    loftZ(m, [
      [0.175, 0.132, 0.078, 0.218],
      [0.228, 0.130, 0.076, 0.217],
      [0.280, 0.114, 0.068, 0.219],
      [0.326, 0.086, 0.054, 0.222],
      [0.356, 0.052, 0.035, 0.225],
      [0.372, 0.020, 0.014, 0.226]
    ], 24, 2, DARK_BROWN, (x, y, z, a) => {
      // Subtle sculpted muzzle cheek puff + friendly upturned upper-lip curve on underside!
      const bottomLip = Math.max(0, -Math.sin(a)) * Math.exp(-(((z - 0.28) / 0.065) ** 2));
      const smileLift = bottomLip * 0.010 * (1.0 - Math.exp(-((x / 0.065) ** 2)));
      return [x * (1 + bottomLip * 0.06), y + smileLift, z];
    }, 0.90);

    // Distinct sculpted GLOSSY dark-chocolate-black badger nose pad perched cleanly on top-front of muzzle!
    loftZ(m, [
      [0.312, 0.054, 0.030, 0.244],
      [0.342, 0.056, 0.032, 0.242],
      [0.366, 0.046, 0.026, 0.238],
      [0.380, 0.024, 0.014, 0.235]
    ], 16, 3, NOSE_DARK, (x, y, z, a) => {
      // Slight badger nose-bridge heart taper at bottom center
      const taper = Math.max(0, -Math.sin(a)) * 0.14;
      return [x * (1 - taper), y, z];
    }, 0.85);

    // Wide, joyful upturned mascot smile tucked directly beneath the projecting dark-brown muzzle!
    // Plump furry cream-white rounded chin / lower jaw cradling the smile
    m.oval(0, 0.072, 0.214, 0.148, 0.056, 0.086, CREAM, 18, 9, 1);
    // Wide cheerful open dark mouth recess (warm inner depth shaded in fragment shader!)
    m.oval(0, 0.144, 0.252, 0.112, 0.044, 0.046, MOUTH_DARK, 18, 10, 5);
    // Upturned smiling mouth corners hugging cheerfully around the bottom sides of the plump brown muzzle!
    for (const s of [-1, 1]) {
      addCapsule(m, [s * 0.074, 0.144, 0.274], [s * 0.130, 0.184, 0.238], 0.018, 0.008, MOUTH_DARK, 5, 7);
    }

    // Sleek tilted-inward fierce-happy dark almond eyes nestled right underneath the 3D V-brow overhang!
    for (const s of [-1, 1]) {
      addCapsule(
        m,
        [s * 0.095, 0.296, 0.240],
        [s * 0.142, 0.310, 0.226],
        0.020, 0.024, NOSE_DARK, 4, 10
      );
    }
  });

  // 3. TAIL: Fluffy Shaggy Espresso-Brown Badger Tail
  addPart(m, joints, 'tail', () => {
    loftZ(m, [
      [0.02, 0.062, 0.058, 0.0],
      [-0.05, 0.090, 0.086, -0.012],
      [-0.14, 0.102, 0.096, -0.024],
      [-0.22, 0.084, 0.080, -0.032],
      [-0.28, 0.046, 0.044, -0.030],
      [-0.305, 0.014, 0.014, -0.025]
    ], 14, 12, ESPRESSO);
  });

  // 4-9. RELAXED ATHLETIC HORIZONTAL-STRIPED LONG SLEEVES & LARGER CHUNKY 4-FINGERED PLUSH PAWS!
  for (const [side, upper, fore, paw] of [
    [1, 'lUpperArm', 'lForearm', 'lPaw'],
    [-1, 'rUpperArm', 'rForearm', 'rPaw']
  ]) {
    // Looser athletic upper sleeve with soft fabric puff & elbow crease
    addPart(m, joints, upper, () => {
      m.oval(0, -0.004, 0, 0.112, 0.110, 0.112, CARDINAL, 12, 7, 7);
      loftY(m, [
        [-0.275, 0.088, 0.088],
        [-0.225, 0.096, 0.096],
        [-0.125, 0.106, 0.106],
        [-0.035, 0.112, 0.112],
        [0.012, 0.092, 0.092]
      ], 16, 7, CREAM, (x, y, z, a) => {
        const fold = 1.0 + 0.024 * Math.sin(a * 4 + y * 24);
        return [x * fold, y, z * fold];
      });
      m.oval(0, -0.255, 0, 0.090, 0.090, 0.090, CARDINAL, 10, 6, 7);
    });

    // Looser athletic forearm sleeve puffing gently above chunky solid red ribbed wrist cuff!
    addPart(m, joints, fore, () => {
      loftY(m, [
        [-0.245, 0.068, 0.068], // ribbed red cuff
        [-0.215, 0.074, 0.074],
        [-0.192, 0.074, 0.074], // cuff seam
        [-0.165, 0.094, 0.094], // soft athletic sleeve gather right above wrist cuff!
        [-0.095, 0.092, 0.092],
        [-0.020, 0.090, 0.090],
        [0.015, 0.080, 0.080]
      ], 16, 7, CREAM, (x, y, z, a) => {
        const fold = 1.0 + 0.022 * Math.cos(a * 5 - y * 28);
        return [x * fold, y, z * fold];
      });
    });

    // LARGER, FULLER, FRIENDLIER WARM-BROWN PLUSH 4-FINGERED MASCOT PAWS (padded palms + chunky fingers!)
    addPart(m, joints, paw, () => {
      // Plump cushioned plush palm
      m.oval(0, -0.060, 0.0, 0.086, 0.076, 0.052, PAW_BROWN, 14, 8, 8);
      // Soft inner palm pad cushion (+Z)
      m.oval(0, -0.064, 0.028, 0.058, 0.050, 0.026, PAW_BROWN, 12, 6, 8);
      // 3 chunky, plump, friendly rounded plush fingers!
      const fingers = [
        [-0.048, -0.098, -0.074, -0.188, 0.030],
        [0.000, -0.106, 0.000, -0.206, 0.031],
        [0.048, -0.098, 0.074, -0.188, 0.030]
      ];
      for (const [x0, y0, x1, y1, rad] of fingers) {
        addCapsule(m, [side * x0, y0, 0.004], [side * x1, y1, 0.008], rad, rad * 0.90, PAW_BROWN, 8, 8);
      }
      // 1 plump rounded plush THUMB (anatomical lateral +side*X so thumbs kiss cleanly at x=0 in W-pose!)
      addCapsule(
        m,
        [side * 0.060, -0.048, 0.012],
        [side * 0.142, -0.088, 0.018],
        0.032, 0.027, PAW_BROWN, 8, 8
      );
    });
  }

  // 10-15. BAGGY SHAGGY PLUSH FURRY DARK-CHOCOLATE TROUSERS & CHUNKY RED-AND-WHITE LACED SNEAKERS!
  for (const [side, thigh, shin, foot] of [
    [1, 'lThigh', 'lShin', 'lFoot'],
    [-1, 'rThigh', 'rShin', 'rFoot']
  ]) {
    // Baggy, plush shaggy mascot trouser thigh (full furry silhouette, NOT a stiff cylinder!)
    addPart(m, joints, thigh, () => {
      m.oval(0, 0, 0, 0.146, 0.135, 0.146, ESPRESSO, 12, 6, 9);
      loftY(m, [
        [-0.340, 0.126, 0.128],
        [-0.265, 0.142, 0.145], // baggy soft knee swell
        [-0.165, 0.152, 0.154], // full plush mascot thigh!
        [-0.055, 0.152, 0.150],
        [0.020, 0.130, 0.130]
      ], 18, 9, ESPRESSO, (x, y, z, a) => {
        // Organic shaggy fur clumps + soft baggy costume drape
        const fluff = 1.0 + 0.045 * Math.sin(a * 6 + y * 19) + 0.024 * Math.cos(a * 11 - y * 27);
        return [x * fluff, y, z * fluff];
      });
      m.oval(0, -0.325, 0, 0.126, 0.126, 0.126, ESPRESSO, 10, 6, 9);
    });

    // Baggy plush shaggy lower mascot trouser with cozy furry gather cuff over the chunky sneakers!
    addPart(m, joints, shin, () => {
      loftY(m, [
        [-0.285, 0.106, 0.112], // tucked ankle cuff right over sneaker collar
        [-0.245, 0.130, 0.136], // soft baggy furry trouser gather/blouse right above sneaker!
        [-0.175, 0.124, 0.128],
        [-0.085, 0.128, 0.130],
        [-0.015, 0.128, 0.128],
        [0.020, 0.115, 0.115]
      ], 18, 9, ESPRESSO, (x, y, z, a) => {
        const fluff = 1.0 + 0.048 * Math.cos(a * 6 - y * 22) + 0.025 * Math.sin(a * 10 + y * 31);
        return [x * fluff, y, z * fluff];
      });
    });

    // CHUNKY RED-AND-WHITE BADGER ATHLETIC MASCOT SNEAKERS!
    // White rubber midsole + rounded white toe cap + red canvas/leather upper + sculpted white tongue & laces + black tread!
    addPart(m, joints, foot, () => {
      // Padded red athletic ankle collar
      m.oval(0, -0.014, -0.004, 0.088, 0.048, 0.094, CARDINAL, 12, 6, 11);
      // Sculpted puffy white athletic tongue peeking up above the laces
      m.oval(0, -0.006, 0.064, 0.048, 0.036, 0.026, CREAM, 10, 6, 13);
      // Chunky sculpted athletic sneaker body (sole bottom planted cleanly at y = -0.120!)
      loftZ(m, [
        [-0.114, 0.060, 0.044, -0.072],
        [-0.084, 0.098, 0.062, -0.062],
        [-0.022, 0.106, 0.066, -0.058],
        [0.048, 0.110, 0.064, -0.060],
        [0.120, 0.112, 0.058, -0.066],
        [0.184, 0.102, 0.048, -0.074],
        [0.232, 0.072, 0.034, -0.084],
        [0.252, 0.030, 0.016, -0.094]
      ], 20, 11, CARDINAL, (x, y, z) => {
        // Chunky flat-bottomed white midsole flare near sole + grounded flat rubber tread at y = -0.120
        const soleFlare = y < -0.082 ? 1.04 : 1.0;
        return [x * soleFlare + side * 0.005, Math.max(-0.120, y), z];
      }, 0.86);
    });
  }

  const geometry = m.geometry();
  geometry.setAttribute('joint', new T.Float32BufferAttribute(joints, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

function smoothstepJS(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

const buckySkinSnippet = `
uniform mat4 pose[${BUCKY_JOINT_COUNT}];
uniform vec4 emote; // x=blink, y=happy, z=pawCurl, w=pawSpread
vec3 skinPos(vec3 pos, int j, out vec3 localMod) {
  vec3 p = pos;
  if ((j == 6 || j == 9) && p.y < -0.08) {
    float f = smoothstep(-0.08, -0.20, p.y);
    float curl = emote.z * f;
    p.z += curl * 0.064;
    p.y += curl * 0.054;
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
  vec2 s = vec2(p.x - p.y * 0.25, p.y);
  float w = 0.145;
  float d1 = sdSlantBar(s, vec2(-0.78, 0.50), vec2(-0.44, -0.50), w, -0.50, 0.50);
  float d2 = sdSlantBar(s, vec2(-0.44, -0.50), vec2(-0.02, 0.26), w * 0.94, -0.50, 0.26);
  float d3 = sdSlantBar(s, vec2(-0.02, 0.26), vec2(0.40, -0.50), w * 0.94, -0.50, 0.26);
  float d4 = sdSlantBar(s, vec2(0.40, -0.50), vec2(0.76, 0.50), w, -0.50, 0.50);
  float sL = sdBox(s - vec2(-0.77, 0.435), vec2(0.24, 0.068));
  float sR = sdBox(s - vec2(0.76, 0.435), vec2(0.24, 0.068));
  float midPeak = sdBox(s - vec2(-0.02, 0.18), vec2(0.11, 0.08));
  return min(min(min(d1, d2), min(d3, d4)), min(min(sL, sR), midPeak));
}

// Curved dark-chocolate cheek-tuft crescents hugging the plush outer white cheeks, framing the grin!
float sdCheekSwoosh(vec2 q) {
  float d1 = sdSeg(q, vec2(0.305, 0.272), vec2(0.285, 0.200));
  float d2 = sdSeg(q, vec2(0.285, 0.200), vec2(0.232, 0.154));
  float d3 = sdSeg(q, vec2(0.232, 0.154), vec2(0.180, 0.154));
  return min(d1, min(d2, d3));
}

// Multi-octave directional shaggy plush fur & fleece procedural field (zero extra textures!).
// Returns vec3(clump, fineStrands, height) antialiased gently by world pixel footprint.
vec3 plushFur(vec3 p, float scale, float fade) {
  vec2 uvA = vec2(p.x * 1.15 + p.z * 0.72, p.y * 0.58 - p.z * 0.35);
  vec2 uvB = vec2(p.x * 0.85 - p.z * 0.92, p.y * 0.48 + p.x * 0.31);
  // Clump-scale fleece nap (elongated slightly downward along fur flow)
  vec3 t1 = tex(31.0, uvA * (5.2 * scale)).rgb - 0.5;
  vec3 t2 = tex(31.0, uvB * (14.5 * scale)).rgb - 0.5;
  // High-frequency shaggy plush hair strands, softly filtered at distance so zero shimmer
  float aa = 1.0 - smoothstep(0.0025, 0.011, length(fwidth(p)));
  vec3 t3 = (tex(31.0, vec2(uvA.x * 42.0, uvA.y * 16.0) * scale).rgb - 0.5) * aa;
  float clump = t1.r * 0.55 + t2.g * 0.45;
  float strands = t2.b * 0.48 + t3.r * 0.52;
  float height = (clump * 0.58 + strands * 0.42) * fade;
  return vec3(clump, strands, height);
}

void main() {
  exposedSurface = 0.0;
  vec3 n = normalize(vN);
  vec3 view = normalize(cameraPosition - vP);
  float d = distance(cameraPosition, vP);
  float fade = 1.0 - smoothstep(3.5, 28.0, d);
  float id = floor(vTile + 0.5);
  float bone = floor(vBone + 0.5);
  vec3 p = vLocal;
  vec3 base = vColor;
  float rough = 0.90;
  float gloss = 0.10;
  float ao = 1.0;
  float fuzz = 0.28;
  float softWrap = 0.0;

  vec3 CARDINAL = vec3(0.79, 0.030, 0.050);
  vec3 WHITE = vec3(0.96, 0.95, 0.92);
  vec3 IVORY_FUR = vec3(0.955, 0.935, 0.885);
  vec3 ESPRESSO = vec3(0.185, 0.098, 0.046);
  vec3 DEEP_ESPRESSO = vec3(0.160, 0.082, 0.038);
  vec3 PAW_BROWN = vec3(0.41, 0.245, 0.105);
  vec3 INK_BLACK = vec3(0.032, 0.030, 0.034);

  if (id == 1.0) {
    // OFFICIAL PLUSH FLEECE BUCKY HEAD:
    // Warm ivory-cream shaggy plush fur + deep espresso-chocolate V-brow cap, narrow center blaze,
    // iconic curved dark cheek crescents, and soft plush fur-feathered seams!
    vec3 fur = plushFur(p, 1.15, fade);
    float ax = abs(p.x);
    float y = p.y;
    float z = p.z;
    // Tufted fur-feathered color boundary (reads like real stitched plush fleece, not painted plastic!)
    float furEdge = 0.014 * fur.x + 0.007 * fur.y;

    // 1. Broad espresso-chocolate forehead cap sweeping down into a crisp V-brow overhang!
    float browY = 0.282 + 0.43 * ax + 0.012 * exp(-pow((ax - 0.120) / 0.055, 2.0));
    float foreCap = smoothstep(browY - 0.012, browY + 0.012, y + furEdge);

    // 2. Crisp narrow ivory-cream vertical center blaze slicing cleanly down the forehead
    float blazeHalf = mix(0.018, 0.029, smoothstep(0.28, 0.49, y));
    float centerBlaze = (1.0 - smoothstep(blazeHalf - 0.008, blazeHalf + 0.008, ax + furEdge * 0.55))
                      * smoothstep(-0.08, 0.06, z) * smoothstep(0.25, 0.30, y);

    // 3. Bold curved espresso-chocolate cheek-tuft crescents hugging the plump outer white cheeks
    float swooshDist = sdCheekSwoosh(vec2(ax, y));
    float swooshWidth = mix(0.020, 0.034, smoothstep(0.175, 0.255, ax)) * (1.0 - 0.38 * smoothstep(0.245, 0.29, y));
    float cheekSwoosh = (1.0 - smoothstep(swooshWidth - 0.010, swooshWidth + 0.010, swooshDist + furEdge * 0.85))
                      * smoothstep(0.04, 0.15, z);

    // 4. Espresso-chocolate back hood behind the white plush cheeks
    float backHood = smoothstep(-0.015, -0.10, z + furEdge * 1.4) * smoothstep(0.01, 0.12, y);

    float brownMask = clamp(max(max(foreCap, backHood), cheekSwoosh) * (1.0 - centerBlaze), 0.0, 1.0);
    // Subtle shaggy tuft color mottling in both ivory fleece and espresso fur
    vec3 ivoryShaded = IVORY_FUR * (1.0 + fade * (0.095 * fur.x + 0.075 * fur.y));
    vec3 brownShaded = ESPRESSO * (1.0 + fade * (0.18 * fur.x + 0.14 * fur.y));
    base = mix(ivoryShaded, brownShaded, brownMask);

    // Soft contact AO under brow overhang, around eye sockets, under muzzle, and under chin!
    float eyeAO = exp(-pow((ax - 0.118) / 0.048, 2.0) - pow((y - 0.302) / 0.030, 2.0)) * smoothstep(0.12, 0.22, z);
    float underMuzzleAO = exp(-pow(ax / 0.12, 2.0) - pow((y - 0.165) / 0.055, 2.0)) * smoothstep(0.15, 0.24, z);
    ao *= (0.84 + 0.16 * smoothstep(0.0, 0.11, y)) * (1.0 - 0.22 * eyeAO - 0.16 * underMuzzleAO);
    // Micro-cavity darkening between shaggy fleece clumps!
    ao *= 0.90 + 0.16 * clamp(fur.x + 0.5, 0.0, 1.0);

    // Bold tactile plush fleece normal bump (6x richer than flat clay!)
    n = surfaceNormal(vP, n, fur.z, 0.0078 * fade);
    rough = 0.93;
    gloss = 0.08;
    fuzz = mix(0.38, 0.26, brownMask);
    softWrap = 0.18;
  } else if (id == 2.0) {
    // PROJECTING PLUSH ESPRESSO-CHOCOLATE BADGER MUZZLE
    vec3 fur = plushFur(p, 1.35, fade);
    base = ESPRESSO * (0.94 + 0.14 * smoothstep(0.16, 0.26, p.y));
    base *= 1.0 + fade * (0.16 * fur.x + 0.12 * fur.y);
    ao *= 0.88 + 0.18 * clamp(fur.x + 0.5, 0.0, 1.0);
    n = surfaceNormal(vP, n, fur.z, 0.0068 * fade);
    rough = 0.91;
    gloss = 0.10;
    fuzz = 0.28;
    softWrap = 0.14;
  } else if (id == 3.0) {
    // DISTINCT GLOSSY DARK-CHOCOLATE-BLACK NOSE PAD (leather/vinyl sheen contrasting with matte fur!)
    vec3 micro = plushFur(p, 2.2, fade);
    base = vec3(0.052, 0.030, 0.020) * (1.0 + 0.06 * micro.y);
    // Subtle sculpted nostril dimples on lower front sides of nose pad
    vec2 nos = vec2(abs(p.x) - 0.022, p.y - 0.232);
    float nostril = (1.0 - smoothstep(0.006, 0.013, length(nos))) * smoothstep(0.345, 0.375, p.z);
    ao *= 1.0 - 0.55 * nostril;
    n = surfaceNormal(vP, n, micro.z, 0.0018 * fade);
    rough = 0.26;
    gloss = 0.88;
    fuzz = 0.03;
  } else if (id == 4.0) {
    // SLEEK TILTED-INWARD FIERCE-HAPPY DARK ALMOND EYES with crisp tiny specular catchlight!
    float s = sign(p.x);
    vec2 center = vec2(s * 0.118, 0.303);
    vec2 dxy = p.xy - center;
    float cs = 0.96, sn = 0.28 * s;
    vec2 rot = vec2(cs * dxy.x + sn * dxy.y, -sn * dxy.x + cs * dxy.y);
    vec2 q = rot / vec2(0.038, 0.019);
    float lid = smoothstep(0.85 - emote.x * 1.9, 1.0 - emote.x * 1.9, q.y);
    vec3 eyeCol = vec3(0.024, 0.015, 0.012);
    float glint = 1.0 - smoothstep(0.14, 0.28, length(q - vec2(-s * 0.10, 0.20)));
    float glint2 = 1.0 - smoothstep(0.08, 0.18, length(q - vec2(s * 0.22, -0.18)));
    eyeCol = mix(eyeCol, vec3(0.99, 0.98, 0.96), clamp(glint * 0.96 + glint2 * 0.35, 0.0, 1.0) * (1.0 - lid));
    eyeCol = mix(eyeCol, ESPRESSO, lid);
    base = eyeCol;
    rough = mix(0.20, 0.90, lid);
    gloss = mix(0.95, 0.10, lid);
    fuzz = mix(0.0, 0.22, lid);
  } else if (id == 5.0) {
    // WIDE JOYFUL OPEN MOUTH RECESS with warm shadowed inner depth (not a flat black cutout!)
    float depthGrad = smoothstep(0.10, 0.175, p.y);
    base = mix(vec3(0.11, 0.042, 0.038), vec3(0.035, 0.018, 0.016), depthGrad);
    ao *= 0.62 + 0.18 * (1.0 - depthGrad);
    rough = 0.88;
    gloss = 0.08;
    fuzz = 0.04;
  } else if (id == 6.0) {
    // PLUSH ESPRESSO-CHOCOLATE CORNER EARS
    vec3 fur = plushFur(p, 1.3, fade);
    base = ESPRESSO * (1.0 + fade * (0.18 * fur.x + 0.14 * fur.y));
    ao *= 0.88 + 0.18 * clamp(fur.x + 0.5, 0.0, 1.0);
    n = surfaceNormal(vP, n, fur.z, 0.0075 * fade);
    rough = 0.93;
    gloss = 0.08;
    fuzz = 0.30;
    softWrap = 0.15;
  } else if (id == 7.0) {
    // CHUNKY ATHLETIC KNIT WOOL SWEATER!
    // Vertical cardinal-red & white stripes on torso + folded turtleneck, solid red ribbed waistband,
    // horizontal stripes on relaxed long sleeves + red cuffs, raised chenille/felt Motion W crest!
    bool isTorso = bone < 1.5;
    bool isFore = bone == 5.0 || bone == 8.0;
    vec3 yarn = plushFur(p, 1.8, fade);

    if (isTorso) {
      float ang = atan(p.x, p.z);
      float sCoord = ang / 6.2831853 * 13.0 + 0.25;
      float band = fract(sCoord);
      float fw = max(0.008, fwidth(sCoord));
      float isWhite = smoothstep(0.5 - fw, 0.5 + fw, band) * (1.0 - smoothstep(1.0 - fw, 1.0, band));
      bool isHem = p.y < -0.078;
      bool isCollar = p.y > 0.502;
      base = isHem ? CARDINAL : mix(CARDINAL, WHITE, isWhite);

      // Chunky vertical knit rib grooves + fine V-stitch yarn loops + horizontal turtleneck fold creases!
      float ribFreq = (isCollar || isHem) ? 112.0 : 84.0;
      float ribAA = 1.0 - smoothstep(1.1, 2.8, fwidth(ang * ribFreq));
      float rib = sin(ang * ribFreq + yarn.x * 1.1) * ribAA;
      float vStitch = sin(p.y * 195.0 + abs(rib) * 2.4) * ribAA * 0.35;
      // Soft cloth drape folds at waist & horizontal folded collar ribs
      float waistFold = sin(ang * 6.0 + p.y * 18.0) * exp(-pow((p.y + 0.02) / 0.11, 2.0)) * 0.45;
      float collarFold = isCollar ? sin((p.y - 0.52) * 95.0) * 0.55 : 0.0;
      float knitH = (rib * ((isCollar || isHem) ? 0.65 : 0.42) + vStitch + yarn.y * 0.40 + waistFold + collarFold) * fade;

      // Subtle micro-AO inside knit rib valleys & collar crease (keeps white stripes bright & fluffy!)
      ao *= 0.935 + 0.075 * rib * ribAA;
      if (isCollar) ao *= 0.93 + 0.08 * sin((p.y - 0.52) * 95.0);
      ao *= 0.82 + 0.18 * smoothstep(0.62, 0.49, p.y); // head shadow under chin!
      ao *= 0.93 + 0.07 * smoothstep(-0.095, -0.045, p.y); // hem crease AO

      // RAISED CHENILLE/FELT "MOTION W" PATCH on front chest (sharp geometric corners + thick black border!)
      float patchLift = 0.0;
      if (p.z > 0.12 && p.y > 0.00 && p.y < 0.46) {
        vec2 cp = (p.xy - vec2(0.0, 0.230)) / vec2(0.162, 0.150);
        if (abs(cp.x) < 1.38 && abs(cp.y) < 0.95) {
          float wDist = sdWisconsinW(cp);
          float wFw = max(0.011, fwidth(wDist));
          float blackBorder = 1.0 - smoothstep(0.088 - wFw, 0.098 + wFw, wDist);
          float redFill = 1.0 - smoothstep(-wFw, wFw, wDist);
          // Subtle chenille embroidery felt texture + raised patch bevel!
          vec3 feltRed = CARDINAL * (1.06 + 0.08 * yarn.y);
          vec3 feltBlack = INK_BLACK * (1.0 + 0.15 * yarn.y);
          base = mix(base, feltBlack, blackBorder);
          base = mix(base, feltRed, redFill);
          patchLift = blackBorder * 0.65 + redFill * 0.35;
        }
      }
      n = surfaceNormal(vP, n, knitH + patchLift * 0.55 * fade, 0.0044 * fade);
      base *= 1.0 + fade * (0.045 * rib * ribAA + 0.055 * yarn.y + 0.030 * waistFold);
    } else {
      // RELAXED HORIZONTAL-STRIPED LONG SLEEVES with chunky knit wales & solid red ribbed wrist cuffs!
      float sCoord = (-p.y + 0.02) / 0.066;
      float band = fract(sCoord * 0.5);
      float fw = max(0.006, fwidth(sCoord) * 0.5);
      float isWhite = smoothstep(0.5 - fw, 0.5 + fw, band) * (1.0 - smoothstep(1.0 - fw, 1.0, band));
      bool isCuff = isFore && p.y < -0.190;
      base = isCuff ? CARDINAL : mix(CARDINAL, WHITE, isWhite);
      float ang = atan(p.x, p.z);
      float ribFreq = isCuff ? 64.0 : 48.0;
      float ribAA = 1.0 - smoothstep(1.1, 2.8, fwidth(ang * ribFreq));
      float rib = sin(ang * ribFreq + yarn.x) * ribAA;
      float sleeveGather = isFore ? sin(p.y * 80.0) * smoothstep(-0.12, -0.185, p.y) * 0.45 : sin(p.y * 45.0) * 0.25;
      float knitH = (rib * (isCuff ? 0.62 : 0.38) + yarn.y * 0.42 + sleeveGather) * fade;
      n = surfaceNormal(vP, n, knitH, 0.0046 * fade);
      base *= 1.0 + fade * (0.055 * rib * ribAA + 0.06 * yarn.y);
      ao *= 0.92 + 0.08 * rib * ribAA;
    }
    rough = 0.88;
    gloss = 0.12;
    fuzz = 0.26;
    softWrap = 0.12;
  } else if (id == 8.0) {
    // LARGER, FULLER WARM-BROWN PLUSH 4-FINGERED MASCOT PAWS (soft padded palms + furry fleece nap!)
    vec3 fur = plushFur(p, 1.35, fade);
    base = PAW_BROWN * (1.0 + fade * (0.14 * fur.x + 0.11 * fur.y));
    // Soft plush padded palm shading & subtle finger crease AO
    float palmPad = (1.0 - smoothstep(0.025, 0.075, length(p.xy - vec2(0.0, -0.064)))) * smoothstep(0.012, 0.045, p.z);
    base = mix(base, PAW_BROWN * 0.84, palmPad * 0.65);
    ao *= 0.90 + 0.14 * clamp(fur.x + 0.5, 0.0, 1.0);
    n = surfaceNormal(vP, n, fur.z, 0.0065 * fade);
    rough = 0.92;
    gloss = 0.09;
    fuzz = 0.30;
    softWrap = 0.14;
  } else if (id == 9.0 || id == 12.0) {
    // BAGGY SHAGGY PLUSH ESPRESSO-CHOCOLATE FURRY MASCOT TROUSERS & TAIL!
    vec3 fur = plushFur(p, 1.05, fade);
    base = DEEP_ESPRESSO * (1.0 + fade * (0.36 * fur.x + 0.28 * fur.y));
    // Rich shaggy clump micro-shadowing & soft costume gather fold AO near ankle cuff
    ao *= 0.80 + 0.30 * clamp(fur.x + 0.5, 0.0, 1.0);
    if (bone == 11.0 || bone == 14.0) {
      float gather = sin(p.y * 65.0) * smoothstep(-0.16, -0.26, p.y);
      ao *= 0.92 + 0.10 * gather;
    }
    n = surfaceNormal(vP, n, fur.z, 0.011 * fade);
    rough = 0.94;
    gloss = 0.07;
    fuzz = 0.40;
    softWrap = 0.20;
  } else if (id == 11.0 || id == 13.0) {
    // CHUNKY RED-AND-WHITE BADGER ATHLETIC MASCOT SNEAKERS!
    // White rubber midsole + rounded white toe cap + cardinal red canvas/leather upper + crisp white laces + black tread!
    if (id == 13.0) {
      // Puffy white sneaker tongue
      vec3 grain = plushFur(p, 2.5, fade);
      base = WHITE * (0.96 + 0.05 * grain.y);
      n = surfaceNormal(vP, n, grain.z, 0.0022 * fade);
      rough = 0.72;
      gloss = 0.24;
      fuzz = 0.08;
    } else {
      vec3 grain = plushFur(p, 2.4, fade);
      float tread = 1.0 - smoothstep(-0.114, -0.109, p.y);
      float midsole = (1.0 - smoothstep(-0.084, -0.078, p.y)) * (1.0 - tread);
      float toeCap = smoothstep(0.162, 0.174, p.z) * (1.0 - smoothstep(-0.022, -0.010, p.y)) * (1.0 - tread);
      // Red foxing pinstripe around the chunky white rubber midsole!
      float foxing = (1.0 - smoothstep(0.0025, 0.0055, abs(p.y + 0.095))) * (1.0 - tread);
      // Sporty white side varsity chevron stripe on outer/inner red canvas upper
      float sideStripe = (1.0 - smoothstep(0.010, 0.017, abs((p.y + 0.054) - (p.z - 0.02) * 0.18)))
                       * smoothstep(0.078, 0.095, abs(p.x)) * smoothstep(-0.04, 0.13, p.z) * (1.0 - midsole) * (1.0 - tread);
      // Crisp white criss-cross shoelaces & tiny metallic eyelets on instep!
      float laceZone = (1.0 - smoothstep(0.036, 0.046, abs(p.x)))
                     * smoothstep(0.01, 0.025, p.z) * (1.0 - smoothstep(0.145, 0.160, p.z))
                     * smoothstep(-0.028, -0.006, p.y);
      float crossA = 1.0 - smoothstep(0.0055, 0.0095, abs(fract((p.z + p.x * 0.65) * 26.0) - 0.5) / 26.0);
      float crossB = 1.0 - smoothstep(0.0055, 0.0095, abs(fract((p.z - p.x * 0.65) * 26.0) - 0.5) / 26.0);
      float laces = laceZone * clamp(crossA + crossB, 0.0, 1.0);
      float eyelet = (1.0 - smoothstep(0.004, 0.007, abs(abs(p.x) - 0.045)))
                   * smoothstep(0.015, 0.025, p.z) * (1.0 - smoothstep(0.14, 0.15, p.z))
                   * (1.0 - smoothstep(0.004, 0.008, abs(fract(p.z * 26.0) - 0.5) / 26.0))
                   * smoothstep(-0.028, -0.006, p.y);

      base = CARDINAL * (1.0 + 0.05 * grain.y);
      base = mix(base, WHITE, clamp(midsole + toeCap + sideStripe * 0.92, 0.0, 1.0));
      base = mix(base, CARDINAL, foxing * 0.85);
      base = mix(base, WHITE, laces * 0.96);
      base = mix(base, vec3(0.76, 0.77, 0.80), eyelet * 0.85);
      base = mix(base, vec3(0.11, 0.10, 0.11), tread);
      float bump = (grain.z * 0.45 + laces * 0.45 - foxing * 0.25) * fade;
      n = surfaceNormal(vP, n, bump, 0.0032 * fade);
      rough = mix(0.62, 0.42, clamp(midsole + toeCap, 0.0, 1.0));
      gloss = mix(0.32, 0.52, clamp(midsole + toeCap, 0.0, 1.0));
      fuzz = 0.05;
    }
  }

  float sh = visibility(vP, n);
  vec3 col = daylight(base, n, vP, sh, rough, ao, gloss);
  // Soft fleece wrap-diffuse bounce so plush fur shadows look velvety & warm, never hard clay!
  if (softWrap > 0.001) {
    float wrapN = clamp((dot(n, sun) + 0.45) / 1.45, 0.0, 1.0);
    col += base * softWrap * wrapN * (0.14 + 0.18 * sh) * (1.0 - 0.65 * climate.y);
  }
  // Grazing velvet/plush fur sheen (Charlie-inspired soft rim fuzz!)
  float fres = pow(1.0 - clamp(dot(view, n), 0.0, 1.0), 2.3);
  col += fuzz * fres * mix(vec3(0.96, 0.93, 0.88), vec3(1.0, 0.91, 0.79), lowSun())
       * (0.28 + 0.46 * sh) * (1.0 - 0.68 * climate.y);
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
