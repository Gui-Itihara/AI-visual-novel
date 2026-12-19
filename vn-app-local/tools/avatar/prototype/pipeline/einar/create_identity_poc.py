"""Isolated Blender Studio Einar identity/component PoC.

Reads the untouched Blender Studio source, adds two research-only structural
face shape keys on a working copy, and renders three states. It never edits the
source file and does not export these derivatives to the application.
"""

import bpy
import math
import os
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../../.."))
SOURCE = os.path.join(ROOT, ".scratch-analysis", "mpfb", "einar_release", "einar_release_v1.blend")
WORK_DIR = os.path.join(ROOT, ".scratch-analysis", "einar-export")
RENDER_DIR = os.path.join(ROOT, "tools", "avatar", "prototype", "renders")
WORK_COPY = os.path.join(WORK_DIR, "einar_identity_poc.blend")

if not os.path.isfile(SOURCE):
    raise FileNotFoundError("Original Blender Studio source not found: " + SOURCE)
if os.path.exists(WORK_COPY):
    raise FileExistsError("Refusing to overwrite existing experiment: " + WORK_COPY)
os.makedirs(WORK_DIR, exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)

bpy.ops.wm.open_mainfile(filepath=SOURCE)

source_visibility = {
    obj.name: (obj.hide_render, obj.hide_get())
    for obj in bpy.context.scene.objects
}
for obj in bpy.context.scene.objects:
    obj["poc_source_hide_render"] = source_visibility[obj.name][0]
    obj["poc_source_hide_set"] = source_visibility[obj.name][1]

# Keep texture paths resolvable after Save As, without writing to original files.
source_dir = os.path.dirname(SOURCE)
for image in bpy.data.images:
    if image.source == "FILE" and image.filepath:
        resolved = bpy.path.abspath(image.filepath, library=image.library)
        if not os.path.isabs(resolved):
            resolved = os.path.abspath(os.path.join(source_dir, resolved))
        if os.path.exists(resolved):
            image.filepath = resolved

head = bpy.data.objects.get("GEO-einar_head")
if not head or not head.data.shape_keys:
    raise RuntimeError("Expected Einar head mesh and facial shape keys")

def gaussian(value, center, sigma):
    return math.exp(-((value - center) / sigma) ** 2)

def make_identity_key(name, variant):
    key = head.shape_key_add(name=name, from_mix=False)
    key.slider_min = 0.0
    key.slider_max = 1.0
    for index, vertex in enumerate(head.data.vertices):
        x, y, z = vertex.co
        # The head faces -Y. Smooth regional masks keep the deformation local.
        front = gaussian(y, -0.105, 0.075)
        jaw = gaussian(z, 1.463, 0.050) * gaussian(abs(x), 0.083, 0.048) * front
        cheek = gaussian(z, 1.555, 0.040) * gaussian(abs(x), 0.088, 0.045) * front
        nose = gaussian(z, 1.553, 0.050) * gaussian(x, 0.0, 0.024) * front
        chin = gaussian(z, 1.432, 0.026) * gaussian(x, 0.0, 0.042) * front
        brow = gaussian(z, 1.625, 0.025) * gaussian(abs(x), 0.053, 0.037) * front

        if variant == "broad":
            # Broad lower face, fuller cheek volume, and a wider/forward nose.
            dx = math.copysign(0.014, x) * jaw + math.copysign(0.008, x) * cheek
            dx += math.copysign(0.003, x) * brow
            dy = -0.004 * cheek - 0.010 * nose - 0.006 * chin
            dz = 0.002 * cheek
        elif variant == "long":
            # Narrower jaw/bridge and a slightly longer chin/central face.
            dx = -math.copysign(0.012, x) * jaw - math.copysign(0.004, x) * cheek
            dx -= math.copysign(0.004, x) * nose
            dy = -0.003 * chin + 0.003 * nose
            dz = -0.008 * chin - 0.002 * cheek
        else:
            raise ValueError(variant)

        key.data[index].co = vertex.co + Vector((dx, dy, dz))
    return key

key_broad = make_identity_key("POC_Identity_BroadJaw", "broad")
key_long = make_identity_key("POC_Identity_LongFace", "long")

# A clear full-body studio camera is independent from the source's face cameras.
camera_data = bpy.data.cameras.new("POC_Einar_identity_camera")
camera = bpy.data.objects.new("POC_Einar_identity_camera", camera_data)
bpy.context.scene.collection.objects.link(camera)
camera.location = (1.35, -4.35, 2.05)
camera.name = "POC_Einar_identity_camera"
camera_data.lens = 52
target = Vector((0.0, 0.0, 0.98))
camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
bpy.context.scene.camera = camera

world = bpy.context.scene.world
if world:
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.15, 0.16, 0.19, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.35

def area_light(name, location, energy, size, color):
    light_data = bpy.data.lights.new(name, "AREA")
    light_data.energy = energy
    light_data.shape = "DISK"
    light_data.size = size
    light_data.color = color
    light_obj = bpy.data.objects.new(name, light_data)
    scene_collection = bpy.context.scene.collection
    scene_collection.objects.link(light_obj)
    light_obj.location = location
    light_obj.rotation_euler = (target - light_obj.location).to_track_quat("-Z", "Y").to_euler()

area_light("POC key softbox", (-3.0, -4.0, 4.0), 1500, 3.2, (1.0, 0.84, 0.72))
area_light("POC fill softbox", (3.5, -2.0, 2.8), 1050, 3.4, (0.74, 0.84, 1.0))
area_light("POC rim softbox", (0.5, 2.5, 3.8), 1650, 2.4, (1.0, 0.9, 0.78))

scene = bpy.context.scene
scene.frame_set(1)
scene.render.engine = "CYCLES"
scene.cycles.samples = 4
scene.cycles.use_denoising = True
scene.render.resolution_x = 640
scene.render.resolution_y = 800
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"

def set_visible(object_name, visible):
    obj = bpy.data.objects.get(object_name)
    if obj:
        obj.hide_render = not visible
        obj.hide_set(not visible)

def reset_state():
    for item in head.data.shape_keys.key_blocks:
        item.value = 0.0
    for obj in bpy.context.scene.objects:
        if "poc_source_hide_render" in obj:
            obj.hide_render = obj["poc_source_hide_render"]
            obj.hide_set(obj["poc_source_hide_set"])

def render(name):
    scene.render.filepath = os.path.join(RENDER_DIR, name)
    bpy.ops.render.render(write_still=True)

# Baseline: original identity, jacket, cap, beard and mustache.
reset_state()
render("einar-poc-00-original.png")

# Derived state B: a new structural face key, independent sweater, visible hair
# groom, and mustache-only facial hair. Clothing/accessory meshes are toggled;
# the original jacket, cap, beard and mustache data are not edited or deleted.
reset_state()
key_broad.value = 1.0
for obj in bpy.context.scene.objects:
    if obj.name.startswith("GEO-einar_jacket_") or obj.name in {"GEO-einar_hat", "GEO-einar_beard", "GEO-einar_beard.messy"}:
        obj.hide_render = True
        obj.hide_set(True)
set_visible("GEO-einar_sweater", True)
render("einar-poc-01-broad-sweater-mustache.png")

# Derived state C: a second structural face key, original jacket and boots,
# uncovered hair groom, clean shaven. This tests independent groom visibility.
reset_state()
key_long.value = 1.0
for obj in bpy.context.scene.objects:
    if obj.name in {"GEO-einar_hat", "GEO-einar_beard", "GEO-einar_beard.messy", "GEO-einar_mustache", "GEO-einar_mustache.messy"}:
        obj.hide_render = True
        obj.hide_set(True)
render("einar-poc-02-longface-hair-clean.png")

# Save this experiment as a new file under the ignored scratch directory.
bpy.ops.wm.save_as_mainfile(filepath=WORK_COPY)
print("IDENTITY_POC", WORK_COPY)
print("HEAD_KEYS", len(head.data.shape_keys.key_blocks))
print("SOURCE_PRESERVED", SOURCE)
