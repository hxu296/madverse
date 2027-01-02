#!/usr/bin/env python3
"""Pack rigged photoreal PBR UW-Madison Hero Avatar GLBs for Madverse (WebGPU + WebGL 2).

Reads the rigged PBR GLB inputs listed in SPECS from HERO_SRC_DIR
and outputs lean, spec-compliant glTF 2.0 binaries to public/art/hero-avatars/:
  - public/art/hero-avatars/hero-f.glb  (UW-Madison female student)
  - public/art/hero-avatars/hero-m.glb  (UW-Madison male student)

Pipeline steps per avatar:
  1. Import rigged GLB into Blender 4.3.2 (discarding unused auxiliary objects).
  2. Pose the armature cleanly from wide A-pose into Madverse's relaxed neutral standing bind pose
     (arms naturally at sides with slight natural elbow bend, zero shoulder pinch or forearm twist)
     and apply the posed mesh.
  3. Ground feet soles cleanly at y = 0.000, center pelvis Z, convert to Madverse coordinates
     (+X left, +Y up, +Z forward) without mirroring, and extract all 15 Madverse rig joints.
  4. Remap the 24 humanoid bone weights cleanly onto Madverse's exact 15 bone channels (0..14),
     renormalized to sum to 1.0, with foot sole weights anchored cleanly for ground contact.
  5. Bake real Blender Cycles CPU ray-traced Ambient Occlusion (short crevice + contact AO)
     directly onto the posed mesh's native UV layout.
  6. Classify per-vertex material attributes (_REGION, _MIMIC) cleanly for Cinema PBR shading
     (skin SSS, hair anisotropic sheen, Charlie cloth sheen, sneaker dielectric, and per-character
     outfit/hair/skin tinting while preserving neutral-white UW logos and keeping the single-shell
     face 100% artifact-free with zero vertex tearing).
  7. Pack 2048x2048 WebP sRGB Albedo + 1024x1024 WebP Surface (tangent Normal RG + calibrated
     Roughness B + Cycles AO A) into spec-compliant glTF 2.0 .glb with EXT_texture_webp.

For a new local export, see docs/meshy-avatar-intake.md.

Usage:
  /tmp/blender-setup/Blender.app/Contents/MacOS/Blender -b --python-exit-code 1 -P scripts/pack-meshy-hero.py
"""
import bpy
from mathutils import Matrix, Vector
import numpy as np
from collections import defaultdict
from pathlib import Path
import json
import math
import os
import struct
import sys
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = Path(os.environ.get("HERO_SRC_DIR", "/tmp/meshy-hero-v3"))
OUT_DIR = Path(os.environ.get("HERO_OUT_DIR", ROOT / "public" / "art" / "hero-avatars"))
DEBUG_DIR = Path(os.environ.get("HERO_DEBUG_DIR", "/tmp/hero-avatar-cache/meshy_debug"))
OUT_DIR.mkdir(parents=True, exist_ok=True)
DEBUG_DIR.mkdir(parents=True, exist_ok=True)

# Coordinate conversion: Blender (-Y forward, +Z up, +X left) -> Madverse (+Z forward, +Y up, +X left)
CONV = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))

# Exact 15-bone Madverse visitor rig channel order (matches src/life-visitor.js Visitor constructor!)
JOINT_NAMES = [
    "Pelvis", "Chest", "Head",
    "R Thigh", "R Calf", "R Foot", "R UpperArm", "R Forearm",
    "L Thigh", "L Calf", "L Foot", "L UpperArm", "L Forearm",
    "R Hand", "L Hand",
]

MESHY_TO_MADVERSE = {
    "Hips": 0,
    "Spine": 1, "Spine01": 1, "Spine02": 1, "neck": 1,
    "LeftShoulder": 1, "RightShoulder": 1,
    "Head": 2, "head_end": 2, "headfront": 2,
    "RightUpLeg": 3, "RightLeg": 4, "RightFoot": 5, "RightToeBase": 5,
    "RightArm": 6, "RightForeArm": 7,
    "LeftUpLeg": 8, "LeftLeg": 9, "LeftFoot": 10, "LeftToeBase": 10,
    "LeftArm": 11, "LeftForeArm": 12,
    "RightHand": 13,
    "LeftHand": 14,
}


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


def image_to_rgba(img) -> np.ndarray:
    """Read a Blender image into float32 (H, W, 4) top-down (row 0 = top)."""
    w, h = img.size
    arr = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(arr)
    return arr.reshape((h, w, 4))[::-1].copy()


def resize_rgba(arr: np.ndarray, out_h: int, out_w: int) -> np.ndarray:
    h, w, _ = arr.shape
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


def save_webp(arr: np.ndarray, out_webp: Path, quality: int = 86, alpha_q: int = 92):
    H, W, _ = arr.shape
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
        cmd = ["cwebp", "-quiet", "-q", str(quality), "-alpha_q", str(alpha_q), "-m", "5", str(tmp_png), "-o", str(out_webp)]
        subprocess.run(cmd, check=True)
    finally:
        if tmp_png.exists():
            tmp_png.unlink()


def rotate_pose_bone_world(arm_obj, bone_name: str, world_axis: Vector, angle_rad: float):
    """Apply an incremental world-space rotation to a pose bone cleanly."""
    pb = arm_obj.pose.bones[bone_name]
    pb.rotation_mode = "QUATERNION"
    bpy.context.view_layer.update()
    # Current bone world rotation matrix (3x3)
    arm_rot = arm_obj.matrix_world.to_3x3().normalized()
    bone_world = arm_rot @ pb.matrix.to_3x3().normalized()
    # World rotation delta mapped into bone's local space
    delta_world = Matrix.Rotation(angle_rad, 3, world_axis.normalized())
    delta_local = bone_world.inverted() @ delta_world @ bone_world
    pb.rotation_quaternion = (pb.rotation_quaternion.to_matrix() @ delta_local).to_quaternion()
    bpy.context.view_layer.update()


def pose_to_neutral_bind(arm_obj, spec: dict):
    """Relax wide A-pose arms down into Madverse's neutral standing bind pose (~10 deg off vertical)
    so runtime shoulder/armpit skinning has zero pinch and forearms never twist."""
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
    bpy.context.view_layer.update()

    # In Blender space (+X left, -Y forward, +Z up):
    # Rotating LeftArm around +Y by +angle moves -Z toward -X (downward/inward toward hips)!
    # Verify: rotY(+a) * (x, 0, z) = (x*cos + z*sin, 0, -x*sin + z*cos).
    # For LeftArm pointing (+0.10, 0, -0.22): z < 0 -> x' = +0.10*cos - 0.22*sin (smaller X = closer to body!).
    ua_deg = spec["upper_arm_in_deg"]
    fa_deg = spec["forearm_in_deg"]
    elbow_fwd_deg = spec["elbow_fwd_deg"]

    # Bring both arms cleanly down alongside hips
    rotate_pose_bone_world(arm_obj, "LeftArm", Vector((0.0, 1.0, 0.0)), math.radians(ua_deg))
    rotate_pose_bone_world(arm_obj, "RightArm", Vector((0.0, 1.0, 0.0)), math.radians(-ua_deg))

    # Align forearms gently straight/inward with slight natural forward elbow curve
    rotate_pose_bone_world(arm_obj, "LeftForeArm", Vector((0.0, 1.0, 0.0)), math.radians(fa_deg))
    rotate_pose_bone_world(arm_obj, "RightForeArm", Vector((0.0, 1.0, 0.0)), math.radians(-fa_deg))
    rotate_pose_bone_world(arm_obj, "LeftForeArm", Vector((1.0, 0.0, 0.0)), math.radians(-elbow_fwd_deg))
    rotate_pose_bone_world(arm_obj, "RightForeArm", Vector((1.0, 0.0, 0.0)), math.radians(-elbow_fwd_deg))

    # Image-to-3D generators tend to stretch arms and enlarge hands. Shorten the upper
    # arm and forearm along their length (thickness unchanged) and shrink the hand
    # uniformly. Children ignore parent scale so each segment is scaled exactly once
    # while still following the shortened parent's tail.
    upper, forearm, hand = spec["arm_scale"]
    for side in ("Left", "Right"):
        arm_obj.data.bones[f"{side}ForeArm"].inherit_scale = "NONE"
        arm_obj.data.bones[f"{side}Hand"].inherit_scale = "NONE"
        arm_obj.pose.bones[f"{side}Arm"].scale = (1.0, upper, 1.0)
        arm_obj.pose.bones[f"{side}ForeArm"].scale = (1.0, forearm, 1.0)
        arm_obj.pose.bones[f"{side}Hand"].scale = (hand, hand, hand)

    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.view_layer.update()


def bake_cycles_ao(mesh_obj, size: int = 1024) -> np.ndarray:
    """Bake real Blender 4.3.2 Cycles CPU ray-traced Ambient Occlusion onto the posed mesh."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 2
    scene.cycles.diffuse_bounces = 1
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = False
    scene.render.bake.use_pass_color = True
    scene.render.bake.margin = 6
    scene.render.bake.margin_type = "EXTEND"
    scene.render.bake.use_clear = True

    ao_img = bpy.data.images.new("_CyclesAO", width=size, height=size, alpha=False, float_buffer=True)
    ao_img.colorspace_settings.name = "Non-Color"
    ao_img.pixels.foreach_set(np.ones(size * size * 4, dtype=np.float32))

    mat_ao = bpy.data.materials.new("_CyclesAOBakeMat")
    mat_ao.use_nodes = True
    nt = mat_ao.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new("ShaderNodeOutputMaterial")
    emit_n = nt.nodes.new("ShaderNodeEmission")
    ao_short = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao_short.samples = 8
    ao_short.inputs["Distance"].default_value = 0.032
    ao_med = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao_med.samples = 12
    ao_med.inputs["Distance"].default_value = 0.140
    mix_n = nt.nodes.new("ShaderNodeMix")
    mix_n.data_type = "FLOAT"
    mix_n.inputs["Factor"].default_value = 0.50
    tex_n = nt.nodes.new("ShaderNodeTexImage")
    tex_n.image = ao_img
    nt.nodes.active = tex_n
    nt.links.new(ao_short.outputs["AO"], mix_n.inputs["A"])
    nt.links.new(ao_med.outputs["AO"], mix_n.inputs["B"])
    nt.links.new(mix_n.outputs["Result"], emit_n.inputs["Color"])
    nt.links.new(emit_n.outputs["Emission"], out_n.inputs["Surface"])

    prev_mats = list(mesh_obj.data.materials)
    mesh_obj.data.materials.clear()
    mesh_obj.data.materials.append(mat_ao)

    for o in bpy.data.objects:
        vis = o == mesh_obj
        o.hide_render = not vis
        o.hide_viewport = not vis

    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    print(f"    Cycles AO baking {mesh_obj.name} ({len(mesh_obj.data.polygons)} tris) at {size}x{size}...", flush=True)
    bpy.ops.object.bake(type="EMIT")

    mesh_obj.data.materials.clear()
    for pm in prev_mats:
        mesh_obj.data.materials.append(pm)

    arr = np.empty(size * size * 4, dtype=np.float32)
    ao_img.pixels.foreach_get(arr)
    bpy.data.images.remove(ao_img)
    ao_2d = arr.reshape((size, size, 4))[::-1, :, 0].copy()
    # Keep Cycles AO rich and luminous (never crushed black on dark clothing)
    return np.clip(0.42 + 0.58 * ao_2d, 0.42, 1.0)


def write_glb(out_path: Path, meta: dict, positions, normals, uvs, regions, joint_ids, weights, mimic, indices, albedo_webp: bytes, surface_webp: bytes):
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
    ibm = np.tile(np.eye(4, dtype="<f4"), (15, 1, 1))

    chunks, views = [], []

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
    bv_uv  = add_view(uv_arr.tobytes(), 34962)
    bv_jid = add_view(jid_arr.tobytes(), 34962)
    bv_wgt = add_view(wgt_arr.tobytes(), 34962)
    bv_reg = add_view(reg_arr.tobytes(), 34962)
    bv_mim = add_view(mim_arr.tobytes(), 34962)
    bv_idx = add_view(idx_arr.tobytes(), 34963)
    bv_ibm = add_view(ibm.tobytes())
    bv_alb = add_view(albedo_webp)
    bv_srf = add_view(surface_webp)

    bin_blob = b"".join(chunks)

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
            "generator": "Madverse Cinema Hero Avatar Packer (Blender 4.3.2 + Cycles AO)",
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
                "roughnessFactor": 0.68,
            },
            "normalTexture": {"index": 1},
            "alphaMode": "OPAQUE",
            "doubleSided": False,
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
            {"bufferView": bv_uv,  "componentType": 5126, "count": nv, "type": "VEC2"},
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
    json_bytes += b" " * ((-len(json_bytes)) % 4)
    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_blob)

    with open(out_path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_len))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(bin_blob), 0x004E4942))
        f.write(bin_blob)


def pack_hero(spec: dict):
    clear_scene()
    hero_id = spec["id"]
    female = spec.get("fit", hero_id) == "hero-f"
    src_path = SRC_DIR / spec["src"]
    print(f"\n=== Packing Photoreal Hero Avatar: {hero_id} from {src_path.name} ===", flush=True)
    bpy.ops.import_scene.gltf(filepath=str(src_path))

    rigs = [o for o in bpy.data.objects if o.type == "ARMATURE"]
    meshes = [o for o in bpy.data.objects if o.type == "MESH" and o.find_armature()]
    if len(rigs) != 1 or len(meshes) != 1:
        raise ValueError(f"{hero_id}: expected one armature and one consolidated skinned mesh")
    arm_obj, mesh_obj = rigs[0], meshes[0]
    missing = set(MESHY_TO_MADVERSE).difference({"headfront"}, arm_obj.data.bones.keys())
    if missing or not mesh_obj.data.uv_layers.active or mesh_obj.find_armature() != arm_obj:
        raise ValueError(f"{hero_id}: expected one skinned UV mesh with the Meshy rig, missing {sorted(missing)}")
    # Delete any auxiliary objects (e.g., Icosphere)
    for o in list(bpy.data.objects):
        if o not in (arm_obj, mesh_obj):
            bpy.data.objects.remove(o, do_unlink=True)

    # Extract PBR source images before baking
    albedo_img = bpy.data.images.get("Image_0")
    mr_img = bpy.data.images.get("Image_1")
    norm_img = bpy.data.images.get("normal")
    assert albedo_img and mr_img and norm_img, f"Missing expected PBR images in {src_path}"

    albedo_arr = image_to_rgba(albedo_img)  # 2048x2048 sRGB top-down
    mr_arr = image_to_rgba(mr_img)          # 2048x2048 Non-Color (G = roughness)
    norm_arr = image_to_rgba(norm_img)      # 2048x2048 Non-Color (RG = tangent normal)
    albedo_arr[:, :, 3] = 1.0

    # 1. Pose armature from A-pose -> relaxed Madverse neutral bind pose
    pose_to_neutral_bind(arm_obj, spec)

    # Read posed bone world positions into plain Vectors BEFORE Cycles bake updates depsgraph
    dg = bpy.context.evaluated_depsgraph_get()
    arm_ev = arm_obj.evaluated_get(dg)
    mesh_ev = mesh_obj.evaluated_get(dg)
    posed_heads = {pb.name: (arm_ev.matrix_world @ pb.head).copy() for pb in arm_ev.pose.bones}
    _ua = (posed_heads["LeftForeArm"] - posed_heads["LeftArm"]).length
    _fa = (posed_heads["LeftHand"] - posed_heads["LeftForeArm"]).length
    print(f"  Posed arm segments (pre-normalise): upper={_ua:.3f} fore={_fa:.3f}", flush=True)

    def pose_head_bl(bname: str) -> Vector:
        return posed_heads[bname]

    # Bake posed vertex positions directly into mesh_obj and remove Armature modifier cleanly
    posed_me = mesh_ev.to_mesh()
    posed_coords = [mesh_ev.matrix_world @ v.co for v in posed_me.vertices]
    mesh_ev.to_mesh_clear()

    for mod in list(mesh_obj.modifiers):
        mesh_obj.modifiers.remove(mod)
    mesh_obj.parent = None
    mesh_obj.matrix_world = Matrix.Identity(4)
    for v, co in zip(mesh_obj.data.vertices, posed_coords):
        v.co = co
    mesh_obj.data.update()

    # 2. Bake real Blender Cycles CPU ray-traced Ambient Occlusion on the posed mesh!
    cycles_ao = bake_cycles_ao(mesh_obj, size=1024)
    print(f"  Cycles AO baked: min={cycles_ao.min():.3f}, p10={float(np.percentile(cycles_ao,10)):.3f}, mean={cycles_ao.mean():.3f}", flush=True)

    # 3. Compute exact ground min_y and pelvis_z in Madverse coordinates (+X left, +Y up, +Z forward)
    me = mesh_obj.data
    mad_verts = [CONV @ v.co for v in me.vertices]
    min_y = min(p.y for p in mad_verts)
    max_y_raw = max(p.y for p in mad_verts)
    # Normalize height gently if needed (target exact realistic height: 1.66m female, 1.78m male)
    scale_h = spec["target_height"] / (max_y_raw - min_y)
    pelvis_mad = CONV @ pose_head_bl("Hips")
    pelvis_z = pelvis_mad.z

    def to_mad(pt_bl: Vector) -> tuple:
        p = CONV @ pt_bl
        return (
            round(float(p.x * scale_h), 6),
            round(float((p.y - min_y) * scale_h), 6),
            round(float((p.z - pelvis_z) * scale_h), 6),
        )

    def v_mad(pt_bl: Vector) -> Vector:
        t = to_mad(pt_bl)
        return Vector(t)

    # Compute Madverse 15-bone joint coordinates from posed armature + hand mesh centroids
    vg_names = [g.name for g in mesh_obj.vertex_groups]
    vg_index = {name: i for i, name in enumerate(vg_names)}

    def hand_fingertip_joints(side_prefix: str):
        wrist_v = v_mad(pose_head_bl(f"{side_prefix}Hand"))
        gid = vg_index.get(f"{side_prefix}Hand")
        pts = []
        if gid is not None:
            for v in me.vertices:
                for g in v.groups:
                    if g.group == gid and g.weight > 0.5:
                        pts.append(v_mad(v.co))
        palm_offset = 0.074
        if pts:
            # Find farthest vertices from wrist along hand axis
            farthest = sorted(pts, key=lambda p: (p - wrist_v).length, reverse=True)[:12]
            tip = sum(farthest, Vector()) / len(farthest)
            axis = (tip - wrist_v)
            if axis.length > 0.02:
                palm_offset = axis.length * 0.45
                axis.normalize()
            else:
                axis = Vector((0.0, -1.0, 0.0))
        else:
            axis = Vector((0.0, -1.0, 0.0))
        f2 = wrist_v + axis * palm_offset
        # Thumbs/index forward (+Z), pinky back (-Z) -> Finger4 - Finger1 points -Z cleanly
        fwd = Vector((0.0, 0.0, 1.0))
        f1 = f2 + fwd * 0.022
        f4 = f2 - fwd * 0.022
        return (
            tuple(round(x, 6) for x in f1),
            tuple(round(x, 6) for x in f2),
            tuple(round(x, 6) for x in f4),
        )

    l_f1, l_f2, l_f4 = hand_fingertip_joints("Left")
    r_f1, r_f2, r_f4 = hand_fingertip_joints("Right")

    neck_v = v_mad(pose_head_bl("neck"))
    head_v = v_mad(pose_head_bl("Head"))
    head_end_v = v_mad(pose_head_bl("head_end"))
    head_pivot = neck_v.lerp(head_v, 0.45)
    # Estimate eye height & forward Z cleanly from head height
    eye_y = float(head_v.y + (head_end_v.y - head_v.y) * 0.44)
    head_front_z = max(
        (v_mad(v.co).z for v in me.vertices if abs(v_mad(v.co).x) < 0.05 and abs(v_mad(v.co).y - eye_y) < 0.03),
        default=float(head_v.z + 0.09),
    )
    eye_z = float(head_front_z - 0.015)

    l_foot_v = v_mad(pose_head_bl("LeftFoot"))
    r_foot_v = v_mad(pose_head_bl("RightFoot"))
    l_toe_v = Vector((l_foot_v.x, 0.022, l_foot_v.z + 0.125))
    r_toe_v = Vector((r_foot_v.x, 0.022, r_foot_v.z + 0.125))

    joints = {
        "Pelvis": to_mad(pose_head_bl("Hips")),
        "Head": tuple(round(x, 6) for x in head_pivot),
        "REye": (-0.031, round(eye_y, 6), round(eye_z, 6)),
        "LEye": (+0.031, round(eye_y, 6), round(eye_z, 6)),
        "L Thigh": to_mad(pose_head_bl("LeftUpLeg")),
        "L Calf": to_mad(pose_head_bl("LeftLeg")),
        "L Foot": to_mad(pose_head_bl("LeftFoot")),
        "L Toe0": tuple(round(x, 6) for x in l_toe_v),
        "L UpperArm": to_mad(pose_head_bl("LeftArm")),
        "L Forearm": to_mad(pose_head_bl("LeftForeArm")),
        "L Hand": to_mad(pose_head_bl("LeftHand")),
        "L Finger1": l_f1,
        "L Finger2": l_f2,
        "L Finger4": l_f4,
        "R Thigh": to_mad(pose_head_bl("RightUpLeg")),
        "R Calf": to_mad(pose_head_bl("RightLeg")),
        "R Foot": to_mad(pose_head_bl("RightFoot")),
        "R Toe0": tuple(round(x, 6) for x in r_toe_v),
        "R UpperArm": to_mad(pose_head_bl("RightArm")),
        "R Forearm": to_mad(pose_head_bl("RightForeArm")),
        "R Hand": to_mad(pose_head_bl("RightHand")),
        "R Finger1": r_f1,
        "R Finger2": r_f2,
        "R Finger4": r_f4,
    }
    assert joints["R Thigh"][0] < 0 < joints["L Thigh"][0], f"Bad handedness: {joints['R Thigh']} vs {joints['L Thigh']}"
    print(f"  Posed wrists: L={joints['L Hand']} R={joints['R Hand']} (head={joints['Head']}, eyeY={eye_y:.3f})", flush=True)

    # 4. Precompute per-vertex skinning (15 Madverse channels) + semantic classification from bone weights,
    #    3D position, and sampled albedo color!
    me.calc_loop_triangles()
    uv_layer = me.uv_layers.active.data
    AH, AW, _ = albedo_arr.shape

    # Compute average UV per vertex for robust albedo sampling
    vert_uvs = defaultdict(list)
    for poly in me.polygons:
        for li in poly.loop_indices:
            vert_uvs[me.loops[li].vertex_index].append((float(uv_layer[li].uv.x), float(uv_layer[li].uv.y)))

    def sample_rgb(u: float, v: float):
        cx = int(np.clip(round(u * (AW - 1)), 0, AW - 1))
        cy = int(np.clip(round((1.0 - v) * (AH - 1)), 0, AH - 1))
        px = albedo_arr[cy, cx]
        return float(px[0]), float(px[1]), float(px[2])

    pelvis_y = joints["Pelvis"][1]
    neck_y = float(neck_v.y)
    head_y = float(head_v.y)
    head_cz = float(head_v.z)
    waist_y = pelvis_y + (0.04 if female else 0.02)

    v_skin = {}
    v_class = {}
    class_counts = defaultdict(int)
    for v in me.vertices:
        pos = to_mad(v.co)
        # Remap 24 bone weights -> 15 Madverse channels
        ch_w = defaultdict(float)
        raw_w = {}
        for g in v.groups:
            if g.group < len(vg_names) and g.weight > 0.0:
                bname = vg_names[g.group]
                raw_w[bname] = g.weight
                ch = MESHY_TO_MADVERSE.get(bname)
                if ch is not None:
                    ch_w[ch] += g.weight

        # Foot sole anchor for Madverse shoe() ground contact solver!
        if pos[1] < 0.072:
            fch = 10 if pos[0] > 0.0 else 5
            jid, w8 = (fch, 0, 0, 0), (255, 0, 0, 0)
        elif ch_w:
            top4 = sorted(ch_w.items(), key=lambda kv: -kv[1])[:4]
            tot = sum(val for _, val in top4)
            j_ids = [0, 0, 0, 0]
            w_u8 = [0, 0, 0, 0]
            for idx, (ch, val) in enumerate(top4):
                j_ids[idx] = ch
                w_u8[idx] = int(round(255.0 * val / max(1e-6, tot)))
            w_u8[0] += 255 - sum(w_u8)
            jid, w8 = tuple(j_ids), tuple(w_u8)
        else:
            jid, w8 = (1, 0, 0, 0), (255, 0, 0, 0)
        v_skin[v.index] = (pos, jid, w8)

        # Sample RGB at vertex UV
        uvs_v = vert_uvs.get(v.index)
        r, g, b = sample_rgb(*uvs_v[0]) if uvs_v else (0.5, 0.5, 0.5)
        lum = 0.299 * r + 0.587 * g + 0.114 * b

        hand_w = raw_w.get("LeftHand", 0.0) + raw_w.get("RightHand", 0.0)
        foot_w = raw_w.get("LeftFoot", 0.0) + raw_w.get("RightFoot", 0.0) + raw_w.get("LeftToeBase", 0.0) + raw_w.get("RightToeBase", 0.0)
        head_w = raw_w.get("Head", 0.0) + raw_w.get("head_end", 0.0) + raw_w.get("headfront", 0.0)
        leg_w = raw_w.get("LeftUpLeg", 0.0) + raw_w.get("RightUpLeg", 0.0) + raw_w.get("LeftLeg", 0.0) + raw_w.get("RightLeg", 0.0)

        is_skin_rgb = (r > 0.42) and (r > b + 0.03) and (g > 0.28) and (lum > 0.34) and ((r - g) < 0.24)
        is_dark_hair_rgb = (lum < 0.34) and ((r - g) < 0.14) and ((r - b) < 0.18) and (b < 0.26)
        is_cardinal_rgb = (r > 0.34) and ((r - g) > 0.14) and ((r - b) > 0.10)

        # Classify material region cleanly:
        if foot_w > 0.35 or pos[1] < 0.112:
            cls = "shoe"
        elif hand_w > 0.28 or (pos[1] < waist_y + 0.12 and abs(pos[0]) > 0.19 and is_skin_rgb):
            cls = "hand_skin"
        elif head_w > 0.28 or pos[1] > head_y - 0.02:
            # Hair vs face skin on head
            if is_dark_hair_rgb and (pos[1] > eye_y + 0.025 or pos[2] < head_cz + 0.015 or abs(pos[0]) > 0.062):
                cls = "hair"
            else:
                cls = "face_skin"
        elif female and pos[1] > neck_y - 0.075 and abs(pos[0]) < 0.14 and is_dark_hair_rgb and not is_cardinal_rgb:
            # Female wavy shoulder-length hair resting on collar/upper back
            cls = "hair"
        elif pos[1] > neck_y - 0.045 and abs(pos[0]) < 0.095 and is_skin_rgb:
            cls = "neck_skin"
        elif leg_w > 0.45 or (pos[1] < waist_y and (b >= r - 0.04) and lum < 0.48):
            cls = "jeans"
        else:
            # Upper garment: distinguish inner Badger Cardinal tee on male from outer overshirt
            if (not female) and is_cardinal_rgb and abs(pos[0]) < 0.115 and pos[2] > head_cz + 0.01:
                cls = "inner_tee"
            else:
                cls = "upper"

        v_class[v.index] = cls
        class_counts[cls] += 1

    print("  Vertex classes:", dict(class_counts), flush=True)

    # 5. Calibrate 1024x1024 Surface Texture: Meshy tangent Normal (RG) + Calibrated Roughness (B) + Cycles AO (A)
    SH, SW = 1024, 1024
    norm_s = resize_rgba(norm_arr, SH, SW)
    mr_s = resize_rgba(mr_arr, SH, SW)
    alb_s = resize_rgba(albedo_arr, SH, SW)

    # Calibrate roughness per material appearance in UV space so cloth is genuinely matte & skin is velvety
    raw_rough = mr_s[:, :, 1]
    lum_s = 0.299 * alb_s[:, :, 0] + 0.587 * alb_s[:, :, 1] + 0.114 * alb_s[:, :, 2]
    r_s, g_s, b_s = alb_s[:, :, 0], alb_s[:, :, 1], alb_s[:, :, 2]
    is_skin_px = (r_s > 0.42) & (r_s > b_s + 0.03) & (g_s > 0.28) & (lum_s > 0.34) & ((r_s - g_s) < 0.24)
    is_hair_px = (lum_s < 0.30) & ((r_s - g_s) < 0.12) & (b_s < 0.22)
    is_cloth_px = (~is_skin_px) & (~is_hair_px)

    # Lift cloth roughness cleanly into [0.76, 0.90] (zero plastic sheen!), skin to [0.38, 0.52], hair to [0.34, 0.46]
    cal_rough = np.where(
        is_cloth_px,
        np.clip(raw_rough * 0.40 + 0.56, 0.74, 0.92),
        np.where(is_skin_px, np.clip(raw_rough * 0.45 + 0.22, 0.36, 0.54), np.clip(raw_rough * 0.50 + 0.14, 0.32, 0.48)),
    )

    surface = np.empty((SH, SW, 4), dtype=np.float32)
    surface[:, :, 0:2] = np.clip(norm_s[:, :, 0:2], 0.0, 1.0)
    surface[:, :, 2] = cal_rough
    surface[:, :, 3] = cycles_ao

    # 6. Emit unified glTF geometry buffers
    positions, normals, uvs, regions = [], [], [], []
    joint_ids, weights, mimic, indices = [], [], [], []
    pt_map = {}

    nrm_m = CONV.to_3x3().inverted().transposed()
    for tri in me.loop_triangles:
        for li in tri.loops:
            vi = me.loops[li].vertex_index
            pos, jid, w8 = v_skin[vi]
            cls = v_class[vi]
            u, v_c = float(uv_layer[li].uv.x), float(uv_layer[li].uv.y)
            n_vec = (nrm_m @ me.corner_normals[li].vector).normalized()
            if n_vec.length < 0.5:
                n_vec = Vector((0.0, 1.0, 0.0))

            if cls == "face_skin":
                reg, vmim = 1, (0, 0, 0, 0)
            elif cls == "hair":
                reg, vmim = 2, (0, 0, 0, 0)
            elif cls in ("hand_skin", "neck_skin"):
                reg, vmim = 0, (0, 0, 0, 102)
            elif cls == "shoe":
                reg, vmim = 0, (0, 0, 255, 0)
            elif cls == "jeans":
                reg, vmim = 0, (0, 140, 0, 0)
            elif cls == "inner_tee":
                reg, vmim = 0, (0, 200, 0, 0)
            else:  # upper garment
                reg, vmim = 0, (255, 232, 0, 0)

            n_key = (round(n_vec.x, 4), round(n_vec.y, 4), round(n_vec.z, 4))
            uv_key = (round(u, 5), round(v_c, 5))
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

    nv = len(positions) // 3
    nt = len(indices) // 3
    assert nv < 65535, f"Vertex count {nv} exceeds uint16 index limit"

    # 7. Encode lean WebP textures (2048x2048 Albedo + 1024x1024 Normal/Rough/AO)
    alb_path = DEBUG_DIR / f"{hero_id}-albedo.webp"
    srf_path = DEBUG_DIR / f"{hero_id}-surface.webp"
    ao_path = DEBUG_DIR / f"{hero_id}-cycles-ao.webp"
    save_webp(albedo_arr, alb_path, quality=86, alpha_q=92)
    save_webp(surface, srf_path, quality=88, alpha_q=94)
    ao_vis = np.repeat(cycles_ao[:, :, None], 4, axis=2); ao_vis[:, :, 3] = 1.0
    save_webp(ao_vis, ao_path, quality=90)
    albedo_bytes = alb_path.read_bytes()
    surface_bytes = srf_path.read_bytes()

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
        "cyclesAO": True,
    }
    glb_path = OUT_DIR / f"{hero_id}.glb"
    write_glb(glb_path, meta, positions, normals, uvs, regions, joint_ids, weights, mimic, indices, albedo_bytes, surface_bytes)
    print(
        f"  Wrote {glb_path}: {glb_path.stat().st_size:,} bytes "
        f"({nv} verts, {nt} tris, height={max(positions[1::3]):.3f}m, "
        f"albedo={len(albedo_bytes):,}, surface={len(surface_bytes):,})",
        flush=True,
    )


SPECS = [
    {
        "id": "hero-f",
        "src": "hero_f_v2_rigged.glb",
        "target_height": 1.700,
        "upper_arm_in_deg": 15.0,
        "forearm_in_deg": 12.0,
        "elbow_fwd_deg": 5.0,
        "arm_scale": (0.92, 0.81, 0.78),
    },
    {
        "id": "hero-m",
        "src": "hero_m_v3_rigged.glb",
        "target_height": 1.880,
        "upper_arm_in_deg": 14.0,
        "forearm_in_deg": 10.0,
        "elbow_fwd_deg": 5.0,
        "arm_scale": (0.88, 0.86, 0.90),
    },
]

if __name__ == "__main__":
    requested = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    jacket = {
        "id": "m04",
        "src": "hero_m_rigged.glb",
        "target_height": 1.80,
        "upper_arm_in_deg": 16.0,
        "forearm_in_deg": 10.0,
        "elbow_fwd_deg": 5.0,
        "arm_scale": (0.88, 0.86, 0.88),
    }
    specs = {spec["id"]: spec for spec in [*SPECS, jacket]}
    if requested[:1] == ["--profile"]:
        # Stage new bodies outside the shipping tree. The fit is a starting
        # point for proportions, never a replacement for visual review.
        import re
        if len(requested) != 4:
            raise ValueError("Expected --profile <id> <fit> <height in metres>")
        _, profile, fit, height = requested
        if fit not in specs or not re.fullmatch(r"[fm][0-9]{2}", profile) or not 0 < float(height) < math.inf:
            raise ValueError("Expected a profile ID, an existing fit and a standing height in metres")
        if OUT_DIR.resolve().is_relative_to((ROOT / "public").resolve()):
            raise ValueError("Set HERO_OUT_DIR outside public for unreviewed profiles")
        specs[profile] = dict(specs[fit], id=profile, src=profile+"_rigged.glb", fit=fit,
                              target_height=float(height))
        requested = [profile]
    for hero_id in requested or [spec["id"] for spec in SPECS]:
        pack_hero(specs[hero_id])
    print("\nAll photoreal Hero Avatars packed successfully!")
