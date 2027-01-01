#!/usr/bin/env python3
"""Build Madverse movie-quality Hero Avatar GLB pair using Blender 4.3.2 + MPFB2 (CC0).

Generates:
  - public/art/hero-avatars/hero-f.glb  (UW-Madison female student: Badger Cardinal crewneck + indigo denim + sneakers)
  - public/art/hero-avatars/hero-m.glb  (UW-Madison male student: Campus Charcoal 4-pocket jacket + Cardinal tee + denim + sneakers)

Each GLB is a spec-compliant glTF 2.0 binary with:
  - Embedded EXT_texture_webp PBR atlases (2048x2048 RGBA albedo/alpha + 1024x1024 RGBA tangent-normal/roughness/AO)
  - 15-bone Madverse-compatible skeleton (joints metadata in extras.madverse + standard glTF skin/nodes)
  - Clean vertex streams: POSITION, NORMAL, TEXCOORD_0, JOINTS_0, WEIGHTS_0, _REGION, _MIMIC
  - Zero occluded skin poke-through, crisp alpha-masked hair cards/brows/lashes, single-shell sculpted eyeballs.

Usage:
  BLENDER_USER_CONFIG=/tmp/hero-avatar-cache/blender_cfg \\
  BLENDER_USER_DATAFILES=/tmp/hero-avatar-cache/blender_data \\
  BLENDER_USER_EXTENSIONS=/tmp/hero-avatar-cache/blender_ext \\
  BLENDER_USER_SCRIPTS=/tmp/hero-avatar-cache/blender_scripts \\
  /tmp/blender-setup/Blender.app/Contents/MacOS/Blender -b --python-exit-code 1 -P scripts/build-hero-avatars.py
"""
import bpy
import addon_utils
import bmesh
from mathutils import Matrix, Vector
import numpy as np
from collections import defaultdict
from pathlib import Path
import json
import math
import os
import struct
import subprocess
import tempfile

addon_utils.enable("bl_ext.user_default.mpfb", default_set=True)
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

ROOT = Path(__file__).resolve().parent.parent
MH_DATA = Path(os.environ.get("MPFB_MH_DATA", "/tmp/hero-avatar-cache/mh_data"))
OUT_DIR = ROOT / "public" / "art" / "hero-avatars"
DEBUG_DIR = Path("/tmp/hero-avatar-cache/hero_debug")
OUT_DIR.mkdir(parents=True, exist_ok=True)
DEBUG_DIR.mkdir(parents=True, exist_ok=True)

# Coordinate conversion: MakeHuman/Blender (-Y forward, +Z up, +X left) -> Madverse (+Z forward, +Y up, +X left)
CONV = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
NMAT = CONV.to_3x3().inverted().transposed()

# 15-bone Madverse visitor rig channels
JOINT_NAMES = [
    "Pelvis", "Chest", "Head",
    "R Thigh", "R Calf", "R Foot", "R UpperArm", "R Forearm",
    "L Thigh", "L Calf", "L Foot", "L UpperArm", "L Forearm",
    "R Hand", "L Hand",
]


def clear_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m, do_unlink=True)
    for a in list(bpy.data.armatures):
        bpy.data.armatures.remove(a, do_unlink=True)
    for img in list(bpy.data.images):
        bpy.data.images.remove(img, do_unlink=True)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat, do_unlink=True)


def mpfb_bone_channel(name: str) -> int:
    """Map any MPFB2 default-rig bone name to Madverse's 15-bone channel (0..14)."""
    if name in ("root", "pelvis.L", "pelvis.R"):
        return 0
    if name.startswith(("spine", "breast", "clavicle", "shoulder", "neck")):
        return 1
    if name.endswith(".R"):
        base = name[:-2]
        if base.startswith("upperleg"):
            return 3
        if base.startswith("lowerleg"):
            return 4
        if base.startswith(("foot", "toe")):
            return 5
        if base.startswith("upperarm"):
            return 6
        if base.startswith("lowerarm"):
            return 7
        if base.startswith(("wrist", "metacarpal", "finger")):
            return 13
        return 2
    if name.endswith(".L"):
        base = name[:-2]
        if base.startswith("upperleg"):
            return 8
        if base.startswith("lowerleg"):
            return 9
        if base.startswith(("foot", "toe")):
            return 10
        if base.startswith("upperarm"):
            return 11
        if base.startswith("lowerarm"):
            return 12
        if base.startswith(("wrist", "metacarpal", "finger")):
            return 14
        return 2
    return 2  # head, jaw, eyes, tongue, facial muscles


def mpfb_expression_channel(name: str, lower: bool):
    """Map MPFB2 facial muscle bones to Madverse's 4-channel mimic weights."""
    if lower:
        if name.startswith(("oris03", "oris04", "risorius")):
            return (0, 0.75)  # mouth corner smile
        if name.startswith(("oris05", "oris06", "oris07", "levator06")):
            return (1, 0.65)  # upper lip
        if name.startswith(("jaw", "oris01", "oris02", "special04", "tongue")):
            return (2, 0.65)  # jaw / lower lip
        if name.startswith(("levator02", "levator03", "levator04", "levator05", "temporalis02")):
            return (3, 0.65)  # cheek lift
    else:
        if name.startswith("orbicularis03"):
            return (0, 0.50)  # upper lid blink (scaled for natural open rest pose)
        if name.startswith("orbicularis04"):
            return (1, 0.35)  # lower lid blink
        if name.startswith(("oculi01", "oculi02", "special03", "special06")):
            return (3, 0.55)  # brow raise/furrow
    return None


# ---------------------------------------------------------------------------
# Fast numpy image loading / resizing / procedural campus artwork
# ---------------------------------------------------------------------------

def load_rgba(path: Path) -> np.ndarray:
    """Load an image via Blender as float32 (H, W, 4) in [0, 1], row 0 = TOP."""
    img = bpy.data.images.load(str(path), check_existing=False)
    w, h = img.size
    arr = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(arr)
    bpy.data.images.remove(img)
    arr = arr.reshape((h, w, 4))
    # Blender stores bottom-to-top; flip vertically so row 0 is TOP
    return arr[::-1].copy()


def resize_rgba(arr: np.ndarray, out_h: int, out_w: int) -> np.ndarray:
    """Bilinear resize float32 (H, W, 4) -> (out_h, out_w, 4)."""
    h, w, c = arr.shape
    if h == out_h and w == out_w:
        return arr.copy()
    ys = (np.arange(out_h, dtype=np.float32) + 0.5) * (h / out_h) - 0.5
    xs = (np.arange(out_w, dtype=np.float32) + 0.5) * (w / out_w) - 0.5
    y0 = np.clip(np.floor(ys).astype(np.int32), 0, h - 1)
    x0 = np.clip(np.floor(xs).astype(np.int32), 0, w - 1)
    y1 = np.clip(y0 + 1, 0, h - 1)
    x1 = np.clip(x0 + 1, 0, w - 1)
    fy = (ys - y0)[:, None, None]
    fx = (xs - x0)[None, :, None]
    top = arr[y0][:, x0] * (1.0 - fx) + arr[y0][:, x1] * fx
    bot = arr[y1][:, x0] * (1.0 - fx) + arr[y1][:, x1] * fx
    return top * (1.0 - fy) + bot * fy


def crop_uv(arr: np.ndarray, u0: float, u1: float, v0: float, v1: float) -> np.ndarray:
    """Crop in GL/Blender UV coords (v=0 bottom, v=1 top) from top-down array."""
    h, w, _ = arr.shape
    c0 = max(0, min(w - 1, int(round(u0 * w))))
    c1 = max(c0 + 1, min(w, int(round(u1 * w))))
    r0 = max(0, min(h - 1, int(round((1.0 - v1) * h))))
    r1 = max(r0 + 1, min(h, int(round((1.0 - v0) * h))))
    return arr[r0:r1, c0:c1].copy()


def paste_uv(canvas: np.ndarray, patch: np.ndarray, u0: float, u1: float, v0: float, v1: float, bleed: int = 3):
    """Paste patch into GL/Blender UV rect [u0,u1]x[v0,v1] with edge bleed."""
    H, W, _ = canvas.shape
    c0 = int(round(u0 * W))
    c1 = int(round(u1 * W))
    r0 = int(round((1.0 - v1) * H))
    r1 = int(round((1.0 - v0) * H))
    ph, pw = r1 - r0, c1 - c0
    resized = resize_rgba(patch, ph, pw)
    # Bleed border to prevent mipmap/bilinear seam bleeding
    for b in range(1, bleed + 1):
        if r0 - b >= 0:
            canvas[r0 - b, c0:c1] = resized[0]
        if r1 - 1 + b < H:
            canvas[r1 - 1 + b, c0:c1] = resized[-1]
        if c0 - b >= 0:
            canvas[r0:r1, c0 - b] = resized[:, 0]
        if c1 - 1 + b < W:
            canvas[r0:r1, c1 - 1 + b] = resized[:, -1]
    canvas[r0:r1, c0:c1] = resized


def save_webp(arr: np.ndarray, out_webp: Path, quality: int = 86, lossless: bool = False):
    """Save top-down float32 (H, W, 4) array to WebP via Blender PNG -> cwebp."""
    H, W, _ = arr.shape
    # Flip back to Blender bottom-to-top
    flipped = np.clip(arr[::-1], 0.0, 1.0).astype(np.float32)
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tf:
        tmp_png = Path(tf.name)
    try:
        img = bpy.data.images.new("_tmp_export", width=W, height=H, alpha=True)
        img.file_format = "PNG"
        img.pixels.foreach_set(flipped.ravel())
        img.filepath_raw = str(tmp_png)
        img.save()
        bpy.data.images.remove(img)
        cmd = ["cwebp", "-quiet", "-alpha_q", "92"]
        if lossless:
            cmd += ["-lossless"]
        else:
            cmd += ["-q", str(quality), "-m", "5"]
        cmd += [str(tmp_png), "-o", str(out_webp)]
        subprocess.run(cmd, check=True)
    finally:
        if tmp_png.exists():
            tmp_png.unlink()


def draw_motion_w(canvas: np.ndarray, cx: int, cy: int, w: int, h: int, color_rgb, shadow_rgb=None):
    """Draw a crisp stylized Wisconsin varsity 'W' emblem on top-down canvas."""
    H, W, _ = canvas.shape
    y0, y1 = max(0, cy - h // 2 - 4), min(H, cy + h // 2 + 4)
    x0, x1 = max(0, cx - w // 2 - 4), min(W, cx + w // 2 + 4)
    yy, xx = np.mgrid[y0:y1, x0:x1]
    nx = (xx - cx) / max(1.0, w * 0.5)
    ny = (yy - cy) / max(1.0, h * 0.5)  # -1 top, +1 bottom

    # Segment distance helper in normalized [-1, 1] coords
    def seg_dist(ax, ay, bx, by):
        dx, dy = bx - ax, by - ay
        l2 = dx * dx + dy * dy
        t = np.clip(((nx - ax) * dx + (ny - ay) * dy) / max(1e-6, l2), 0.0, 1.0)
        return np.hypot(nx - (ax + t * dx), ny - (ay + t * dy))

    # Bold athletic W strokes (slight italic forward slant)
    segs = [
        (-0.82, -0.78, -0.46, 0.78),
        (-0.46, 0.78, 0.00, -0.18),
        (0.00, -0.18, 0.46, 0.78),
        (0.46, 0.78, 0.82, -0.78),
        # Top varsity serifs
        (-0.96, -0.78, -0.66, -0.78),
        (0.66, -0.78, 0.96, -0.78),
    ]
    d = np.full_like(nx, 10.0, dtype=np.float32)
    for ax, ay, bx, by in segs:
        d = np.minimum(d, seg_dist(ax, ay, bx, by))

    stroke = 0.165
    aa = 2.0 / max(1.0, min(w, h))
    mask = np.clip((stroke - d) / max(0.015, aa), 0.0, 1.0)
    if shadow_rgb is not None:
        outline = np.clip((stroke + 0.08 - d) / max(0.015, aa), 0.0, 1.0) * (1.0 - mask)
        for c in range(3):
            canvas[y0:y1, x0:x1, c] = canvas[y0:y1, x0:x1, c] * (1.0 - outline * 0.7) + shadow_rgb[c] * (outline * 0.7)
    for c in range(3):
        canvas[y0:y1, x0:x1, c] = canvas[y0:y1, x0:x1, c] * (1.0 - mask) + color_rgb[c] * mask


# Crisp 5x7 bitmap font for "WISCONSIN" varsity chest arch
FONT_5X7 = {
    "W": ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
    "I": ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    "C": ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
    "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
}


def draw_arched_text(canvas: np.ndarray, text: str, cx: int, cy: int, total_w: int, char_h: int, color_rgb):
    """Draw clean antialiased varsity arched lettering on top-down canvas."""
    n = len(text)
    step = total_w / max(1, n)
    cw = max(5, int(step * 0.76))
    H, W, _ = canvas.shape
    for idx, ch in enumerate(text):
        glyph = FONT_5X7.get(ch)
        if not glyph:
            continue
        t = (idx - (n - 1) * 0.5) / max(1.0, (n - 1) * 0.5)
        gx = int(cx + (idx - (n - 1) * 0.5) * step)
        # Subtle varsity arch upward in the middle
        gy = int(cy + (t * t) * (char_h * 0.36))
        g_arr = np.array([[1.0 if ch_ == "1" else 0.0 for ch_ in row] for row in glyph], dtype=np.float32)
        g_rgba = np.zeros((7, 5, 4), dtype=np.float32)
        g_rgba[:, :, 0] = g_arr
        g_up = resize_rgba(g_rgba, char_h, cw)[:, :, 0]
        # Crisp smooth threshold for clean varsity screenprint edges
        mask = np.clip((g_up - 0.38) / 0.24, 0.0, 1.0) * 0.94
        x0 = gx - cw // 2
        y0 = gy - char_h // 2
        x1, y1 = x0 + cw, y0 + char_h
        sx0, sy0 = max(0, x0), max(0, y0)
        sx1, sy1 = min(W, x1), min(H, y1)
        if sx1 <= sx0 or sy1 <= sy0:
            continue
        m = mask[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0]
        for c in range(3):
            canvas[sy0:sy1, sx0:sx1, c] = canvas[sy0:sy1, sx0:sx1, c] * (1.0 - m) + color_rgb[c] * m


def make_fleece_normal(h: int, w: int, seed: int = 11, strength: float = 0.14) -> np.ndarray:
    """Generate subtle cotton-fleece micro-weave tangent normal delta (H, W, 2)."""
    rng = np.random.default_rng(seed)
    noise = rng.normal(0.0, 1.0, (h // 2, w // 2)).astype(np.float32)
    n4 = np.zeros((h // 2, w // 2, 4), dtype=np.float32)
    n4[:, :, 0] = noise
    up = resize_rgba(n4, h, w)[:, :, 0]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    weave = 0.35 * np.sin(xx * 0.85) * np.cos(yy * 0.65) + 0.65 * up
    gx = np.roll(weave, -1, axis=1) - np.roll(weave, 1, axis=1)
    gy = np.roll(weave, -1, axis=0) - np.roll(weave, 1, axis=0)
    return np.stack([gx * strength, gy * strength], axis=-1)


def make_skin_detail(h: int, w: int, seed: int = 7) -> np.ndarray:
    """Generate fine micro-pore facial skin normal (RG), roughness (B), baked AO (A)."""
    rng = np.random.default_rng(seed)
    lo = rng.normal(0.0, 1.0, (h // 2, w // 2)).astype(np.float32)
    hi = rng.normal(0.0, 1.0, (h, w)).astype(np.float32)
    b4 = np.zeros((h // 2, w // 2, 4), dtype=np.float32); b4[:, :, 0] = lo
    field = 0.40 * resize_rgba(b4, h, w)[:, :, 0] + 0.60 * hi
    gx = (np.roll(field, -1, axis=1) - np.roll(field, 1, axis=1)) * 0.022
    gy = (np.roll(field, -1, axis=0) - np.roll(field, 1, axis=0)) * 0.022
    out = np.empty((h, w, 4), dtype=np.float32)
    out[:, :, 0] = np.clip(0.5 + gx, 0.0, 1.0)
    out[:, :, 1] = np.clip(0.5 + gy, 0.0, 1.0)
    out[:, :, 2] = 0.44  # calibrated natural epidermis roughness
    out[:, :, 3] = 1.0
    return out


# ---------------------------------------------------------------------------
# Outfit texture customization (UW-Madison Badger Campus Styling)
# ---------------------------------------------------------------------------

def style_female_suit(diff: np.ndarray, norm: np.ndarray, ao: np.ndarray):
    """Turn male_casualsuit02 into a UW-Madison Badger Cardinal Red fleece crewneck + deep indigo jeans."""
    H, W, _ = diff.shape
    norm = resize_rgba(norm, H, W)
    ao = resize_rgba(ao, H, W)
    out = diff.copy()
    surf = np.empty((H, W, 4), dtype=np.float32)
    surf[:, :, 0:2] = norm[:, :, 0:2]
    surf[:, :, 2] = 0.84
    surf[:, :, 3] = ao[:, :, 0]

    # Identify top vs jeans in male_casualsuit02 UV layout:
    # Jeans occupy bottom-left & bottom-center: U in [0, 0.75], V in [0, 0.58] (rows > 0.42*H)
    yy, xx = np.mgrid[0:H, 0:W]
    u = xx / float(W)
    v = 1.0 - yy / float(H)
    is_jeans = (u < 0.728) & (v < 0.585)
    is_top = ~is_jeans

    # Recolor sweatshirt to UW-Madison Badger Cardinal Red (#9E1B32) with soft heather fleece texture
    # Completely clear the old MakeHuman chest emblem region + orange seams so zero ghost halo remains
    ao_val = ao[:, :, 0]
    lum_orig = 0.299 * diff[:, :, 0] + 0.587 * diff[:, :, 1] + 0.114 * diff[:, :, 2]
    is_orange = (diff[:, :, 0] - diff[:, :, 2]) > 0.05
    in_old_logo = ((u - 0.560) ** 2 + (v - 0.840) ** 2) < (0.095 ** 2)
    clean_shirt_pixels = lum_orig[is_top & (~is_orange) & (~in_old_logo) & (v > 0.62) & (v < 0.92)]
    base_lum = float(np.median(clean_shirt_pixels)) if clean_shirt_pixels.size else 0.305
    clean_lum = np.where(is_orange | in_old_logo, base_lum, np.clip(lum_orig, base_lum - 0.05, base_lum + 0.05))
    heather = 0.88 + 0.42 * (clean_lum - base_lum) / 0.10

    rng = np.random.default_rng(42)
    grain_s = rng.normal(0.0, 0.025, (H // 2, W // 2)).astype(np.float32)
    g4 = np.zeros((H // 2, W // 2, 4), dtype=np.float32); g4[:, :, 0] = grain_s
    grain = resize_rgba(g4, H, W)[:, :, 0]
    shade = np.clip(heather * (0.72 + 0.34 * ao_val) + grain, 0.42, 1.15)

    # Rich UW Cardinal Red base (tuned for natural sRGB albedo under daylight + golden hour)
    cardinal = np.array([0.62, 0.105, 0.145], dtype=np.float32)
    for c in range(3):
        out[:, :, c] = np.where(is_top, np.clip(cardinal[c] * shade, 0.0, 1.0), out[:, :, c])

    # Subtle cream varsity collar/hem ribbing accent (replacing dark collar band & bottom hem line)
    is_hem_band = is_top & is_orange & (v < 0.62)
    is_collar_band = is_top & (v > 0.90) & (lum_orig < 0.27)
    rib_cardinal = np.array([0.48, 0.075, 0.11], dtype=np.float32)
    cream = np.array([0.92, 0.89, 0.83], dtype=np.float32)
    for c in range(3):
        out[:, :, c] = np.where(is_collar_band, rib_cardinal[c] * (0.85 + 0.2 * ao_val), out[:, :, c])
        out[:, :, c] = np.where(is_hem_band, rib_cardinal[c] * 0.92, out[:, :, c])

    # Place crisp cream "WISCONSIN" varsity arch + Motion-W on chest front:
    # Measured chest UV: U in [0.508, 0.613], V in [0.802, 0.916] -> cx = 0.560*W, cy = (1 - 0.86)*H
    chest_cx = int(0.560 * W)
    chest_cy = int((1.0 - 0.868) * H)
    draw_arched_text(out, "WISCONSIN", chest_cx, chest_cy - int(0.022 * H), int(0.145 * W), int(0.026 * H), cream)
    draw_motion_w(out, chest_cx, chest_cy + int(0.028 * H), int(0.068 * W), int(0.044 * H), cream, shadow_rgb=(0.35, 0.04, 0.06))

    # Deepen and refine the indigo denim jeans (clean campus wash, realistic contrast)
    jeans_r = np.clip(out[:, :, 0] * 0.68, 0.0, 1.0)
    jeans_g = np.clip(out[:, :, 1] * 0.72, 0.0, 1.0)
    jeans_b = np.clip(out[:, :, 2] * 0.80, 0.0, 1.0)
    out[:, :, 0] = np.where(is_jeans, jeans_r, out[:, :, 0])
    out[:, :, 1] = np.where(is_jeans, jeans_g, out[:, :, 1])
    out[:, :, 2] = np.where(is_jeans, jeans_b, out[:, :, 2])
    out[:, :, 3] = 1.0

    # Micro-fleece normal & roughness (hoodie/crewneck 0.89, denim 0.82)
    fleece_n = make_fleece_normal(H, W, seed=17, strength=0.09)
    surf[:, :, 0] = np.clip(surf[:, :, 0] + np.where(is_top, fleece_n[:, :, 0], fleece_n[:, :, 0] * 0.5), 0.0, 1.0)
    surf[:, :, 1] = np.clip(surf[:, :, 1] + np.where(is_top, fleece_n[:, :, 1], fleece_n[:, :, 1] * 0.5), 0.0, 1.0)
    surf[:, :, 2] = np.where(is_top, 0.89, 0.82)
    surf[:, :, 3] = np.clip(0.35 + 0.65 * ao_val, 0.35, 1.0)
    return out, surf


def style_male_suit(diff: np.ndarray, norm: np.ndarray, ao: np.ndarray):
    """Turn male_casualsuit05 into a tailored Charcoal/Slate UW campus field jacket over a Badger Cardinal tee + indigo denim."""
    H, W, _ = diff.shape
    norm = resize_rgba(norm, H, W)
    ao = resize_rgba(ao, H, W)
    out = diff.copy()
    surf = np.empty((H, W, 4), dtype=np.float32)
    surf[:, :, 0:2] = norm[:, :, 0:2]
    surf[:, :, 2] = 0.85
    surf[:, :, 3] = ao[:, :, 0]

    yy, xx = np.mgrid[0:H, 0:W]
    u = xx / float(W)
    v = 1.0 - yy / float(H)
    is_jeans = (u < 0.59) & (v < 0.45)

    # Detect the red/black striped inner shirt islands in male_casualsuit05_diffuse.png:
    # They have high red-minus-green chroma or sit in the vertical collar/placket strip zones
    r, g, b = diff[:, :, 0], diff[:, :, 1], diff[:, :, 2]
    is_stripe_red = (~is_jeans) & ((r - g) > 0.08)
    # Also identify inner shirt islands explicitly from UV layout (collar bands + front plackets)
    is_inner_island = (~is_jeans) & (
        ((u > 0.57) & (u < 0.70) & (v > 0.68)) |
        ((u > 0.82) & (u < 0.97) & (v > 0.44) & (v < 0.76)) |
        ((u > 0.60) & (u < 0.81) & (v > 0.36) & (v < 0.45)) |
        ((u < 0.22) & (v > 0.78) & (v < 0.90))
    )
    is_jacket = (~is_jeans) & (~is_inner_island) & ((r + g + b) > 0.05)

    ao_val = ao[:, :, 0]
    lum = 0.299 * r + 0.587 * g + 0.114 * b

    # 1. Jacket -> Rich modern Slate/Charcoal campus utility canvas (#2D3642)
    j_shade = np.clip((lum / 0.24) * (0.76 + 0.28 * ao_val), 0.38, 1.35)
    slate = np.array([0.21, 0.245, 0.295], dtype=np.float32)
    for c in range(3):
        out[:, :, c] = np.where(is_jacket, np.clip(slate[c] * j_shade, 0.0, 1.0), out[:, :, c])

    # 2. Inner shirt -> Clean UW-Madison Badger Cardinal Red heather crew/Henley!
    t_shade = np.clip(0.75 + 0.30 * ao_val, 0.50, 1.08)
    cardinal = np.array([0.62, 0.11, 0.145], dtype=np.float32)
    # Keep tiny subtle cream button highlights on placket
    is_button = is_inner_island & (lum > 0.55) & (np.abs(r - b) < 0.08)
    for c in range(3):
        out[:, :, c] = np.where(is_inner_island & (~is_button), np.clip(cardinal[c] * t_shade, 0.0, 1.0), out[:, :, c])

    # Subtle cream "W" emblem on the left upper chest pocket (pocket flap/patch in UV)
    # In male_casualsuit05_diffuse.png, pocket squares are around U in [0.41, 0.51], V in [0.72, 0.87]
    cream = np.array([0.92, 0.89, 0.84], dtype=np.float32)
    draw_motion_w(out, int(0.460 * W), int((1.0 - 0.848) * H), int(0.036 * W), int(0.024 * H), cream)

    # 3. Clean medium-dark indigo denim jeans
    out[:, :, 0] = np.where(is_jeans, np.clip(out[:, :, 0] * 0.72, 0.0, 1.0), out[:, :, 0])
    out[:, :, 1] = np.where(is_jeans, np.clip(out[:, :, 1] * 0.76, 0.0, 1.0), out[:, :, 1])
    out[:, :, 2] = np.where(is_jeans, np.clip(out[:, :, 2] * 0.84, 0.0, 1.0), out[:, :, 2])
    # Erase top-right MakeHuman watermark cleanly
    out[0:int(0.06 * H), int(0.80 * W):W, 0:3] = 0.08
    out[:, :, 3] = 1.0

    fleece_n = make_fleece_normal(H, W, seed=29, strength=0.075)
    surf[:, :, 0] = np.clip(surf[:, :, 0] + fleece_n[:, :, 0], 0.0, 1.0)
    surf[:, :, 1] = np.clip(surf[:, :, 1] + fleece_n[:, :, 1], 0.0, 1.0)
    surf[:, :, 2] = np.where(is_jeans, 0.82, 0.86)
    surf[:, :, 3] = np.clip(0.35 + 0.65 * ao_val, 0.35, 1.0)
    return out, surf


def style_sneakers(diff: np.ndarray, norm=None, ao=None):
    """Recolor green accents on shoes05 to crisp UW-Madison Badger Cardinal Red + clean off-white canvas."""
    H, W, _ = diff.shape
    out = diff.copy()
    r, g, b = out[:, :, 0], out[:, :, 1], out[:, :, 2]
    is_green = (g - r > 0.05) & (g - b > 0.05)
    out[:, :, 0] = np.where(is_green, np.clip(g * 0.92, 0.0, 1.0), r)
    out[:, :, 1] = np.where(is_green, np.clip(r * 0.45, 0.0, 1.0), g)
    out[:, :, 2] = np.where(is_green, np.clip(b * 0.55, 0.0, 1.0), b)
    # Brighten slightly soiled white canvas for crisp campus sneakers
    is_white = (r > 0.45) & (g > 0.43) & (b > 0.40) & (np.abs(r - b) < 0.14)
    for c in range(3):
        out[:, :, c] = np.where(is_white, np.clip(out[:, :, c] * 1.12 + 0.04, 0.0, 0.95), out[:, :, c])
    out[:, :, 3] = 1.0
    surf = np.empty_like(out)
    lum = 0.299 * out[:, :, 0] + 0.587 * out[:, :, 1] + 0.114 * out[:, :, 2]
    if norm is not None:
        surf[:, :, 0:2] = resize_rgba(norm, H, W)[:, :, 0:2]
    else:
        gx = (np.roll(lum, -1, axis=1) - np.roll(lum, 1, axis=1)) * 0.65
        gy = (np.roll(lum, -1, axis=0) - np.roll(lum, 1, axis=0)) * 0.65
        surf[:, :, 0] = np.clip(0.5 + gx, 0.0, 1.0)
        surf[:, :, 1] = np.clip(0.5 + gy, 0.0, 1.0)
    surf[:, :, 2] = 0.46  # athletic leather/rubber sneaker roughness
    if ao is not None:
        surf[:, :, 3] = np.clip(0.40 + 0.60 * resize_rgba(ao, H, W)[:, :, 0], 0.40, 1.0)
    else:
        surf[:, :, 3] = np.clip(0.65 + 0.35 * lum, 0.65, 1.0)
    return out, surf


def style_skin(skin: np.ndarray, warm_boost=(1.03, 1.00, 0.96)):
    """Balance MakeHuman skin albedo for vibrant, healthy sunlit complexion (zero chalky pallor)."""
    out = skin.copy()
    for c in range(3):
        out[:, :, c] = np.clip(out[:, :, c] * warm_boost[c], 0.0, 1.0)
    out[:, :, 3] = 1.0
    return out


def style_eye(eye: np.ndarray):
    """Crisp sclera + vibrant iris fiber contrast + clear limbal ring."""
    out = eye.copy()
    lum = 0.299 * out[:, :, 0] + 0.587 * out[:, :, 1] + 0.114 * out[:, :, 2]
    # Lift sclera cleanly while keeping rich realistic iris color
    is_sclera = (lum > 0.55) & (np.abs(out[:, :, 0] - out[:, :, 2]) < 0.09)
    for c, boost in enumerate((1.10, 1.09, 1.08)):
        out[:, :, c] = np.where(is_sclera, np.clip(out[:, :, c] * boost + 0.05, 0.0, 0.94), out[:, :, c])
    # Boost iris clarity so brown/hazel eyes read crisply in portraits
    is_iris = (~is_sclera) & (lum > 0.035)
    for c, boost in enumerate((1.36, 1.24, 1.12)):
        out[:, :, c] = np.where(is_iris, np.clip(out[:, :, c] * boost + 0.015, 0.0, 1.0), out[:, :, c])
    out[:, :, 3] = 1.0
    return out


def style_hair(hair: np.ndarray, tint=(1.0, 0.92, 0.84), floor_rgb=(0.042, 0.032, 0.026)):
    """Preserve strand detail with deep, natural dark espresso-chestnut base."""
    out = hair.copy()
    for c in range(3):
        out[:, :, c] = np.clip(out[:, :, c] * tint[c] + floor_rgb[c] * (1.0 - out[:, :, c]), 0.0, 1.0)
    out[:, :, 3] = np.clip(out[:, :, 3] * 1.15, 0.0, 1.0)
    return out


def synthesize_hair_surface(hair_rgba: np.ndarray, hair_norm: np.ndarray = None):
    """Build hair surface map: strand normal RG, roughness 0.36, root-to-tip AO in A."""
    H, W, _ = hair_rgba.shape
    surf = np.empty((H, W, 4), dtype=np.float32)
    if hair_norm is not None:
        hn = resize_rgba(hair_norm, H, W)
        surf[:, :, 0:2] = hn[:, :, 0:2]
    else:
        lum = 0.299 * hair_rgba[:, :, 0] + 0.587 * hair_rgba[:, :, 1] + 0.114 * hair_rgba[:, :, 2]
        gx = (np.roll(lum, -1, axis=1) - np.roll(lum, 1, axis=1)) * 1.4
        gy = (np.roll(lum, -1, axis=0) - np.roll(lum, 1, axis=0)) * 0.4
        surf[:, :, 0] = np.clip(0.5 + gx, 0.0, 1.0)
        surf[:, :, 1] = np.clip(0.5 + gy, 0.0, 1.0)
    surf[:, :, 2] = 0.36  # healthy hair roughness
    # Root-to-tip AO (top of hair card is scalp root -> subtly darker AO 0.72 -> 1.0 at tips)
    v_grad = np.linspace(0.74, 1.0, H, dtype=np.float32)[:, None]
    surf[:, :, 3] = np.broadcast_to(v_grad, (H, W))
    return surf


# ---------------------------------------------------------------------------
# Atlas layout (matches Madverse's visitor UV shader layout 1:1)
# ---------------------------------------------------------------------------
# Full atlas: 2048x2048 (albedo+alpha), 1024x1024 (normal+roughness+AO)
#   Body region=0  -> shader maps uv -> (uv.x, (1 + 2*uv.y)/3)  => V in [1/3, 1.0]
#     suit:  uv in [0.005, 0.655] x [0.005, 0.995]
#     shoes: uv in [0.665, 0.995] x [0.505, 0.995]
#     hands: uv in [0.665, 0.995] x [0.005, 0.495]
#   Head region=1  -> shader maps uv -> (0.5*uv.x, uv.y/3)      => U in [0, 0.5], V in [0, 1/3]
#     face:  uv in [0.005, 0.775] x [0.005, 0.995]  (cropped from skin U=[0.625,1.0], V=[0.135,0.845])
#     eyes:  uv in [0.785, 0.995] x [0.005, 0.995]
#   Hair region=2  -> shader maps uv -> (0.5 + 0.5*uv.x, uv.y/3)=> U in [0.5, 1.0], V in [0, 1/3]
#     hair:  uv in [0.005, 0.715] x [0.005, 0.995]
#     brows: uv in [0.725, 0.995] x [0.505, 0.995]
#     lash:  uv in [0.725, 0.995] x [0.005, 0.495]

SKIN_HEAD_UV = (0.625, 1.000, 0.135, 0.845)
SKIN_NECK_UV = (0.180, 0.560, 0.720, 0.995)
SKIN_HAND_UV = (0.350, 0.770, 0.000, 0.225)

BODY_SUIT_RECT = (0.005, 0.655, 0.005, 0.995)
BODY_SHOE_RECT = (0.665, 0.995, 0.555, 0.995)
BODY_HAND_RECT = (0.665, 0.995, 0.220, 0.545)
BODY_NECK_RECT = (0.665, 0.995, 0.005, 0.210)

HEAD_FACE_RECT = (0.005, 0.685, 0.005, 0.995)
HEAD_EYE_RECT = (0.695, 0.995, 0.005, 0.995)

HAIR_MAIN_RECT = (0.005, 0.715, 0.005, 0.995)
HAIR_BROW_RECT = (0.725, 0.995, 0.505, 0.995)
HAIR_LASH_RECT = (0.725, 0.995, 0.005, 0.495)


def remap_uv(u: float, v: float, rect):
    u0, u1, v0, v1 = rect
    u = max(0.0, min(1.0, u))
    v = max(0.0, min(1.0, v))
    return (u0 + u * (u1 - u0), v0 + v * (v1 - v0))


def sub_to_atlas_rect(region: int, rect):
    u0, u1, v0, v1 = rect
    if region == 0:
        return (u0, u1, (1.0 + 2.0 * v0) / 3.0, (1.0 + 2.0 * v1) / 3.0)
    elif region == 1:
        return (u0 * 0.5, u1 * 0.5, v0 / 3.0, v1 / 3.0)
    else:
        return (0.5 + u0 * 0.5, 0.5 + u1 * 0.5, v0 / 3.0, v1 / 3.0)


# ---------------------------------------------------------------------------
# Mesh extraction + skinning + GLB writer
# ---------------------------------------------------------------------------

def extract_eye_inner_verts(eye_obj):
    """Return vertex indices belonging to the opaque inner eyeball shells (exclude outer glass shell)."""
    me = eye_obj.data
    adj = {i: set() for i in range(len(me.vertices))}
    for p in me.polygons:
        vs = list(p.vertices)
        for a, b in zip(vs, vs[1:] + vs[:1]):
            adj[a].add(b)
            adj[b].add(a)
    uv = me.uv_layers.active.data
    seen = set()
    keep = set()
    for i in range(len(me.vertices)):
        if i in seen:
            continue
        st = [i]
        comp = set()
        while st:
            u = st.pop()
            if u in seen:
                continue
            seen.add(u)
            comp.add(u)
            st.extend(adj[u] - seen)
        # Check UV span: outer glass shell sits in [0.87, 1.0] x [0.0, 0.13]
        us = [uv[li].uv.x for p in me.polygons if p.vertices[0] in comp for li in p.loop_indices]
        if max(us) - min(us) > 0.20:
            keep.update(comp)
    return keep


def compute_vertex_skin(v, vgroup_names, valid_bones: set, lower_face: bool, default_channel: int = 1):
    """Compute top-4 joint IDs, normalized u8 weights summing to 255, and 4 facial mimic bytes.
    Only considers real armature bone vertex groups (ignores MPFB2 helper/delete/region groups)."""
    joints = defaultdict(float)
    mimic = [0.0, 0.0, 0.0, 0.0]
    for g in v.groups:
        if g.group >= len(vgroup_names) or g.weight <= 0.0:
            continue
        bname = vgroup_names[g.group]
        if bname not in valid_bones:
            continue
        ch = mpfb_bone_channel(bname)
        joints[ch] += g.weight
        ex = mpfb_expression_channel(bname, lower_face)
        if ex is not None:
            mimic[ex[0]] += g.weight * ex[1]
    if not joints:
        return (default_channel, 0, 0, 0), (255, 0, 0, 0), (0, 0, 0, 0)
    active = sorted(joints.items(), key=lambda kv: -kv[1])[:4]
    total = sum(val for _, val in active)
    if total < 1e-5:
        return (default_channel, 0, 0, 0), (255, 0, 0, 0), (0, 0, 0, 0)
    j_ids = [0, 0, 0, 0]
    w_u8 = [0, 0, 0, 0]
    for idx, (ch, val) in enumerate(active):
        j_ids[idx] = ch
        w_u8[idx] = int(round(255.0 * val / total))
    w_u8[0] += 255 - sum(w_u8)
    m_u8 = tuple(int(round(255.0 * min(1.0, e))) for e in mimic)
    return tuple(j_ids), tuple(w_u8), m_u8


def write_glb(out_path: Path, meta: dict, positions, normals, uvs, regions, joint_ids, weights, mimic, indices, albedo_webp: bytes, surface_webp: bytes):
    """Write a 100% spec-compliant glTF 2.0 .glb with embedded WebP textures + Madverse hero metadata."""
    nv = len(positions) // 3
    ni = len(indices)

    pos_arr = np.asarray(positions, dtype="<f4")
    nrm_arr = np.asarray(normals, dtype="<f4")
    uv_arr = np.asarray(uvs, dtype="<f4")
    reg_arr = np.asarray(regions, dtype="<u1")
    jid_arr = np.asarray(joint_ids, dtype="<u1")
    wgt_arr = np.asarray(weights, dtype="<u1")
    mim_arr = np.asarray(mimic, dtype="<u1")
    idx_arr = np.asarray(indices, dtype="<u2")

    pos_min = pos_arr.reshape(-1, 3).min(axis=0).astype(float).tolist()
    pos_max = pos_arr.reshape(-1, 3).max(axis=0).astype(float).tolist()

    # Build 15 inverseBindMatrices (identity in bind space for glTF viewers)
    ibm = np.tile(np.eye(4, dtype="<f4"), (15, 1, 1))

    chunks = []
    views = []

    def add_view(raw_bytes: bytes, target=None):
        offset = sum(len(c) for c in chunks)
        pad = (-len(raw_bytes)) % 4
        chunks.append(raw_bytes + b"\x00" * pad)
        v = {"buffer": 0, "byteOffset": offset, "byteLength": len(raw_bytes)}
        if target is not None:
            v["target"] = target
        views.append(v)
        return len(views) - 1

    bv_pos = add_view(pos_arr.tobytes(), 34962)
    bv_nrm = add_view(nrm_arr.tobytes(), 34962)
    bv_uv = add_view(uv_arr.tobytes(), 34962)
    bv_jid = add_view(jid_arr.tobytes(), 34962)
    bv_wgt = add_view(wgt_arr.tobytes(), 34962)
    bv_reg = add_view(reg_arr.tobytes(), 34962)
    bv_mim = add_view(mim_arr.tobytes(), 34962)
    bv_idx = add_view(idx_arr.tobytes(), 34963)
    bv_ibm = add_view(ibm.tobytes())
    bv_alb = add_view(albedo_webp)
    bv_srf = add_view(surface_webp)

    bin_blob = b"".join(chunks)

    # Skeleton nodes for glTF viewers
    joints_dict = meta["joints"]
    joint_pos_map = {
        "Pelvis": joints_dict["Pelvis"],
        "Chest": joints_dict["Head"],
        "Head": joints_dict["Head"],
        "R Thigh": joints_dict["R Thigh"],
        "R Calf": joints_dict["R Calf"],
        "R Foot": joints_dict["R Foot"],
        "R UpperArm": joints_dict["R UpperArm"],
        "R Forearm": joints_dict["R Forearm"],
        "L Thigh": joints_dict["L Thigh"],
        "L Calf": joints_dict["L Calf"],
        "L Foot": joints_dict["L Foot"],
        "L UpperArm": joints_dict["L UpperArm"],
        "L Forearm": joints_dict["L Forearm"],
        "R Hand": joints_dict["R Hand"],
        "L Hand": joints_dict["L Hand"],
    }
    nodes = [{"name": meta["id"], "mesh": 0, "skin": 0}]
    for jname in JOINT_NAMES:
        nodes.append({"name": jname, "translation": [round(x, 5) for x in joint_pos_map[jname]]})

    gltf = {
        "asset": {
            "version": "2.0",
            "generator": "Madverse Hero Avatar Pipeline (Blender 4.3.2 + MPFB2 CC0)",
            "copyright": "CC0 1.0 Universal (MakeHuman / MPFB2 assets + Madverse campus textures)",
        },
        "extensionsUsed": ["EXT_texture_webp"],
        "extensionsRequired": ["EXT_texture_webp"],
        "scene": 0,
        "scenes": [{"name": meta["id"], "nodes": [0, 1]}],
        "nodes": nodes,
        "skins": [{
            "name": "MadverseVisitorRig15",
            "joints": list(range(1, 16)),
            "inverseBindMatrices": 8,
        }],
        "meshes": [{
            "name": meta["id"],
            "primitives": [{
                "attributes": {
                    "POSITION": 0,
                    "NORMAL": 1,
                    "TEXCOORD_0": 2,
                    "JOINTS_0": 3,
                    "WEIGHTS_0": 4,
                    "_REGION": 5,
                    "_MIMIC": 6,
                },
                "indices": 7,
                "material": 0,
                "mode": 4,
            }],
            "extras": {"madverse": meta},
        }],
        "materials": [{
            "name": meta["id"] + "_pbr",
            "pbrMetallicRoughness": {
                "baseColorTexture": {"index": 0},
                "metallicFactor": 0.0,
                "roughnessFactor": 0.72,
            },
            "normalTexture": {"index": 1},
            "alphaMode": "MASK",
            "alphaCutoff": 0.426,
            "doubleSided": True,
        }],
        "textures": [
            {"sampler": 0, "extensions": {"EXT_texture_webp": {"source": 0}}},
            {"sampler": 0, "extensions": {"EXT_texture_webp": {"source": 1}}},
        ],
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}],
        "images": [
            {"name": "albedo", "mimeType": "image/webp", "bufferView": bv_alb},
            {"name": "surface", "mimeType": "image/webp", "bufferView": bv_srf},
        ],
        "accessors": [
            {"bufferView": bv_pos, "componentType": 5126, "count": nv, "type": "VEC3", "min": pos_min, "max": pos_max},
            {"bufferView": bv_nrm, "componentType": 5126, "count": nv, "type": "VEC3"},
            {"bufferView": bv_uv, "componentType": 5126, "count": nv, "type": "VEC2"},
            {"bufferView": bv_jid, "componentType": 5121, "count": nv, "type": "VEC4"},
            {"bufferView": bv_wgt, "componentType": 5121, "count": nv, "type": "VEC4", "normalized": True},
            {"bufferView": bv_reg, "componentType": 5121, "count": nv, "type": "SCALAR"},
            {"bufferView": bv_mim, "componentType": 5121, "count": nv, "type": "VEC4", "normalized": True},
            {"bufferView": bv_idx, "componentType": 5123, "count": ni, "type": "SCALAR"},
            {"bufferView": bv_ibm, "componentType": 5126, "count": 15, "type": "MAT4"},
        ],
        "bufferViews": views,
        "buffers": [{"byteLength": len(bin_blob)}],
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    json_pad = (-len(json_bytes)) % 4
    json_bytes += b" " * json_pad
    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_blob)

    with open(out_path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_len))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(bin_blob), 0x004E4942))
        f.write(bin_blob)


def build_hero(spec: dict):
    clear_scene()
    hero_id = spec["id"]
    print(f"\n=== Building Hero Avatar: {hero_id} ===", flush=True)

    macro = TargetService.get_default_macro_info_dict()
    macro.update(spec["macro"])
    bm = HumanService.create_human(
        mask_helpers=True,
        detailed_helpers=True,
        extra_vertex_groups=True,
        feet_on_ground=True,
        scale=0.1,
        macro_detail_dict=macro,
    )
    rig = HumanService.add_builtin_rig(bm, "default", import_weights=True)

    # Load assets onto rigged human so MPFB2 auto-fits clothes, creates Delete mask modifiers, and transfers bone weights!
    eyes_obj = HumanService.add_mhclo_asset(str(MH_DATA / "eyes/high-poly/high-poly.mhclo"), bm, asset_type="Eyes", subdiv_levels=0, material_type="NONE")
    hair_obj = HumanService.add_mhclo_asset(str(MH_DATA / spec["hair_mhclo"]), bm, asset_type="Hair", subdiv_levels=0, material_type="NONE")
    brow_obj = HumanService.add_mhclo_asset(str(MH_DATA / spec["brow_mhclo"]), bm, asset_type="Eyebrows", subdiv_levels=0, material_type="NONE")
    lash_obj = HumanService.add_mhclo_asset(str(MH_DATA / spec["lash_mhclo"]), bm, asset_type="Eyelashes", subdiv_levels=0, material_type="NONE")
    suit_obj = HumanService.add_mhclo_asset(str(MH_DATA / spec["suit_mhclo"]), bm, asset_type="Clothes", subdiv_levels=0, material_type="NONE")
    shoe_obj = HumanService.add_mhclo_asset(str(MH_DATA / spec["shoe_mhclo"]), bm, asset_type="Clothes", subdiv_levels=0, material_type="NONE")

    # Apply 1 smooth subdiv on the suit only if low poly (<2600 faces) for cinema-smooth silhouettes!
    if len(suit_obj.data.polygons) < 2600:
        sub = suit_obj.modifiers.new("SmoothSubdiv", "SUBSURF")
        sub.levels = 1
        sub.render_levels = 1

    # Measure ground floor (shoes sole min Y) and pelvis Z center in Madverse space
    dg = bpy.context.evaluated_depsgraph_get()
    shoe_ev = shoe_obj.evaluated_get(dg)
    shoe_me = shoe_ev.to_mesh()
    min_y = min((CONV @ shoe_ev.matrix_world @ v.co).y for v in shoe_me.vertices)
    shoe_ev.to_mesh_clear()
    pelvis_z = (CONV @ (rig.matrix_world @ rig.data.bones["pelvis.L"].head_local)).z
    valid_bones = set(rig.data.bones.keys())

    def to_mad(pt_blender: Vector) -> tuple:
        p = CONV @ pt_blender
        return (round(float(p.x), 6), round(float(p.y - min_y), 6), round(float(p.z - pelvis_z), 6))

    # Extract Madverse joint coordinates from MPFB2 default rig
    def bone_head(bname):
        return to_mad(rig.matrix_world @ rig.data.bones[bname].head_local)

    def bone_tail(bname):
        return to_mad(rig.matrix_world @ rig.data.bones[bname].tail_local)

    joints = {
        "Pelvis": bone_head("pelvis.L"),
        "Head": bone_head("head"),
        "REye": bone_head("eye.R"),
        "LEye": bone_head("eye.L"),
        "L Thigh": bone_head("upperleg01.L"),
        "L Calf": bone_head("lowerleg01.L"),
        "L Foot": bone_head("foot.L"),
        "L Toe0": bone_tail("toe2-2.L"),
        "L UpperArm": bone_head("upperarm01.L"),
        "L Forearm": bone_head("lowerarm01.L"),
        "L Hand": bone_head("wrist.L"),
        "L Finger1": bone_head("finger2-1.L"),
        "L Finger2": bone_head("finger3-1.L"),
        "L Finger4": bone_head("finger5-1.L"),
        "R Thigh": bone_head("upperleg01.R"),
        "R Calf": bone_head("lowerleg01.R"),
        "R Foot": bone_head("foot.R"),
        "R Toe0": bone_tail("toe2-2.R"),
        "R UpperArm": bone_head("upperarm01.R"),
        "R Forearm": bone_head("lowerarm01.R"),
        "R Hand": bone_head("wrist.R"),
        "R Finger1": bone_head("finger2-1.R"),
        "R Finger2": bone_head("finger3-1.R"),
        "R Finger4": bone_head("finger5-1.R"),
    }
    assert joints["R Thigh"][0] < 0 < joints["L Thigh"][0], f"Bad handedness: {joints['R Thigh']} vs {joints['L Thigh']}"
    eye_y = joints["REye"][1]
    head_y = joints["Head"][1]
    collar_cut_y = head_y - 0.205  # keep full neck + upper collarbone continuously inside shirt collar!

    # -----------------------------------------------------------------------
    # Build unified geometry arrays
    # -----------------------------------------------------------------------
    positions = []
    normals = []
    uvs = []
    regions = []
    joint_ids = []
    weights = []
    mimic = []
    indices = []

    def add_mesh(obj, part_kind: str, keep_vert_set=None):
        ev = obj.evaluated_get(dg)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        uv_layer = me.uv_layers.active.data
        vg_names = [g.name for g in obj.vertex_groups]
        wm = ev.matrix_world
        nrm_m = (CONV @ wm).to_3x3().inverted().transposed()

        # Precompute per-vertex transformed coord and skinning
        v_cache = {}
        for v in me.vertices:
            if keep_vert_set is not None and v.index not in keep_vert_set:
                continue
            pos = to_mad(wm @ v.co)
            lower = pos[1] < eye_y - 0.022
            if part_kind == "eyes":
                jid, w8, mim = (2, 0, 0, 0), (255, 0, 0, 0), (0, 0, 255, 255)
            elif part_kind in ("brows", "lashes"):
                jid, w8, mim = (2, 0, 0, 0), (255, 0, 0, 0), (0, 0, 0, 0)
            elif part_kind == "hair":
                # For long female hair hanging below chin, blend smoothly toward chest bone (1)
                # so hair drapes gracefully over shoulders without clipping torso on head turns.
                if spec["long_hair"] and pos[1] < head_y - 0.02:
                    t = max(0.0, min(0.48, (head_y - 0.02 - pos[1]) / 0.22 * 0.48))
                    w_ch = int(round(255.0 * t))
                    jid, w8, mim = (2, 1, 0, 0), (255 - w_ch, w_ch, 0, 0), (0, 0, 0, 0)
                else:
                    jid, w8, mim = (2, 0, 0, 0), (255, 0, 0, 0), (0, 0, 0, 0)
            elif part_kind == "shoes":
                ch = 10 if pos[0] > 0.0 else 5
                jid, w8, _ = compute_vertex_skin(v, vg_names, valid_bones, False, default_channel=ch)
                # Ensure sole vertices (< 0.06 m) have primary joint == foot for Madverse shoe() solver!
                if pos[1] < 0.075:
                    jid, w8 = (ch, 0, 0, 0), (255, 0, 0, 0)
                # mimic: (dye=0, clothSheen=0, sneakerLeather=1.0, exposedSkin=0)
                mim = (0, 0, 255, 0)
            elif part_kind == "suit":
                jid, w8, _ = compute_vertex_skin(v, vg_names, valid_bones, False, default_channel=1)
                # Classify top garment vs jeans using suit UV later per-triangle
                mim = None
            else:  # basemesh (head, neck, hands)
                default_ch = 2 if pos[1] > collar_cut_y else (14 if pos[0] > 0.0 else 13)
                jid, w8, mim = compute_vertex_skin(v, vg_names, valid_bones, lower, default_channel=default_ch)
            v_cache[v.index] = (pos, jid, w8, mim)

        pt_map = {}
        tri_count = 0
        for tri in me.loop_triangles:
            vids = [me.loops[li].vertex_index for li in tri.loops]
            if any(vi not in v_cache for vi in vids):
                continue

            # For base mesh, keep head, full neck+clavicle down inside collar, and hands+wrists
            # (zero occluded skin poke-through AND zero neck/collar gap or UV seam spikes!)
            if part_kind == "body":
                cpos = tuple(sum(v_cache[vi][0][k] for vi in vids) / 3.0 for k in range(3))
                tri_uvs = [(float(uv_layer[li].uv.x), float(uv_layer[li].uv.y)) for li in tri.loops]
                all_head_uv = all(u >= 0.620 and 0.130 <= v <= 0.850 for u, v in tri_uvs)
                all_neck_uv = all(0.160 <= u <= 0.580 and v >= 0.700 for u, v in tri_uvs)
                all_hand_uv = all(0.340 <= u <= 0.780 and v <= 0.235 for u, v in tri_uvs)
                is_head_or_neck_geo = cpos[1] >= collar_cut_y and abs(cpos[0]) < 0.21
                l_wrist = joints["L Hand"]
                is_hand_geo = (abs(cpos[0]) > abs(l_wrist[0]) - 0.045) and (0.70 < cpos[1] < 1.25)
                if is_head_or_neck_geo and all_head_uv:
                    sub_kind = "head"
                elif is_head_or_neck_geo and all_neck_uv:
                    sub_kind = "neck"
                elif is_hand_geo and all_hand_uv:
                    sub_kind = "hand"
                else:
                    continue
            else:
                sub_kind = part_kind

            for li in tri.loops:
                vi = me.loops[li].vertex_index
                pos, jid, w8, mim = v_cache[vi]
                u, v_coord = float(uv_layer[li].uv.x), float(uv_layer[li].uv.y)
                n_vec = (nrm_m @ me.corner_normals[li].vector).normalized()
                if n_vec.length < 0.5:
                    n_vec = Vector((0.0, 1.0, 0.0))

                if sub_kind == "head":
                    reg = 1
                    su0, su1, sv0, sv1 = SKIN_HEAD_UV
                    nu = (u - su0) / (su1 - su0)
                    nv = (v_coord - sv0) / (sv1 - sv0)
                    st = remap_uv(nu, nv, HEAD_FACE_RECT)
                    vmim = mim
                elif sub_kind == "neck":
                    reg = 0
                    su0, su1, sv0, sv1 = SKIN_NECK_UV
                    nu = (u - su0) / (su1 - su0)
                    nv = (v_coord - sv0) / (sv1 - sv0)
                    st = remap_uv(nu, nv, BODY_NECK_RECT)
                    # Exposed neck skin: mimic.w = 102/255 (~0.40 -> full exposed skin SSS!)
                    vmim = (0, 0, 0, 102)
                elif sub_kind == "hand":
                    reg = 0
                    su0, su1, sv0, sv1 = SKIN_HAND_UV
                    nu = (u - su0) / (su1 - su0)
                    nv = (v_coord - sv0) / (sv1 - sv0)
                    st = remap_uv(nu, nv, BODY_HAND_RECT)
                    # Exposed skin: mimic.w = 102/255 (~0.40 -> saturate(0.40*2.656)=1.0, stays < 0.5!)
                    vmim = (0, 0, 0, 102)
                elif sub_kind == "eyes":
                    reg = 1
                    st = remap_uv(u, v_coord, HEAD_EYE_RECT)
                    vmim = (0, 0, 255, 255)
                elif sub_kind == "hair":
                    reg = 2
                    st = remap_uv(u, v_coord, HAIR_MAIN_RECT)
                    vmim = (0, 0, 0, 0)
                elif sub_kind == "brows":
                    reg = 2
                    st = remap_uv(u, v_coord, HAIR_BROW_RECT)
                    vmim = (0, 0, 0, 0)
                elif sub_kind == "lashes":
                    reg = 2
                    st = remap_uv(u, v_coord, HAIR_LASH_RECT)
                    vmim = (0, 0, 0, 0)
                elif sub_kind == "shoes":
                    reg = 0
                    st = remap_uv(u, v_coord, BODY_SHOE_RECT)
                    vmim = (0, 0, 255, 0)
                elif sub_kind == "suit":
                    reg = 0
                    st = remap_uv(u, v_coord, BODY_SUIT_RECT)
                    # Determine whether this vertex is outer top (dyeable + high fleece sheen) vs jeans (non-dyeable + denim sheen)
                    if spec["suit_kind"] == "female_crew":
                        is_jeans = (u < 0.728) and (v_coord < 0.585)
                        # Keep cream chest print crisp & undyed when garment dye is active? Or allow subtle garment tinting
                        # mimic: (dye, clothSheen, leatherFlag, exposedSkin)
                        vmim = (0, 145, 0, 0) if is_jeans else (255, 235, 0, 0)
                    else:
                        is_jeans = (u < 0.59) and (v_coord < 0.45)
                        is_inner = (
                            (0.57 < u < 0.70 and v_coord > 0.68)
                            or (0.82 < u < 0.97 and 0.44 < v_coord < 0.76)
                            or (0.60 < u < 0.81 and 0.36 < v_coord < 0.45)
                            or (u < 0.22 and 0.78 < v_coord < 0.90)
                        )
                        if is_jeans:
                            vmim = (0, 145, 0, 0)
                        elif is_inner:
                            vmim = (0, 195, 0, 0)
                        else:
                            vmim = (255, 225, 0, 0)
                else:
                    raise ValueError(sub_kind)

                n_key = (round(n_vec.x, 4), round(n_vec.y, 4), round(n_vec.z, 4))
                uv_key = (round(st[0], 5), round(st[1], 5))
                key = (vi, n_key, uv_key, reg, vmim)
                out_idx = pt_map.get(key)
                if out_idx is None:
                    out_idx = len(positions) // 3
                    pt_map[key] = out_idx
                    positions.extend(pos)
                    normals.extend(n_key)
                    uvs.extend(uv_key)
                    regions.append(reg)
                    joint_ids.extend(jid)
                    weights.extend(w8)
                    mimic.extend(vmim)
                indices.append(out_idx)
            tri_count += 1

        ev.to_mesh_clear()
        print(f"  + {part_kind:8s}: {tri_count:5d} tris, {len(pt_map):5d} unique verts", flush=True)

    # Emit opaque body first (region 0), then head/eyes (region 1), then hair/brows/lashes (region 2)
    add_mesh(suit_obj, "suit")
    add_mesh(shoe_obj, "shoes")
    add_mesh(bm, "body")
    eye_inner = extract_eye_inner_verts(eyes_obj)
    add_mesh(eyes_obj, "eyes", keep_vert_set=eye_inner)
    add_mesh(hair_obj, "hair")
    add_mesh(brow_obj, "brows")
    add_mesh(lash_obj, "lashes")

    nv = len(positions) // 3
    nt = len(indices) // 3
    assert nv < 65535, f"Too many vertices for uint16 indices: {nv}"
    print(f"  TOTAL {hero_id}: {nv} verts, {nt} tris, height={max(positions[1::3]):.3f}m", flush=True)

    # -----------------------------------------------------------------------
    # Composite 2048x2048 RGBA Albedo Atlas + 1024x1024 RGBA Surface Atlas
    # -----------------------------------------------------------------------
    AW, AH = 2048, 2048
    SW, SH = 1024, 1024
    albedo = np.zeros((AH, AW, 4), dtype=np.float32)
    albedo[:, :, 0:3] = 0.25
    albedo[:, :, 3] = 1.0

    surface = np.zeros((SH, SW, 4), dtype=np.float32)
    surface[:, :, 0:2] = 0.5
    surface[:, :, 2] = 0.72
    surface[:, :, 3] = 1.0

    # 1. Suit albedo + surface
    s_diff = load_rgba(MH_DATA / spec["suit_diffuse"])
    s_norm = load_rgba(MH_DATA / spec["suit_normal"])
    s_ao = load_rgba(MH_DATA / spec["suit_ao"])
    if spec["suit_kind"] == "female_crew":
        suit_a, suit_s = style_female_suit(s_diff, s_norm, s_ao)
    else:
        suit_a, suit_s = style_male_suit(s_diff, s_norm, s_ao)
    r_suit = sub_to_atlas_rect(0, BODY_SUIT_RECT)
    paste_uv(albedo, suit_a, *r_suit)
    paste_uv(surface, suit_s, *r_suit)

    # 2. Sneakers albedo + surface
    sh_diff = load_rgba(MH_DATA / spec["shoe_diffuse"])
    sh_norm = load_rgba(MH_DATA / spec["shoe_normal"]) if spec.get("shoe_normal") and (MH_DATA / spec["shoe_normal"]).exists() else None
    sh_ao = load_rgba(MH_DATA / spec["shoe_ao"]) if spec.get("shoe_ao") and (MH_DATA / spec["shoe_ao"]).exists() else None
    shoe_a, shoe_s = style_sneakers(sh_diff, sh_norm, sh_ao)
    r_shoe = sub_to_atlas_rect(0, BODY_SHOE_RECT)
    paste_uv(albedo, shoe_a, *r_shoe)
    paste_uv(surface, shoe_s, *r_shoe)

    # 3. Skin (face cropped high-res + neck + hands cropped)
    skin_raw = style_skin(load_rgba(MH_DATA / spec["skin_diffuse"]), spec["skin_warm"])
    face_crop = crop_uv(skin_raw, *SKIN_HEAD_UV)
    neck_crop = crop_uv(skin_raw, *SKIN_NECK_UV)
    hand_crop = crop_uv(skin_raw, *SKIN_HAND_UV)
    face_surf = make_skin_detail(512, 512, seed=7 if hero_id == "hero-f" else 13)
    hand_surf = make_skin_detail(256, 256, seed=19)
    hand_surf[:, :, 2] = 0.50
    r_face = sub_to_atlas_rect(1, HEAD_FACE_RECT)
    r_hand = sub_to_atlas_rect(0, BODY_HAND_RECT)
    r_neck = sub_to_atlas_rect(0, BODY_NECK_RECT)
    paste_uv(albedo, face_crop, *r_face)
    paste_uv(surface, face_surf, *r_face)
    paste_uv(albedo, hand_crop, *r_hand)
    paste_uv(surface, hand_surf, *r_hand)
    paste_uv(albedo, neck_crop, *r_neck)
    paste_uv(surface, hand_surf, *r_neck)

    # 4. Eyes (inner iris/sclera + wet cornea surface)
    eye_a = style_eye(load_rgba(MH_DATA / spec["eye_diffuse"]))
    eye_s = np.zeros((256, 256, 4), dtype=np.float32)
    eye_s[:, :, 0:2] = 0.5
    eye_s[:, :, 2] = 0.04  # glossy wet cornea
    eye_s[:, :, 3] = 1.0
    r_eye = sub_to_atlas_rect(1, HEAD_EYE_RECT)
    paste_uv(albedo, eye_a, *r_eye)
    paste_uv(surface, eye_s, *r_eye)

    # 5. Hair cards + Eyebrows + Eyelashes (region 2, full RGBA alpha)
    h_raw = style_hair(load_rgba(MH_DATA / spec["hair_diffuse"]), spec["hair_tint"], spec["hair_floor"])
    h_norm = load_rgba(MH_DATA / spec["hair_normal"]) if spec.get("hair_normal") else None
    h_surf = synthesize_hair_surface(h_raw, h_norm)
    r_hair = sub_to_atlas_rect(2, HAIR_MAIN_RECT)
    paste_uv(albedo, h_raw, *r_hair)
    paste_uv(surface, h_surf, *r_hair)

    b_raw = load_rgba(MH_DATA / spec["brow_diffuse"])
    b_raw[:, :, 3] = np.clip(b_raw[:, :, 3] * 1.25, 0.0, 1.0)
    b_surf = synthesize_hair_surface(b_raw, None)
    r_brow = sub_to_atlas_rect(2, HAIR_BROW_RECT)
    paste_uv(albedo, b_raw, *r_brow)
    paste_uv(surface, b_surf, *r_brow)

    l_raw = load_rgba(MH_DATA / spec["lash_diffuse"])
    l_raw[:, :, 3] = np.clip(l_raw[:, :, 3] * 1.35, 0.0, 1.0)
    l_surf = synthesize_hair_surface(l_raw, None)
    r_lash = sub_to_atlas_rect(2, HAIR_LASH_RECT)
    paste_uv(albedo, l_raw, *r_lash)
    paste_uv(surface, l_surf, *r_lash)

    # Encode WebP textures
    alb_webp_path = DEBUG_DIR / f"{hero_id}-albedo.webp"
    srf_webp_path = DEBUG_DIR / f"{hero_id}-surface.webp"
    save_webp(albedo, alb_webp_path, quality=85)
    save_webp(surface, srf_webp_path, quality=88)
    albedo_bytes = alb_webp_path.read_bytes()
    surface_bytes = srf_webp_path.read_bytes()

    # Export GLB
    meta = {
        "id": hero_id,
        "hero": True,
        "opacity": True,
        "vertices": nv,
        "triangles": nt,
        "indices": len(indices),
        "joints": joints,
        "atlasSize": [AW, AH],
        "surfaceSize": [SW, SH],
    }
    glb_path = OUT_DIR / f"{hero_id}.glb"
    write_glb(glb_path, meta, positions, normals, uvs, regions, joint_ids, weights, mimic, indices, albedo_bytes, surface_bytes)
    print(
        f"  Wrote {glb_path.relative_to(ROOT)}: {glb_path.stat().st_size:,} bytes "
        f"(albedo.webp={len(albedo_bytes):,}, surface.webp={len(surface_bytes):,})",
        flush=True,
    )


SPECS = [
    {
        "id": "hero-f",
        "macro": dict(gender=0.0, age=0.50, height=0.56, asian=0.88, caucasian=0.12, african=0.0, weight=0.43, muscle=0.46, proportions=0.55),
        "long_hair": True,
        "suit_kind": "female_crew",
        "skin_diffuse": "skins/young_asian_female/young_lightskinned_female_diffuse3.png",
        "skin_warm": (1.01, 0.99, 0.96),
        "eye_diffuse": "eyes/materials/brown_eye.png",
        "hair_mhclo": "hair/culturalibre_hair_01/culturalibre_hair_01.mhclo",
        "hair_diffuse": "hair/culturalibre_hair_01/diffuse_black.png",
        "hair_normal": "hair/culturalibre_hair_01/normals.png",
        "hair_tint": (1.04, 0.93, 0.85),
        "hair_floor": (0.044, 0.034, 0.029),
        "brow_mhclo": "eyebrows/eyebrow002/eyebrow002.mhclo",
        "brow_diffuse": "eyebrows/eyebrow002/eyebrow002.png",
        "lash_mhclo": "eyelashes/eyelashes02/eyelashes02.mhclo",
        "lash_diffuse": "eyelashes/eyelashes02/eyelashes02.png",
        "suit_mhclo": "clothes/male_casualsuit02/male_casualsuit02.mhclo",
        "suit_diffuse": "clothes/male_casualsuit02/male_casualsuit02_diffuse.png",
        "suit_normal": "clothes/male_casualsuit02/male_casualsuit02_normal.png",
        "suit_ao": "clothes/male_casualsuit02/male_casualsuit02_ao.png",
        "shoe_mhclo": "clothes/shoes05/shoes05.mhclo",
        "shoe_diffuse": "clothes/shoes05/shoes05_diffuse.png",
        "shoe_normal": "clothes/shoes05/shoes05_normal.png",
        "shoe_ao": "clothes/shoes05/shoes05_ao.png",
    },
    {
        "id": "hero-m",
        "macro": dict(gender=1.0, age=0.50, height=0.49, asian=0.10, caucasian=0.90, african=0.0, weight=0.47, muscle=0.58, proportions=0.55),
        "long_hair": False,
        "suit_kind": "male_jacket",
        "skin_diffuse": "skins/young_caucasian_male/young_lightskinned_male_diffuse.png",
        "skin_warm": (1.01, 0.99, 0.96),
        "eye_diffuse": "eyes/materials/brownlight_eye.png",
        "hair_mhclo": "hair/culturalibre_hair_02/culturalibre_hair_02.mhclo",
        "hair_diffuse": "hair/culturalibre_hair_02/male02_diffuse_black.png",
        "hair_normal": None,
        "hair_tint": (1.04, 0.93, 0.84),
        "hair_floor": (0.048, 0.036, 0.030),
        "brow_mhclo": "eyebrows/eyebrow001/eyebrow001.mhclo",
        "brow_diffuse": "eyebrows/eyebrow001/eyebrow001.png",
        "lash_mhclo": "eyelashes/eyelashes01/eyelashes01.mhclo",
        "lash_diffuse": "eyelashes/eyelashes01/eyelashes01.png",
        "suit_mhclo": "clothes/male_casualsuit05/male_casualsuit05.mhclo",
        "suit_diffuse": "clothes/male_casualsuit05/male_casualsuit05_diffuse.png",
        "suit_normal": "clothes/male_casualsuit05/male_casualsuit05_normal.png",
        "suit_ao": "clothes/male_casualsuit05/male_casualsuit05_ao.png",
        "shoe_mhclo": "clothes/shoes05/shoes05.mhclo",
        "shoe_diffuse": "clothes/shoes05/shoes05_diffuse.png",
        "shoe_normal": "clothes/shoes05/shoes05_normal.png",
        "shoe_ao": "clothes/shoes05/shoes05_ao.png",
    },
]

if __name__ == "__main__":
    for s in SPECS:
        build_hero(s)
    print("\nAll hero avatars built successfully!")
