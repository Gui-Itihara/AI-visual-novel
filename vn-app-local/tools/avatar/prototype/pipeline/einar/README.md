# Einar Blender → glTF experimental pipeline

These scripts prepare a **copy** of the Blender Studio Einar scene for an experimental GLB. They do not replace the production avatar or add the model to the application.

## Asset and license

Source: Blender Studio, **Einar Rig, version 1**. Required credit: **“Einar Rig (CC-BY) Blender Foundation | studio.blender.org”**. The source `.blend`, textures, and generated GLB are intentionally kept outside this scripts directory; obtain the asset from Blender Studio and retain its license/attribution with any permitted use. Do not treat this script folder as a redistribution of the character asset.

## Prepare a working copy

Use Blender **5.3.1**. Copy the original `.blend` and its texture directory into an isolated work folder, resolve its relative texture paths, and save that copy as `einar_working.blend`. Do not point these scripts at the only/original asset. The scripts derive output paths from the working `.blend` directory and create `bakes/` there.

Run from the application repository root in PowerShell:

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
$work = '.scratch-analysis\einar-export'
$scripts = 'tools\avatar\prototype\pipeline\einar'
& $blender -b "$work\einar_working.blend" --python "$scripts\bake_face.py"
& $blender -b "$work\einar_working.blend" --python "$scripts\bake_visible_objects.py"
& $blender -b "$work\einar_working.blend" --python "$scripts\bake_key_pbr.py"
& $blender -b "$work\einar_working.blend" --python "$scripts\bake_eye_uv.py"
& $blender -b "$work\einar_working.blend" --python "$scripts\tint_hair_texture.py"
& $blender -b "$work\einar_working.blend" --python "$scripts\make_baked_glb.py"
```

`bake_eye_uv.py` creates and saves a non-overlapping `GLTFAtlas` on the working copy. `make_baked_glb.py` strips the old eye UV layers **only in its loaded export copy** before writing `einar_baked_experimental.glb`. Hair curves become two crossed, tapered ribbons per strand and are weighted to the head bone.

## Inspect and render

```powershell
$glb = '.scratch-analysis\einar-export\einar_baked_experimental.glb'
python "$scripts\inspect_glb.py" $glb
python "$scripts\inspect_glb_images.py" $glb
node "$scripts\test_three.mjs" $glb
& $blender -b --python "$scripts\render_baked.py" -- $glb 'tools\avatar\prototype\renders'
```

The Node check uses the project's installed Three.js `GLTFLoader` and validates hierarchy, geometry, skins, morph targets, and material/texture objects. Node has no browser image decoder here, so that script stubs decoded texture pixels; it is **not** a texture-pixel or browser-render test. Use the prototype route for a real browser render when browser access is available.

`inspect_rig.py` writes `rig_analysis.json` next to the working `.blend`. Bake scripts use Cycles at one sample with direct/indirect lighting disabled for color maps; this is a reproducibility/size compromise and should be reviewed if the bake is reused for production.
