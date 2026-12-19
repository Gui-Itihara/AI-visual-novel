# Einar baked export: technical report

**Status: experimental pipeline works for most visible materials and groom geometry, with facial losses still open.** The GLB loads through the project's Three.js `GLTFLoader` and reimports into Blender 5.3.1. It has not been loaded in the `/avatar-prototype` browser route: the computer-use inventory returned no browsers and the browser access host was unavailable. No application, map, production-avatar, route, or movement files were changed for this experiment.

The original Einar `.blend` was copied to a working scene under `.scratch-analysis/einar-export`; all bakes, UV changes, and export preparation used that copy. The experimental asset is local at [einar_baked_experimental.glb](</C:/Users/WINDOWS 11 PRO/Documents/AI-visual-novel-1/vn-app-local/.scratch-analysis/einar-export/einar_baked_experimental.glb>). It was not placed in `public/` or wired into production.

## Visual comparison

The source image below is the prior Blender render of Einar. The direct GLB render illustrates the earlier export loss; the baked version restores the original skin/color detail, clothes and a geometric beard. Eyes remain a known mismatch: the exported close-up does not retain the source's clearly visible blue iris and pupil. The bake currently leaves the eye opening pale and washed out, so this is not a complete visual-preservation pass.

| Blender source | Earlier direct GLB | Baked GLB, current |
|---|---|---|
| ![Einar source render](renders/candidate-einar-face.png) | ![Direct GLB face](renders/einar-gltf-face.png) | ![Baked GLB face](renders/einar-baked-gltf-face.png) |

The baked GLB was also rendered in Blender after importing the GLB. These images inspect whole-body silhouette, profile, and back; they are not browser screenshots.

| Front, full body | Profile | Back |
|---|---|---|
| ![Baked full body front](renders/einar-baked-gltf-body-front.png) | ![Baked profile](renders/einar-baked-gltf-profile.png) | ![Baked back](renders/einar-baked-gltf-back.png) |

An equivalent full-body render of the original source scene was attempted in background Blender. Its native groom, geometry nodes, and scene drivers kept the scene evaluating for several minutes without producing the first frame, so that comparison was stopped. The original face render above is the available source reference; no claim is made that the body images are paired source/GLB renders.

## What the pipeline converts

- **Skin:** Cycles bakes the original head material to Base Color 2048², tangent Normal 2048², and Roughness 1024². The close-up retains the source face atlas details, including freckles, creases, discoloration and blemishes. The normal bake carries shader bump detail, but displacement was not converted to silhouette geometry. The GLB uses a standard glTF Principled material; Blender subsurface is not preserved by core glTF as an equivalent skin-scattering model.
- **Clothing and equipment:** Cycles bakes Base Color for 75 visible mesh materials at 512²–2048². Roughness and normal maps were additionally baked for the hat, main jacket, sweater, pants, and both main boots at 1024². The other pieces use a constant roughness/metalness approximation, so they do not all retain the source's complete PBR response.
- **Eyes:** Each eye uses multiple source material slots, UV layers (`Eyes`, `Iris`, and `UVMap`) and the `SH-eye_ball` node group. Flattening these to one atlas/material still does not reproduce the source gaze/iris cleanly. The cornea was changed to a clear, low-roughness alpha layer with clearcoat; it is an approximation, not the original layered corneal shader. The current close-up exposes this loss.
- **Hair, beard, brows and lashes:** The source's 48,439 native curves and 694,896 control points do not export as glTF geometry. They were converted into 1,539,632 vertices and 673,042 tapered quads (two crossed ribbon cards per sampled strand), parented/skinned to `DEF-Head`. The strand layout is preserved as geometry and now reads as a beard in the close render. The card palette is an approximation of the source hair shading; it is more uniform and less finely shaded than the Blender groom. No alpha cards or external runtime service are used.
- **Drivers/modifiers:** Custom node groups, many driver-controlled displacement/lattice modifiers, and the original curve geometry-node deformation are not portable as-is. Color/roughness/normal detail is baked where listed above; the groom's geometry deformation is replaced by head-bone skinning. No facial/body animation clips were exported.

## Measured GLB and rig

`inspect_glb.py` reads the final GLB container, and the project Three.js parser script reads it with `GLTFLoader`:

| Metric | Experimental result |
|---|---:|
| GLB 2.0 file | 246,701,688 bytes (235.2 MiB) |
| Meshes / primitives / materials | 77 / 77 / 77 |
| Vertices / triangles | 2,835,847 / 1,581,810 |
| Embedded textures / images | 89 / 89 |
| Texture resolution distribution | 49 × 512², 32 × 1024², 8 × 2048² |
| Decoded texture memory, RGBA8 | 319,815,680 bytes (~305 MiB), before mipmaps |
| Estimated RGBA8 mipmapped texture memory | ~426,420,907 bytes (~407 MiB) |
| Skins / joints / skinned meshes | 1 / 800 / 16 |
| Morph target entries / animation clips | 135 / 0 |
| glTF extension | `KHR_materials_clearcoat` |

One visible primitive per mesh suggests about **77 mesh draw submissions per character** before scene overhead. The prior direct/viewport export had 168 mesh objects and 238,926 triangles but no baked images or groom; the new selection plus unified groom reduces the visible primitive count while increasing polygon and texture cost substantially. This is not a browser GPU/RAM/FPS benchmark. At 10 characters the mesh-only estimate is roughly 770 draws, 15.8 million triangles, and ~4.1 GiB of mipmapped texture storage before renderer overhead; this asset is not suitable for dozens of map avatars in this form.

The Blender source contains 799 bones, of which 165 are marked deform bones. Across visible exported meshes, 139 deform bones have nonzero vertex weights; preserving their full parent chains brings the relevant hierarchy to 377 bones. Thus 800 exported joints are not all required for body deformation; pruning controls is a separate rig-retargeting step. The visible source meshes contain 157 shape-key blocks by this inspection, including 65 on the head and five on each eye; the GLB exporter emits 135 morph-target entries. Facial expression targets are present in the GLB structure, but their animation and runtime behavior were not exercised.

The GLB has no animation clips. The source contains many drivers and actions, including controls/driver references that fail with background auto-execution disabled; several face and body features also depend on drivers or geometry nodes. A walk cycle and facial expressions are therefore **not validated**. glTF skin export warns that some vertices exceed four influences; Blender keeps the four strongest and renormalizes them.

## Three.js and browser validation

The local Node script parsed the experimental GLB with the application's installed Three.js **0.187.0** `GLTFLoader`: 77 meshes, 1,581,810 triangles, 16 skinned meshes, 800 bones, 135 morph targets, 77 materials, 89 textures, and zero animation clips. Node has no browser image decoder in this environment, so the script stubs decoded pixel images while exercising GLTFLoader's actual scene/material/skin parsing. It validates asset structure, **not** decoded texture pixels or WebGL output.

The `/avatar-prototype` route was not tested because the browser host returned `The browser access host is unavailable` and the inventory contained no browser. The Blender reimport/render above is a distinct validation and is not presented as Three.js rendering. There is no measured draw-call counter or GPU-memory reading from the browser.

## Conclusion

**Pipeline: viable with adaptations for a static prototype; not yet a validated Three.js avatar.** The bake pipeline solves the main failure from direct export: the output now contains detailed skin/clothing atlases and actual groom-derived geometry, and both GLB structural inspection and Three.js loader parsing succeed. The visual criterion is only partially met: beard/hair, clothing and most skin details survive, but eyes/cornea lose the source iris/gaze, the face lacks true shader-based subsurface scattering, and hair cards are an expensive approximation. The 246.7 MB / ~1.58M-triangle output is also too costly for multiple map characters.

Next technical gates are: correctly bake the eye's per-material UV/shader groups and compare again; inspect and fix the static eye-bone/gaze pose; test decoded textures and the final GLB in a real Three.js browser; then trim the rig to weighted deformation bones plus required ancestors, validate walk/morph animation, and profile a reduced-quality map LOD. Until the eye and browser checks pass, Einar should stay experimental and outside production.

## Attribution and files

Attribution embedded in the GLB metadata and required with the asset: **Einar Rig (CC-BY) Blender Foundation | studio.blender.org** (Blender Studio, version 1). This report and scripts do not bundle or redistribute the source asset or experimental GLB.

- Reproducible scripts: [pipeline/einar/README.md](pipeline/einar/README.md)
- GLB (local experimental output): `.scratch-analysis/einar-export/einar_baked_experimental.glb`
- Render evidence: `tools/avatar/prototype/renders/einar-baked-gltf-*.png`
