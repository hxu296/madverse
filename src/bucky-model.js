import * as T from 'three';
import {Batch, rgb, shade, unit, cross, vec} from './mesh.js';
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
  {name: 'head', parent: 1, pos: [0, 0.58, 0.01]},
  {name: 'tail', parent: 0, pos: [0, -0.02, -0.16]},
  {name: 'lUpperArm', parent: 1, pos: [0.242, 0.448, 0.0]},
  {name: 'lForearm', parent: 4, pos: [0, -0.255, 0]},
  {name: 'lPaw', parent: 5, pos: [0, -0.235, 0]},
  {name: 'rUpperArm', parent: 1, pos: [-0.242, 0.448, 0.0]},
  {name: 'rForearm', parent: 7, pos: [0, -0.255, 0]},
  {name: 'rPaw', parent: 8, pos: [0, -0.235, 0]},
  {name: 'lThigh', parent: 0, pos: [0.135, -0.06, 0]},
  {name: 'lShin', parent: 10, pos: [0, -0.32, 0]},
  {name: 'lFoot', parent: 11, pos: [0, -0.28, 0]},
  {name: 'rThigh', parent: 0, pos: [-0.135, -0.06, 0]},
  {name: 'rShin', parent: 13, pos: [0, -0.32, 0]},
  {name: 'rFoot', parent: 14, pos: [0, -0.28, 0]}
];

const CARDINAL = 0xc5050c;
const CREAM = 0xf5f1e6;
const CHARCOAL = 0x222328;
const JET = 0x15161a;
const DARK_FUR = 0x26262a;
const SHORTS = 0x25272d;
const TONGUE = 0xc74d59;
const EAR_INNER = 0x5c4749;

// Smooth loft along Y with optional elliptical cross-section, Z offset, and sculpted cheek/fluff modulation.
function loftY(batch, sections, sides, tile, color = CREAM, mod = null) {
  const start = batch.tile.length;
  const rings = sections.map((sec, k) => {
    const [y, rx, rz = rx, cz = 0, cx = 0] = sec;
    const pts = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * TAU;
      const s = Math.sin(a), c = Math.cos(a);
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
  // Cap bottom & top poles cleanly so no pinhole can ever appear from above or below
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

// Smooth loft along Z (great for snout, tail, sneakers).
function loftZ(batch, sections, sides, tile, color = CREAM, mod = null) {
  const start = batch.tile.length;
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
      let n = cross(tanB, tanA);
      if (Math.hypot(...n) < 1e-6) {
        n = [0, 0, k === 0 ? -1 : 1];
      } else {
        n = unit(n);
      }
      batch.v(p, n, col, j / sides, k / Math.max(1, rings.length - 1), tile);
      if (k > 0) {
        const a = start + (k - 1) * sides + j;
        const b = start + (k - 1) * sides + next;
        batch.idx.push(a, a + sides, b + sides, a, b + sides, b);
      }
    }
  }
}

function addPart(batch, joints, jointName, fn) {
  const from = batch.tile.length;
  fn();
  const idx = JOINT_INDEX[jointName];
  for (let i = from; i < batch.tile.length; i++) joints.push(idx);
}

// Smooth tapered capsule between point a and point b (for fingers, thumbs, brows).
function addCapsule(batch, a, b, ra, rb, color, tile, segs = 7) {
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
      const n = unit([
        radial[0] * Math.sqrt(Math.max(0.01, 1 - axialNormalBias * axialNormalBias)) + dir[0] * axialNormalBias,
        radial[1] * Math.sqrt(Math.max(0.01, 1 - axialNormalBias * axialNormalBias)) + dir[1] * axialNormalBias,
        radial[2] * Math.sqrt(Math.max(0.01, 1 - axialNormalBias * axialNormalBias)) + dir[2] * axialNormalBias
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
  const mid = [mix(a[0], b[0], 0.5), mix(a[1], b[1], 0.5), mix(a[2], b[2], 0.5)];
  if (len > 0.01) pushRing(mid, (ra + rb) * 0.5, 0);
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

  // 0. ROOT: Pelvis / Athletic Shorts Waist & Hip Shell
  addPart(m, joints, 'root', () => {
    loftY(m, [
      [-0.145, 0.16, 0.145, -0.005],
      [-0.11, 0.215, 0.175, -0.005],
      [-0.05, 0.232, 0.188, -0.004],
      [0.02, 0.228, 0.184, 0.0],
      [0.085, 0.212, 0.172, 0.0],
      [0.105, 0.14, 0.12, 0.0]
    ], 20, 9, SHORTS);
  });

  // 1. TORSO: Iconic Cardinal Red & Cream-White Striped Collegiate Turtleneck Sweater
  addPart(m, joints, 'torso', () => {
    // Barrel athletic mascot torso with snug hem, rounded chest, broad shoulders, and folded turtleneck
    loftY(m, [
      [-0.035, 0.15, 0.13, 0.0],
      [-0.015, 0.226, 0.184, 0.002],
      [0.045, 0.242, 0.196, 0.006],
      [0.125, 0.252, 0.205, 0.012],
      [0.215, 0.258, 0.208, 0.016],
      [0.315, 0.264, 0.205, 0.016],
      [0.41, 0.278, 0.196, 0.01],
      [0.48, 0.262, 0.176, 0.006],
      [0.525, 0.195, 0.152, 0.005],
      // Folded red turtleneck collar
      [0.542, 0.142, 0.136, 0.008],
      [0.578, 0.148, 0.142, 0.008],
      [0.618, 0.146, 0.14, 0.008],
      [0.635, 0.124, 0.12, 0.008],
      [0.628, 0.075, 0.075, 0.008]
    ], 28, 7, CREAM);
  });

  // 2. HEAD: Sculpted Oversized Plush Badger Mascot Head
  addPart(m, joints, 'head', () => {
    // Main sculpted pear-shaped badger head with wide fluffy cheeks and rounded crown
    loftY(m, [
      [-0.01, 0.06, 0.06, 0.0],
      [0.025, 0.155, 0.145, 0.01],
      [0.065, 0.228, 0.196, 0.018],
      [0.115, 0.268, 0.215, 0.02],
      [0.17, 0.272, 0.222, 0.016],
      [0.225, 0.252, 0.22, 0.01],
      [0.285, 0.232, 0.215, 0.002],
      [0.345, 0.214, 0.205, -0.006],
      [0.40, 0.19, 0.184, -0.014],
      [0.448, 0.15, 0.148, -0.02],
      [0.482, 0.095, 0.096, -0.022],
      [0.502, 0.018, 0.018, -0.022]
    ], 32, 1, CREAM, (x, y, z, a) => {
      // Sculpt fluffy mascot cheek tufts on the lower sides & subtle brow fullness
      const side = Math.abs(Math.sin(a));
      const cheekBand = Math.exp(-(((y - 0.145) / 0.065) ** 2));
      const cheekFluff = side * side * cheekBand * (0.024 + 0.008 * Math.cos(a * 6));
      const browBand = Math.exp(-(((y - 0.295) / 0.042) ** 2)) * Math.max(0, Math.cos(a));
      const frontFlat = Math.max(0, Math.cos(a)) * Math.exp(-(((y - 0.24) / 0.055) ** 2));
      return [
        x + Math.sign(x) * cheekFluff,
        y,
        z + browBand * 0.016 - frontFlat * 0.008
      ];
    });

    // Sculpted protruding tapered badger snout smoothly blending into face (+Z)
    loftZ(m, [
      [0.125, 0.138, 0.095, 0.165],
      [0.18, 0.128, 0.088, 0.168],
      [0.235, 0.104, 0.074, 0.174],
      [0.285, 0.076, 0.056, 0.18],
      [0.328, 0.052, 0.041, 0.184],
      [0.352, 0.024, 0.02, 0.186]
    ], 22, 2, CREAM, (x, y, z, a) => {
      // Slight rounded upper muzzle bridge & plump muzzle pads on the sides
      const pad = Math.exp(-(((z - 0.26) / 0.05) ** 2)) * Math.max(0, -Math.sin(a)) * Math.abs(Math.cos(a));
      return [x * (1 + pad * 0.08), y - pad * 0.008, z];
    });

    // Glossy black badger nose button at snout tip
    m.oval(0, 0.194, 0.356, 0.046, 0.032, 0.030, JET, 16, 10, 3);

    // Cheerful confident UW Bucky mascot grin (curved upward happy smile with bright teeth & rosy tongue)
    // Lower chin/jaw cushion
    m.oval(0, 0.082, 0.200, 0.095, 0.048, 0.080, CREAM, 16, 8, 2);
    // Happy curved open grin cavity + cheerful upturned smile corners
    m.oval(0, 0.118, 0.244, 0.072, 0.025, 0.036, JET, 14, 8, 5);
    for (const s of [-1, 1]) {
      // Smiling lip corners sweeping up into the cheeks!
      addCapsule(m, [s * 0.048, 0.122, 0.264], [s * 0.094, 0.146, 0.236], 0.014, 0.009, JET, 5, 7);
    }
    // Bright cheerful upper grin teeth bar cleanly visible inside the smile
    m.oval(0, 0.128, 0.262, 0.056, 0.010, 0.020, CREAM, 12, 6, 5);
    // Friendly rosy tongue peek at bottom center of grin
    m.oval(0, 0.106, 0.264, 0.034, 0.011, 0.018, TONGUE, 10, 6, 5);

    // Expressive gleaming mascot eyes & proud, playful angled badger brows
    for (const s of [-1, 1]) {
      // Eye white/iris orb slightly proud of eye socket
      m.oval(s * 0.084, 0.258, 0.206, 0.039, 0.045, 0.026, CREAM, 16, 10, 4);
      // Confident yet cheerful mascot brow (raised inner corner so he looks spirited & welcoming!)
      addCapsule(
        m,
        [s * 0.036, 0.312, 0.222],
        [s * 0.130, 0.326, 0.186],
        0.019, 0.021, JET, 6, 8
      );
      // Rounded plush badger ears with dark exterior, cream-white tip rim, and dark inner scoop
      // Outer ear cushion
      m.oval(s * 0.175, 0.445, -0.024, 0.068, 0.074, 0.036, DARK_FUR, 16, 10, 6);
      // White plush ear rim/tip
      m.oval(s * 0.186, 0.464, -0.026, 0.062, 0.058, 0.026, CREAM, 14, 8, 6);
      // Soft inner ear hollow facing forward
      m.oval(s * 0.172, 0.444, 0.002, 0.042, 0.046, 0.016, EAR_INNER, 12, 6, 6);
    }
  });

  // 3. TAIL: Cute Bushy Badger Tail (charcoal base -> fluffy white tip)
  addPart(m, joints, 'tail', () => {
    loftZ(m, [
      [0.02, 0.048, 0.046, 0.0],
      [-0.04, 0.072, 0.068, -0.01],
      [-0.12, 0.088, 0.084, -0.025],
      [-0.20, 0.076, 0.072, -0.035],
      [-0.265, 0.044, 0.042, -0.032],
      [-0.295, 0.012, 0.012, -0.026]
    ], 14, 12, DARK_FUR);
  });

  // 4-9. ARMS & ARTICULATED PLUSH BADGER PAWS (Left = +1, Right = -1)
  for (const [side, upper, fore, paw] of [
    [1, 'lUpperArm', 'lForearm', 'lPaw'],
    [-1, 'rUpperArm', 'rForearm', 'rPaw']
  ]) {
    // Upper arm striped sleeve (extends along -Y from shoulder 0 to elbow -0.26)
    addPart(m, joints, upper, () => {
      // Smooth rounded raglan shoulder cap overlapping cleanly into torso
      m.oval(0, -0.005, 0, 0.096, 0.098, 0.096, CARDINAL, 12, 7, 7);
      loftY(m, [
        [-0.275, 0.068, 0.068],
        [-0.24, 0.074, 0.074],
        [-0.14, 0.084, 0.084],
        [-0.04, 0.092, 0.092],
        [0.01, 0.078, 0.078]
      ], 14, 7, CREAM);
      // Rounded elbow cap
      m.oval(0, -0.255, 0, 0.074, 0.074, 0.074, CARDINAL, 10, 6, 7);
    });

    // Forearm striped sleeve + red ribbed wrist cuff (extends along -Y from 0 to -0.24)
    addPart(m, joints, fore, () => {
      loftY(m, [
        [-0.245, 0.056, 0.056],
        [-0.215, 0.064, 0.064],
        [-0.195, 0.068, 0.068],
        [-0.11, 0.072, 0.072],
        [-0.02, 0.074, 0.074],
        [0.015, 0.068, 0.068]
      ], 14, 7, CREAM);
    });

    // Plush Articulated Badger Paw (with sculpted palm, thumb, and 4 fanned fingers!)
    // Local space: wrist at y=0, fingers extend toward -Y, palm faces +Z, thumb is toward -side*X (medial!)
    addPart(m, joints, paw, () => {
      // Plush wrist/palm cushion
      m.oval(0, -0.052, 0.0, 0.068, 0.066, 0.042, DARK_FUR, 12, 7, 8);
      // Four sculpted plush badger fingers fanned gently across the palm
      // Encode finger spread & curl subtly via local Y < -0.085 in vertex shader!
      const fingers = [
        [-0.044, -0.095, -0.056, -0.175, 0.020],
        [-0.015, -0.102, -0.020, -0.192, 0.021],
        [0.016, -0.102, 0.022, -0.190, 0.021],
        [0.045, -0.094, 0.058, -0.170, 0.019]
      ];
      for (const [x0, y0, x1, y1, rad] of fingers) {
        addCapsule(m, [side * x0, y0, 0.004], [side * x1, y1, 0.008], rad, rad * 0.82, DARK_FUR, 8, 7);
      }
      // Prominent sculpted plush THUMB (anatomical position: lateral +side*X when fingers point -Y & palm faces +Z,
      // so when paws lift up palm-forward in the Wisconsin "W" pose, both thumbs meet cleanly at x=0!)
      addCapsule(
        m,
        [side * 0.048, -0.044, 0.012],
        [side * 0.118, -0.082, 0.018],
        0.024, 0.020, DARK_FUR, 8, 7
      );
    });
  }

  // 10-15. LEGS, SHORTS, CREW SOCKS & MASCOT SNEAKERS (Left = +1, Right = -1)
  for (const [side, thigh, shin, foot] of [
    [1, 'lThigh', 'lShin', 'lFoot'],
    [-1, 'rThigh', 'rShin', 'rFoot']
  ]) {
    // Thigh: dark charcoal athletic shorts upper + dark plush leg lower
    addPart(m, joints, thigh, () => {
      m.oval(0, 0, 0, 0.108, 0.104, 0.108, SHORTS, 10, 6, 9);
      loftY(m, [
        [-0.335, 0.080, 0.080],
        [-0.275, 0.092, 0.092],
        [-0.24, 0.106, 0.106],
        [-0.14, 0.112, 0.112],
        [-0.03, 0.112, 0.112],
        [0.02, 0.102, 0.102]
      ], 14, 9, SHORTS);
      m.oval(0, -0.32, 0, 0.082, 0.082, 0.082, DARK_FUR, 10, 6, 9);
    });

    // Shin: plush leg fur transitioning into cream-white varsity crew sock with twin red stripes
    addPart(m, joints, shin, () => {
      loftY(m, [
        [-0.285, 0.064, 0.066],
        [-0.21, 0.070, 0.072],
        [-0.13, 0.078, 0.080],
        [-0.04, 0.082, 0.082],
        [0.02, 0.076, 0.076]
      ], 14, 10, CREAM);
    });

    // Foot: Oversized Rounded Red & White Collegiate Mascot Sneaker (sole sits cleanly at y = -0.12)
    addPart(m, joints, foot, () => {
      // Ankle collar
      m.oval(0, -0.015, 0.0, 0.074, 0.048, 0.082, CARDINAL, 10, 5, 11);
      // Sculpted rounded athletic sneaker body extending from heel (z=-0.095) to rounded toe cap (z=+0.225)
      loftZ(m, [
        [-0.095, 0.048, 0.036, -0.068],
        [-0.068, 0.082, 0.056, -0.062],
        [-0.015, 0.092, 0.060, -0.060],
        [0.055, 0.095, 0.058, -0.062],
        [0.125, 0.096, 0.052, -0.068],
        [0.185, 0.084, 0.042, -0.076],
        [0.222, 0.048, 0.026, -0.086],
        [0.236, 0.016, 0.010, -0.092]
      ], 16, 11, CARDINAL, (x, y, z) => {
        // Flatten sneaker bottom cleanly at y = -0.120 so both soles plant solidly on Bascom Hill!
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
  // Subtle paw finger articulation (curl into fist for flex, fan wide for Wisconsin "W" & high-five!)
  if ((j == 6 || j == 9) && p.y < -0.08) {
    float s = j == 6 ? 1.0 : -1.0;
    float f = smoothstep(-0.08, -0.185, p.y);
    // Curl fingers forward (+Z) and up (+Y) for a proud mascot fist
    float curl = emote.z * f;
    p.z += curl * 0.058;
    p.y += curl * 0.048;
    // Fan fingers slightly outward for big waves; keep crisp blade silhouette for W pose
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

// Analytical Wisconsin collegiate "W" crest SDF in normalized chest coordinates.
float sdWisconsinW(vec2 p) {
  // Bold varsity Motion-W-inspired symmetric W with crisp stroke weight
  vec2 q = vec2(abs(p.x), p.y);
  // Outer downstroke from top-outer (0.72, 0.44) to bottom-valley (0.36, -0.44)
  float d1 = sdSeg(q, vec2(0.72, 0.44), vec2(0.36, -0.44));
  // Inner upstroke from bottom-valley (0.36, -0.44) to center apex (0.0, 0.24)
  float d2 = sdSeg(q, vec2(0.36, -0.44), vec2(0.0, 0.24));
  // Crisp collegiate top serif bar
  float d3 = sdSeg(q, vec2(0.56, 0.45), vec2(0.84, 0.45));
  return min(min(d1, d2), d3);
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
  float rough = 0.78;
  float gloss = 0.28;
  float ao = 1.0;
  float fuzz = 0.14;

  vec3 CARDINAL = vec3(0.78, 0.035, 0.055);
  vec3 CREAM = vec3(0.955, 0.935, 0.885);
  vec3 CHARCOAL = vec3(0.085, 0.088, 0.102);
  vec3 MID_CHARCOAL = vec3(0.14, 0.145, 0.16);

  vec2 furUV = vec2(p.x + p.z * 0.61, p.y - p.z * 0.37);
  float noiseLo = tex(31.0, furUV * 4.2).r - 0.5;
  float noiseHi = tex(31.0, furUV * 19.0).g - 0.5;

  if (id == 1.0) {
    // BADGER HEAD: Crisp white forehead blaze, sweeping charcoal-black eye-mask stripes,
    // fluffy cream-white cheeks, dark charcoal nape/back!
    float ax = abs(p.x);
    float y = p.y;
    float z = p.z;
    float furEdge = 0.008 * noiseLo + 0.004 * noiseHi;

    // Central white blaze narrows cleanly between eyes and sweeps up over the crown
    float blazeHalf = mix(0.044, 0.064, smoothstep(0.18, 0.40, y)) * (1.0 - 0.45 * smoothstep(0.38, 0.50, y));
    // Sweeping dark eye-mask stripe on each side: starts around ax=0.044..0.155 at eye level
    // and widens slightly backward toward the ears & upper skull
    float maskOuter = mix(0.156, 0.215, smoothstep(0.18, 0.36, y)) - 0.04 * smoothstep(0.08, 0.22, z);
    float maskBottom = 0.178 - 0.055 * smoothstep(0.05, 0.20, ax) - 0.04 * smoothstep(0.04, -0.10, z);

    float inStripe = smoothstep(blazeHalf - 0.012, blazeHalf + 0.012, ax + furEdge)
                   * (1.0 - smoothstep(maskOuter - 0.016, maskOuter + 0.016, ax - furEdge))
                   * smoothstep(maskBottom - 0.018, maskBottom + 0.018, y + furEdge);

    // Back of head / nape is charcoal-black (smoothly wrapping behind the white cheeks)
    float backMask = smoothstep(-0.02, -0.11, z + furEdge * 1.4)
                   * smoothstep(0.08, 0.19, y);
    // Keep the white central blaze running cleanly over the top crown!
    float crownBlaze = (1.0 - smoothstep(blazeHalf - 0.012, blazeHalf + 0.012, ax + furEdge))
                     * smoothstep(-0.14, 0.02, z) * smoothstep(0.16, 0.24, y);

    float darkMask = clamp(max(inStripe, backMask) * (1.0 - crownBlaze), 0.0, 1.0);
    base = mix(CREAM, CHARCOAL, darkMask);

    // Subtle soft cheek warmth & under-chin AO
    ao *= 0.84 + 0.16 * smoothstep(0.01, 0.13, y);
    float furH = noiseLo * 0.45 + noiseHi * 0.55;
    n = surfaceNormal(vP, n, furH, 0.0011 * fade);
    base *= 1.0 + fade * (0.07 * noiseLo + 0.06 * noiseHi);
    rough = 0.84;
    gloss = 0.18;
    fuzz = mix(0.24, 0.14, darkMask);
  } else if (id == 2.0) {
    // BADGER SNOUT: Cream-white muzzle with subtle dark nasal bridge feathering on top-sides
    float ax = abs(p.x);
    float bridgeDark = smoothstep(0.195, 0.232, p.y) * smoothstep(0.032, 0.068, ax) * (1.0 - smoothstep(0.24, 0.31, p.z));
    base = mix(CREAM, CHARCOAL, bridgeDark * 0.75);
    ao *= 0.88 + 0.12 * smoothstep(0.08, 0.18, p.y);
    n = surfaceNormal(vP, n, noiseLo * 0.4 + noiseHi * 0.5, 0.0007 * fade);
    rough = 0.80;
    gloss = 0.22;
    fuzz = 0.18;
  } else if (id == 3.0) {
    // GLOSSY BLACK BADGER NOSE
    base = vec3(0.055, 0.052, 0.058);
    // Subtle nostril dimples
    vec2 nos = vec2(abs(p.x) - 0.017, p.y - 0.190);
    float nostril = 1.0 - smoothstep(0.005, 0.011, length(nos));
    ao *= 1.0 - 0.55 * nostril * smoothstep(0.35, 0.38, p.z);
    rough = 0.24;
    gloss = 0.92;
    fuzz = 0.02;
  } else if (id == 4.0) {
    // EXPRESSIVE MASCOT EYES (glossy sclera, rich chestnut/black pupil, twin catchlights, blink!)
    vec2 center = vec2(sign(p.x) * 0.084, 0.258);
    vec2 q = (p.xy - center) / vec2(0.036, 0.042);
    // Eyelid blink curtain drops smoothly from top when emote.x > 0
    float lid = smoothstep(0.85 - emote.x * 1.9, 0.98 - emote.x * 1.9, q.y);
    float r = length(q * vec2(1.05, 0.92) - vec2(0.0, -0.04));
    float fw = max(0.03, fwidth(r));
    float iris = 1.0 - smoothstep(0.58 - fw, 0.64 + fw, r);
    float pupil = 1.0 - smoothstep(0.36 - fw, 0.42 + fw, r);
    vec3 irisCol = mix(vec3(0.24, 0.12, 0.06), vec3(0.03, 0.025, 0.03), pupil);
    vec3 eyeCol = mix(vec3(0.97, 0.96, 0.94), irisCol, iris);
    // Bright cheerful catchlight spark!
    float spark1 = 1.0 - smoothstep(0.07, 0.15, length(q - vec2(0.18, 0.24)));
    float spark2 = 1.0 - smoothstep(0.04, 0.10, length(q - vec2(-0.16, -0.14)));
    eyeCol = mix(eyeCol, vec3(1.0), clamp(spark1 * 0.95 + spark2 * 0.45, 0.0, 1.0) * (1.0 - lid));
    // Dark outline around eye rim for unmistakable collegiate mascot contrast
    float rim = smoothstep(0.86, 0.98, length(q));
    eyeCol = mix(eyeCol, CHARCOAL, max(rim * 0.65, lid));
    base = eyeCol;
    rough = mix(0.21, 0.80, lid);
    gloss = mix(0.95, 0.18, lid);
    fuzz = mix(0.0, 0.16, lid);
  } else if (id == 5.0) {
    // MOUTH / TEETH / TONGUE
    rough = 0.45;
    gloss = 0.48;
    fuzz = 0.02;
  } else if (id == 6.0) {
    // PLUSH BROWS & EARS
    n = surfaceNormal(vP, n, noiseLo * 0.5 + noiseHi * 0.5, 0.0009 * fade);
    base *= 1.0 + fade * 0.07 * noiseLo;
    rough = 0.84;
    gloss = 0.16;
    fuzz = 0.20;
  } else if (id == 7.0) {
    // ICONIC CARDINAL RED & CREAM-WHITE STRIPED COLLEGIATE TURTLENECK SWEATER!
    float y = p.y;
    bool isTorso = bone < 1.5;
    bool isFore = bone == 5.0 || bone == 8.0;

    // Horizontal varsity stripes (~7.5 cm each)
    float stripeCoord = isTorso ? (y - 0.045) / 0.076 : (isFore ? (-y + 0.03) / 0.072 : (-y - 0.02) / 0.072);
    float band = fract(stripeCoord * 0.5);
    float fw = max(0.006, fwidth(stripeCoord) * 0.5);
    float whiteStripe = smoothstep(0.5 - fw, 0.5 + fw, band) * (1.0 - smoothstep(1.0 - fw, 1.0, band));
    // Solid cardinal red at turtleneck collar, bottom hem, raglan shoulder cap, and wrist cuffs!
    bool isUpperArm = bone == 4.0 || bone == 7.0;
    bool isRib = (isTorso && (y > 0.485 || y < 0.045)) || (isFore && y < -0.195) || (isUpperArm && y > -0.045);
    base = isRib ? CARDINAL : mix(CARDINAL, CREAM, whiteStripe);

    // Subtle varsity knit ribbing texture
    float knitFreq = isRib ? 72.0 : 48.0;
    float rib = sin(vUv.x * 6.283185 * knitFreq + noiseLo * 1.5) * (1.0 - smoothstep(1.2, 3.2, fwidth(vUv.x * knitFreq * 6.283)));
    float knitH = rib * (isRib ? 0.55 : 0.28) + noiseHi * 0.45 + noiseLo * 0.25;
    n = surfaceNormal(vP, n, knitH, 0.0010 * fade);
    base *= 1.0 + fade * (0.045 * rib + 0.055 * noiseHi);

    // Classic Wisconsin "W" Varsity Crest Patch on the front chest!
    if (isTorso && p.z > 0.12) {
      vec2 cp = (p.xy - vec2(0.0, 0.305)) / vec2(0.115, 0.105);
      if (abs(cp.x) < 1.1 && abs(cp.y) < 0.85) {
        float wDist = sdWisconsinW(cp);
        float wFw = max(0.018, fwidth(wDist));
        // Thick embroidered white varsity border + bold cardinal red W core + subtle dark edge stitch
        float outline = 1.0 - smoothstep(0.20 - wFw, 0.23 + wFw, wDist);
        float border = 1.0 - smoothstep(0.175 - wFw, 0.20 + wFw, wDist);
        float fill = 1.0 - smoothstep(0.105 - wFw, 0.13 + wFw, wDist);
        base = mix(base, vec3(0.22, 0.04, 0.05), outline * 0.65);
        base = mix(base, CREAM, border);
        base = mix(base, CARDINAL * 1.06, fill);
      }
    }
    if (isTorso) {
      // Soft ambient occlusion under turtleneck chin and arms
      ao *= 0.88 + 0.12 * smoothstep(0.55, 0.46, y);
    }
    rough = 0.84;
    gloss = 0.18;
    fuzz = 0.20;
  } else if (id == 8.0) {
    // PLUSH BADGER PAWS (charcoal fur, cream back stripe, darker palm pad, ivory nail tips)
    float backStripe = (1.0 - smoothstep(0.024, 0.042, abs(p.x))) * smoothstep(0.005, -0.022, p.z) * smoothstep(-0.14, -0.02, p.y);
    float tipClaw = smoothstep(-0.168, -0.188, p.y);
    base = mix(CHARCOAL, CREAM, clamp(backStripe * 0.9 + tipClaw * 0.85, 0.0, 1.0));
    // Soft charcoal paw pad on front palm (+Z)
    float pad = (1.0 - smoothstep(0.028, 0.048, length(p.xy - vec2(0.0, -0.058)))) * smoothstep(0.015, 0.036, p.z);
    base = mix(base, vec3(0.17, 0.14, 0.14), pad * 0.7);
    n = surfaceNormal(vP, n, noiseLo * 0.4 + noiseHi * 0.5, 0.0009 * fade);
    rough = mix(0.84, 0.35, tipClaw);
    gloss = mix(0.18, 0.65, tipClaw);
    fuzz = mix(0.20, 0.04, tipClaw);
  } else if (id == 9.0) {
    // ATHLETIC SHORTS & UPPER LEG FUR
    bool isThigh = bone == 10.0 || bone == 13.0;
    base = MID_CHARCOAL;
    if (isThigh) {
      float side = bone == 10.0 ? 1.0 : -1.0;
      float inShorts = smoothstep(-0.265, -0.245, p.y);
      // Cardinal red & white varsity trim stripe down outer side of shorts!
      float outer = smoothstep(0.06, 0.095, p.x * side);
      float redBand = (1.0 - smoothstep(0.022, 0.034, abs(p.z))) * outer * inShorts;
      float whiteTrim = (1.0 - smoothstep(0.032, 0.042, abs(p.z))) * outer * inShorts * (1.0 - redBand);
      base = mix(CHARCOAL, MID_CHARCOAL, inShorts);
      base = mix(base, CREAM, whiteTrim * 0.85);
      base = mix(base, CARDINAL, redBand);
      // Subtle crease shadow under shorts hem
      ao *= 0.86 + 0.14 * smoothstep(-0.275, -0.22, p.y);
    }
    n = surfaceNormal(vP, n, noiseHi * 0.5 + noiseLo * 0.3, 0.0007 * fade);
    rough = 0.80;
    gloss = 0.22;
    fuzz = 0.12;
  } else if (id == 10.0) {
    // LOWER LEG FUR -> CREAM-WHITE ATHLETIC CREW SOCK WITH TWIN CARDINAL STRIPES
    float inSock = smoothstep(-0.075, -0.095, p.y);
    float s1 = 1.0 - smoothstep(0.008, 0.015, abs(p.y + 0.118));
    float s2 = 1.0 - smoothstep(0.008, 0.015, abs(p.y + 0.152));
    vec3 sockCol = mix(CREAM, CARDINAL, clamp(s1 + s2, 0.0, 1.0));
    base = mix(CHARCOAL, sockCol, inSock);
    float rib = sin(vUv.x * 6.283185 * 36.0) * 0.35;
    n = surfaceNormal(vP, n, rib * inSock + noiseHi * 0.4, 0.0008 * fade);
    rough = 0.84;
    gloss = 0.18;
    fuzz = 0.16;
  } else if (id == 11.0) {
    // COLLEGIATE RED & WHITE MASCOT SNEAKERS
    float sole = 1.0 - smoothstep(-0.096, -0.088, p.y);
    float tread = 1.0 - smoothstep(-0.116, -0.111, p.y);
    float toeCap = smoothstep(0.145, 0.162, p.z) * (1.0 - smoothstep(-0.036, -0.022, p.y));
    // Crisp white varsity swoosh/chevron stripe on sneaker sides + white laces on top instep
    float sideStripe = (1.0 - smoothstep(0.011, 0.019, abs((p.y + 0.068) - (p.z - 0.04) * 0.16)))
                     * smoothstep(0.065, 0.082, abs(p.x)) * smoothstep(-0.03, 0.12, p.z) * (1.0 - sole);
    float laces = (1.0 - smoothstep(0.030, 0.042, abs(p.x)))
                * smoothstep(0.00, 0.02, p.z) * (1.0 - smoothstep(0.12, 0.14, p.z))
                * smoothstep(-0.028, -0.010, p.y);
    float laceBar = 0.5 + 0.5 * sin(p.z * 165.0);
    base = CARDINAL;
    base = mix(base, CREAM, clamp(sole + toeCap + sideStripe, 0.0, 1.0));
    base = mix(base, CREAM, laces * smoothstep(0.25, 0.65, laceBar) * 0.92);
    // Subtle red piping pinstripe along white midsole
    float foxing = 1.0 - smoothstep(0.0025, 0.0055, abs(p.y + 0.097));
    base = mix(base, CARDINAL, foxing * 0.75);
    base = mix(base, vec3(0.14, 0.13, 0.14), tread);
    rough = mix(0.55, 0.42, clamp(sole + toeCap, 0.0, 1.0));
    gloss = mix(0.38, 0.55, clamp(sole + toeCap, 0.0, 1.0));
    fuzz = 0.04;
  } else if (id == 12.0) {
    // BUSHY BADGER TAIL (charcoal base -> fluffy cream-white tip)
    float tip = smoothstep(-0.15, -0.25, p.z + noiseLo * 0.03);
    base = mix(CHARCOAL, CREAM, tip);
    n = surfaceNormal(vP, n, noiseLo * 0.5 + noiseHi * 0.5, 0.0012 * fade);
    rough = 0.86;
    gloss = 0.14;
    fuzz = 0.25;
  }

  float sh = visibility(vP, n);
  vec3 col = daylight(base, n, vP, sh, rough, ao, gloss);
  float fres = pow(1.0 - clamp(dot(view, n), 0.0, 1.0), 3.0);
  // Soft plush velvet/wool rim sheen (dims naturally at night)
  col += fuzz * fres * mix(vec3(0.92, 0.94, 0.98), vec3(1.0, 0.90, 0.78), lowSun())
       * (0.28 + 0.48 * sh) * (1.0 - 0.65 * climate.y);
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
    buckyShadow: {value: new T.Vector4(0.55, 0.55, 0.48, 0.0)} // rx, rz, alpha, stretch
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
