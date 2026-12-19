# Human avatar prototype

This is an isolated authoring target. It does not replace `public/models/map-avatar-rigged.glb` or touch map movement.

## Current artifact

- `public/models/avatar-prototype/human-prototype.glb` — local GLB loaded automatically by `/avatar-prototype`.
- `public/models/avatar-prototype/human-prototype.blend` — Blender source scene.
- `tools/avatar/prototype/create_prototype.py` — repeatable MPFB2 scene and GLB generator (Blender 5.3.1).
- `tools/avatar/prototype/renders/` — front, profile, back, quarter, and face inspection renders. Run `tools/avatar/prototype/render_views.py` after generation to refresh them.
- `public/models/avatar-prototype/hsrd100-hsr0042-poc.glb` — separate photogrammetry proof, selectable at `/avatar-prototype?model=hsrd100`; attribution is in the same public folder.
- `tools/avatar/prototype/hsrd100-hsr0042-poc.blend` and `create_hsrd100_poc.py` — isolated Blender source scene and repeatable import/material/export pass for that scan. The source download is kept under `.scratch-analysis/human-scan-poc/scan/` and is not copied into the app.
- `tools/avatar/prototype/ETAPA_A_PERSONAGENS_REALISTAS.md` — comparison of candidate base models, component resources, licenses, compatibility and the proof's limits.
- `public/models/avatar-prototype/human-modular-prototype.glb` and `tools/avatar/prototype/human-modular-prototype.blend` — isolated proof with two independent rigged choices for tops, trousers, shoes, hair and beards.
- `tools/avatar/prototype/create_modular_prototype.py` — repeatable generator for the modular GLB, including idle/walk clips.
- `/avatar-modular-prototype` — Three.js component and animation inspection page; the prototype and its limitations are documented in `tools/avatar/prototype/ETAPA_B_COMPONENTES_RIGGING.md`.

The GLB uses MPFB2's CC0 MakeHuman basemesh and the CC0 MakeHuman system assets for skin, eyes, hair and clothing. MPFB2 source code is GPL-3.0-or-later; the downloaded character assets are CC0. The original licenses and attribution notes are published by [MPFB2](https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md) and [MakeHuman asset packs](https://static.makehumancommunity.org/assets/assetpacks.html). No service is called while the app renders the model.

## Rebuilding

Install MPFB2 2.0.18 in Blender 5.3.1 and install the CC0 MakeHuman system assets. The authoring script expects MPFB2 to be enabled as `bl_ext.user_default.mpfb`; it does not edit the global Blender profile. From the `vn-app-local` directory:

```powershell
$env:BLENDER_USER_RESOURCES = (Resolve-Path '.scratch-analysis\blender-user').Path
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --factory-startup --python tools\avatar\prototype\create_prototype.py
```

## Visual assessment and limits

The exported file is about 29.4 MB and contains roughly 28.9k vertex instances, 48.8k triangles, one humanoid skin, six embedded image assets, and no baked walk/idle animation. The base carries 18 unique phenotype/body macro shapes (repeated across six material primitives), not facial expression shapes. It is a useful integration scaffold and has more complete anatomy than the old map avatar, but it is **not** AAA-realistic and does not meet the requested face-quality bar. The source renders show a smooth, mannequin-like face and hair, weak shirt fit, and limited surface detail. The available CC0 skin is a MakeHuman UV texture. A test applying it to Blender Studio's separate CC0 realistic body mesh showed UV-layout mismatch, so that mesh was not substituted in the exported character. There is no baked walk/idle clip in this GLB.

Blender Studio's [Human Base Meshes v1.4.1](https://www.blender.org/download/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip) was examined as another CC0 source. It improves the sculpted body form, but its UVs do not line up with the available skin map and its bundle is an untextured sculpting base, not a finished, rigged, clothed digital human. It remains a better starting point for a dedicated sculpt/retopology/texture stage than using the current output as a final avatar.

To reach the stated quality, the next source asset needs a licensed, high-resolution scanned or professionally sculpted head/body with matching albedo, roughness and normal maps (plus groom or quality hair mesh), then a proper game rig, skin weights, facial blendshapes and a Three.js export pass. Blender can author and integrate it, but a Python script cannot generate the missing photographic anatomy and textures from this base without producing the stylized result the brief rejects.

The HSRD-100 scan is a distinctly more photographic, but static, comparison target. It does not make the MakeHuman base or the scan itself a modular character system; see the Etapa A report before using either as a playable character.


