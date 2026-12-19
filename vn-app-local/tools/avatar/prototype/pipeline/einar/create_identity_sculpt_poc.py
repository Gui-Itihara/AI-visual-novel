"""One stronger, isolated Einar-derived face-sculpt experiment.

This is a reproducible Blender 5.3.1 study, not a production asset. It opens the
Blender Studio source and saves a separate .blend copy, never the source.
"""
import bpy
import math
import os
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../../.."))
SOURCE = os.path.join(ROOT, ".scratch-analysis", "mpfb", "einar_release", "einar_release_v1.blend")
INPUT = os.path.join(ROOT, ".scratch-analysis", "einar-export", "einar_identity_poc.blend")
WORK_DIR = os.path.join(ROOT, ".scratch-analysis", "einar-export")
OUT_DIR = os.path.join(ROOT, "tools", "avatar", "prototype", "renders")
WORK = os.path.join(WORK_DIR, "einar_identity_sculpt_poc_v2.blend")
if not os.path.isfile(SOURCE) or not os.path.isfile(INPUT):
    raise FileNotFoundError(SOURCE)
if os.path.exists(WORK):
    raise FileExistsError("Refusing to overwrite: " + WORK)
os.makedirs(WORK_DIR, exist_ok=True)
os.makedirs(OUT_DIR, exist_ok=True)

bpy.ops.wm.open_mainfile(filepath=INPUT)
scene = bpy.context.scene
head = bpy.data.objects.get("GEO-einar_head")
if not head or not head.data.shape_keys:
    raise RuntimeError("Einar head with source facial keys was not found")

# Resolve source texture references for the new working copy only.
for image in bpy.data.images:
    if image.source == "FILE" and image.filepath:
        path = bpy.path.abspath(image.filepath)
        if not os.path.isabs(path):
            path = os.path.abspath(os.path.join(os.path.dirname(SOURCE), path))
        if os.path.exists(path):
            image.filepath = path

# This larger regional sculpt is still a single structural key. Masks are
# smooth in 3D and are confined to the front-facing head surface. Amounts are
# in source-local units (~1.7 m character height).
key = head.shape_key_add(name="POC_Identity_AltA_StructuralSculpt", from_mix=False)
key.slider_min, key.slider_max = 0.0, 1.0

def g(v, center, radius):
    return math.exp(-((v - center) / radius) ** 2)

for i, v in enumerate(head.data.vertices):
    x, y, z = v.co
    front = g(y, -0.112, 0.085)
    ax = abs(x)
    # Break the original silhouette: broader upper forehead, stronger cheek
    # planes, tapered lower jaw, a longer chin, and a wider/less projecting nose.
    forehead = g(z, 1.665, 0.050) * g(ax, 0.075, 0.070) * front
    brow = g(z, 1.622, 0.027) * g(ax, 0.055, 0.040) * front
    cheek = g(z, 1.555, 0.035) * g(ax, 0.090, 0.045) * front
    lower_cheek = g(z, 1.500, 0.040) * g(ax, 0.080, 0.050) * front
    jaw = g(z, 1.458, 0.045) * g(ax, 0.080, 0.052) * front
    chin = g(z, 1.412, 0.014) * g(x, 0.0, 0.043) * front
    nose_bridge = g(z, 1.575, 0.047) * g(x, 0.0, 0.027) * front
    nose_tip = g(z, 1.535, 0.025) * g(x, 0.0, 0.030) * front

    dx = math.copysign(1.0, x) * (
        0.012 * forehead + 0.010 * cheek - 0.020 * lower_cheek - 0.024 * jaw
    )
    # Brow relief is subtle because the eye/lid assembly is separate.
    dy = -0.008 * brow - 0.006 * cheek - 0.010 * chin + 0.008 * nose_bridge + 0.012 * nose_tip
    dz = 0.004 * forehead + 0.004 * cheek - 0.008 * jaw - 0.007 * chin - 0.004 * nose_tip
    key.data[i].co = v.co + Vector((dx, dy, dz))

# Keep the original source visibility and face camera. Render both states with
# identical framing; remove headwear and beard on both to expose the sculpture.
scene.camera = bpy.data.objects.get("CAM-Camera.1-Face") or bpy.data.objects.get("CAM-Camera.2-Frontal")
if scene.camera is None:
    raise RuntimeError("Source face camera not found")
hidden = ["GEO-einar_hat", "GEO-einar_beard", "GEO-einar_beard.messy"]
visibility = {o.name: (o.hide_render, o.hide_get()) for o in scene.objects}
# This is a face study; omit the expensive body, clothing, and non-face grooms
# from the Cycles render dependency graph while retaining the actual source
# face, eye details, eyebrows, mustache, source camera, and lighting.
face_tokens = ("GEO-einar_head", "GEO-eye", "Eye_Sphere", "GEO-einar_eye", "GEO-einar_eyebrow", "GEO-einar_eyelash", "GEO-einar_mustache", "GEO-einar_hair")
for obj in scene.objects:
    is_face = any(token in obj.name for token in face_tokens)
    if obj.type not in {"CAMERA", "LIGHT"} and not is_face:
        obj.hide_render = True
for name in hidden:
    obj = bpy.data.objects.get(name)
    if obj:
        obj.hide_render = True
for other in head.data.shape_keys.key_blocks:
    other.value = 0.0

scene.render.engine = "CYCLES"
scene.cycles.samples = 3
scene.cycles.use_denoising = True
scene.render.resolution_x = 700
scene.render.resolution_y = 700
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
for suffix, amount in (("00-source", 0.0), ("01-derived", 1.0)):
    key.value = amount
    scene.render.filepath = os.path.join(OUT_DIR, "einar-sculpt-poc-v2-" + suffix + ".png")
    bpy.ops.render.render(write_still=True)

# Restore visibility in the working copy and save separately.
for obj in scene.objects:
    if obj.name in visibility:
        obj.hide_render = visibility[obj.name][0]
key.value = 1.0
bpy.ops.wm.save_as_mainfile(filepath=WORK)
print("SCULPT_POC_WORK", WORK)
print("SOURCE_UNCHANGED", SOURCE)
print("HEAD_VERTICES", len(head.data.vertices), "SOURCE_KEY_BLOCKS", len(head.data.shape_keys.key_blocks) - 1)
