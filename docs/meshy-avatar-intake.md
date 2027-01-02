# Staging rigged Meshy avatars

The three Meshy presets in this branch were generated from synthetic reference images. The original source exports stay outside the public bundle. These SHA-256 values identify the inputs tested in Blender 4.3.2.

| Profile | Rigged source | SHA-256 | Runtime key |
| --- | --- | --- | --- |
| f14 | hero_f_v2_rigged.glb | `147b0c1aef3d92a50b0ad44baead353f8b240af337386ab1cce8104bcecb350f` | hero-f |
| m16 | hero_m_v3_rigged.glb | `7e3c7721f1aa46023b744c43dd9fd7dba40e1072e044a4447f5c1f1e82bf5350` | hero-m |
| m04 | hero_m_rigged.glb | `bb63b8c146cdae530d769cf4ae65f6fd78e4d3bc86f22e9d5404ad4ecb434dd4` | m04 |

The other ten draft pairs were built with MPFB and MakeHuman. The older packed visitor fallback comes from Microsoft Rocketbox. See [credits](../public/credits.txt) for attribution. The commands below run locally with an existing export and make no generation requests.

## Stage a new preset

Use a clothed adult character with a single UV-mapped skinned mesh, a neutral A-pose and Meshy's humanoid bone names. Check front and side silhouettes, hands, hairline, visible eyes and garment layering before baking. If the rig includes separate skin or clothing meshes, consolidate those and preserve their weights and material maps first. Check the source texture names in Blender. The importer expects Image_0 for color, Image_1 for metallic and roughness, and normal for the tangent-space normal map.

Record the original file checksum and usage terms with the export. Use distinct synthetic characters across the cast, with a range of skin tones, face shapes, hair textures, builds and clothing. Review the actual face and hair under outdoor and interior lighting. The visitor palette leaves the baked complexion intact.

Set HERO_SRC_DIR to the export directory. For an example using the f04 slot, name the input f04_rigged.glb. Blender, NumPy bundled with Blender, cwebp, dwebp and the repository's Node dependencies are required.

```sh
stage=$(mktemp -d)
export HERO_OUT_DIR="$stage/packed" HERO_DEBUG_DIR="$stage/diagnostics"
blender -b --factory-startup -t 4 --python-exit-code 1 \
  -P scripts/pack-meshy-hero.py -- --profile f04 hero-f 1.70
node scripts/hero-avatar-lod.mjs "$stage/packed/f04.glb" \
  "$stage/f04.glb" "$stage/f04-low.glb"
```

Choose the closest starting fit from hero-f, hero-m or m04. The last argument is standing height in metres. Check elbow bend, wrist height and fingers after retargeting. Adjust the fit in Blender when proportions differ. For a dense or poorly deforming input, retopologize around the eyelids, sleeve cuffs, shoulders, elbows and knees, transfer skin weights and reproject the maps before using the packer. Mesh simplification alone cannot recover missing features.

The packer converts the pose to the game's 15 channels, bakes ambient occlusion and writes a full-resolution master. The second command simplifies each tier with skin and UV constraints. The compact model carries a second index stream for reflections. Preserve the full master for portraits.

## Rebuild existing tiers

Use the original filenames in the table and pass `-- hero-f hero-m m04` to Blender in place of the profile arguments. The two Terrace profiles use the full-resolution masters. The jacket uses the reduced near mesh. The checked-in hero-m has additional hand-adjusted underarm weights. Use it as the source for the m16 compact rebuild to retain those edits.

```sh
node scripts/hero-avatar-lod.mjs --compact \
  public/art/hero-avatars/hero-m.glb "$stage/m16-low.glb"
```

The m16 reduction reserves samples along both sides of the sleeve boundary, the front of each sleeve and the face. Its 480 px color atlas and 96 px surface atlas keep the file below 200 KiB. The compact limits are 2,700 visible triangles and 2,000 reflection triangles.

## Check a candidate

Test in an isolated checkout with the corresponding model IDs and picker portrait. Run `node tests/hero-avatars.mjs`, `node tests/room-wave.mjs`, `node tests/room-dance.mjs` and `node tests/visitor-arrival.mjs`. Watch complete motions in both renderers on desktop and a low-memory phone. Check the same camera at mid-lift, maximum reach and lowering. Inspect both sides of the cuff, shoulder attachment, hands, soles, rider helmets and transitions between models. Update the asset cache revision for changed files and verify the offline package before promotion.
