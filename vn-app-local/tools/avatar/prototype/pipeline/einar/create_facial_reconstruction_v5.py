"""Isolated facial reconstruction experiment based specifically on the v4 copy.

The original and v4 files are read-only inputs. This writes a new .blend and a
matched neutral/derived front comparison. Camera sweeps are additional renders.
"""
import bpy, math, os
from mathutils import Vector, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../../.."))
INPUT = os.path.join(ROOT, ".scratch-analysis", "einar-export", "einar_identity_sculpt_poc_v4.blend")
WORK = os.path.join(ROOT, ".scratch-analysis", "einar-export", "einar_facial_reconstruction_v5.blend")
OUT_DIR = os.path.join(ROOT, "tools", "avatar", "prototype", "renders")
if not os.path.isfile(INPUT): raise FileNotFoundError(INPUT)
if os.path.exists(WORK): raise FileExistsError("Refusing to overwrite " + WORK)
os.makedirs(OUT_DIR, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=INPUT)
scene = bpy.context.scene
head = bpy.data.objects["GEO-einar_head"]
shape_data = head.data.shape_keys
if not shape_data: raise RuntimeError("Einar head has no shape keys")

# Neutralize the failed earlier deformation only in this new working copy.
for k in shape_data.key_blocks: k.value = 0.0
identity = head.shape_key_add(name="POC_FacialReconstruction_v5", from_mix=False)
identity.relative_key = shape_data.key_blocks["Basis"]
identity.slider_min, identity.slider_max = 0.0, 1.0

def g(value, center, radius):
    return math.exp(-((value-center)/radius)**2)

# Landmarks are based on the source head's local bounds and camera projection:
# forehead ~1.68-1.72, eyes/brow ~1.61-1.67, nose ~1.585-1.625,
# mouth ~1.535-1.58, and lower jaw/chin below ~1.53. Keep the oral seam fixed.
for i, v in enumerate(head.data.vertices):
    x, y, z = v.co
    ax = abs(x)
    front = g(y, -0.115, 0.075)
    forehead = g(z, 1.690, 0.040) * g(ax, 0.085, 0.065) * front
    temple = g(z, 1.645, 0.030) * g(ax, 0.112, 0.035) * front
    brow = g(z, 1.625, 0.018) * g(ax, 0.055, 0.040) * front
    cheek = g(z, 1.590, 0.018) * g(ax, 0.088, 0.040) * front
    nose_bridge = g(z, 1.618, 0.025) * g(x, 0.0, 0.020) * front
    nose_tip = g(z, 1.592, 0.010) * g(x, 0.0, 0.023) * front
    jaw = g(z, 1.510, 0.018) * g(ax, 0.078, 0.045) * front
    chin = g(z, 1.480, 0.014) * g(x, 0.0, 0.040) * front

    # A smooth guard prevents the cheeks/nose masks from affecting lip vertices.
    mouth_guard = 1.0 - g(z, 1.557, 0.030) * g(x, 0.0, 0.068) * front
    dx = math.copysign(1.0, x) * (
        0.010*forehead + 0.007*temple + 0.007*cheek - 0.015*jaw
    )
    dy = -0.003*brow - 0.004*cheek - 0.006*nose_tip - 0.003*chin + 0.003*nose_bridge
    dz = 0.002*forehead + 0.002*cheek - 0.003*chin
    delta = Vector((dx, dy, dz)) * mouth_guard
    identity.data[i].co = v.co + delta

# Isolate facial geometry for a controlled comparison; no production scene is saved.
keep_tokens = ("GEO-einar_head", "GEO-eye", "Eye_Sphere", "GEO-einar_eyebrow", "GEO-einar_eyelash")
for obj in scene.objects:
    if obj.type not in {"CAMERA", "LIGHT"} and not any(t in obj.name for t in keep_tokens):
        obj.hide_render = True
for name in ("GEO-einar_hat", "GEO-einar_beard", "GEO-einar_beard.messy", "GEO-einar_mustache", "GEO-einar_mustache.messy"):
    obj = bpy.data.objects.get(name)
    if obj: obj.hide_render = True

front_cam = bpy.data.objects.get("CAM-Camera.2-Frontal")
if not front_cam: raise RuntimeError("Source face camera not found")
target = head.matrix_world @ Vector((0.0, -0.03, 1.59))
offset = front_cam.location - target
distance = offset.length
base_dir = offset.normalized()
view_angles = (("front", 0.0),)
render_cameras = []
for label, angle in view_angles:
    if label == "front":
        cam = front_cam
    else:
        cam_data = front_cam.data.copy()
        cam = bpy.data.objects.new("POC_v5_camera_" + label, cam_data)
        scene.collection.objects.link(cam)
        direction = base_dir.copy()
        direction.rotate(Euler((0.0, 0.0, angle), "XYZ"))
        cam.location = target + direction * distance
        cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    render_cameras.append((label, cam))

scene.render.engine = "CYCLES"
scene.cycles.samples = 3
scene.cycles.use_denoising = True
scene.render.resolution_x = scene.render.resolution_y = 500
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
for label, cam in render_cameras:
    scene.camera = cam
    for state, value in (("source", 0.0), ("derived", 1.0)):
        for k in shape_data.key_blocks: k.value = 0.0
        identity.value = value
        scene.render.filepath = os.path.join(OUT_DIR, f"einar-reconstruction-v5-{state}-{label}.png")
        bpy.ops.render.render(write_still=True)

# Keep the new copy in the identity pose and never write to INPUT or source.
for k in shape_data.key_blocks: k.value = 0.0
identity.value = 1.0
bpy.ops.wm.save_as_mainfile(filepath=WORK)
print("INPUT_V4_UNCHANGED", INPUT)
print("WORK_V5", WORK)
print("HEAD_VERTICES", len(head.data.vertices), "SHAPE_KEYS", len(shape_data.key_blocks)-1)
