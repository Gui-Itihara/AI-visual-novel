"""Refine the isolated identity-sculpt PoC after inspecting its first render."""
import bpy, math, os
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../../.."))
INPUT = os.path.join(ROOT, ".scratch-analysis", "einar-export", "einar_identity_sculpt_poc_v2.blend")
WORK = os.path.join(ROOT, ".scratch-analysis", "einar-export", "einar_identity_sculpt_poc_v4.blend")
OUT = os.path.join(ROOT, "tools", "avatar", "prototype", "renders", "einar-sculpt-poc-v4-derived.png")
if os.path.exists(WORK):
    raise FileExistsError(WORK)
bpy.ops.wm.open_mainfile(filepath=INPUT)
head = bpy.data.objects["GEO-einar_head"]
key = head.data.shape_keys.key_blocks["POC_Identity_AltA_StructuralSculpt"]

def g(v, c, r): return math.exp(-((v-c)/r)**2)

# Keep facial changes away from the mouth/chin seam. The initial pass showed
# that the chin mask opened the lips, so this refinement removes that offset.
for i, v in enumerate(head.data.vertices):
    x, y, z = v.co
    front = g(y, -0.112, 0.085)
    ax = abs(x)
    forehead = g(z, 1.665, 0.050) * g(ax, 0.075, 0.070) * front
    brow = g(z, 1.622, 0.027) * g(ax, 0.055, 0.040) * front
    cheek = g(z, 1.555, 0.035) * g(ax, 0.090, 0.045) * front
    lower_cheek = g(z, 1.500, 0.040) * g(ax, 0.080, 0.050) * front
    jaw = g(z, 1.458, 0.045) * g(ax, 0.080, 0.052) * front
    bridge = g(z, 1.575, 0.047) * g(x, 0.0, 0.027) * front
    tip = g(z, 1.535, 0.025) * g(x, 0.0, 0.030) * front
    dx = math.copysign(1.0, x) * (0.012*forehead + 0.010*cheek - 0.020*lower_cheek - 0.024*jaw)
    dy = -0.008*brow - 0.006*cheek + 0.008*bridge + 0.012*tip
    dz = 0.004*forehead + 0.004*cheek - 0.008*jaw - 0.004*tip
    # Preserve the lip seam and immediate surrounding vertices exactly.
    if 1.445 <= z <= 1.505 and ax <= 0.070 and y < -0.080:
        dx = dy = dz = 0.0
    key.data[i].co = v.co + Vector((dx, dy, dz))

scene = bpy.context.scene
scene.camera = bpy.data.objects.get("CAM-Camera.1-Face") or bpy.data.objects.get("CAM-Camera.2-Frontal")
for k in head.data.shape_keys.key_blocks: k.value = 0.0
key.value = 1.0
keep = ("GEO-einar_head", "GEO-eye", "Eye_Sphere", "GEO-einar_eye", "GEO-einar_eyebrow", "GEO-einar_eyelash", "GEO-einar_mustache")
for obj in scene.objects:
    if obj.type not in {"CAMERA", "LIGHT"} and not any(t in obj.name for t in keep):
        obj.hide_render = True
for name in ("GEO-einar_hat", "GEO-einar_beard", "GEO-einar_beard.messy"):
    obj = bpy.data.objects.get(name)
    if obj: obj.hide_render = True
scene.render.engine = "CYCLES"
scene.cycles.samples = 3
scene.cycles.use_denoising = True
scene.render.resolution_x = scene.render.resolution_y = 700
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=WORK)
print("REFINED_WORK", WORK)
print("SOURCE_UNCHANGED", os.path.join(ROOT, ".scratch-analysis", "mpfb", "einar_release", "einar_release_v1.blend"))
