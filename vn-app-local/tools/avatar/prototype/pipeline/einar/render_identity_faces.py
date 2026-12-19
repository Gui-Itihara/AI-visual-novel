"""Render close-up inspection of the two Einar structural face PoC keys."""
import bpy
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../../.."))
WORK = os.path.join(ROOT, ".scratch-analysis", "einar-export", "einar_identity_poc.blend")
OUT = os.path.join(ROOT, "tools", "avatar", "prototype", "renders")
if not os.path.isfile(WORK):
    raise FileNotFoundError(WORK)

bpy.ops.wm.open_mainfile(filepath=WORK)
scene = bpy.context.scene
head = bpy.data.objects["GEO-einar_head"]
scene.camera = bpy.data.objects.get("CAM-Camera.1-Face") or bpy.data.objects.get("CAM-Camera.2-Frontal")
scene.render.engine = "CYCLES"
scene.cycles.samples = 3
scene.cycles.use_denoising = True
scene.render.resolution_x = 500
scene.render.resolution_y = 500
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
for obj in scene.objects:
    if obj.name.startswith("POC "):
        obj.hide_render = True

source_visibility = {
    obj.name: (bool(obj.get("poc_source_hide_render", False)), bool(obj.get("poc_source_hide_set", False)))
    for obj in scene.objects
}

def restore_source_visibility():
    for obj in scene.objects:
        if obj.name in source_visibility:
            obj.hide_render, hide_set = source_visibility[obj.name]
            obj.hide_set(hide_set)

for key in head.data.shape_keys.key_blocks:
    key.value = 0.0

def render(key_name, hide_names, output_name):
    restore_source_visibility()
    for key in head.data.shape_keys.key_blocks:
        key.value = 0.0
    head.data.shape_keys.key_blocks[key_name].value = 1.0
    for name in hide_names:
        obj = bpy.data.objects.get(name)
        if obj:
            obj.hide_render = True
            obj.hide_set(True)
    scene.render.filepath = os.path.join(OUT, output_name)
    bpy.ops.render.render(write_still=True)
    for name in hide_names:
        obj = bpy.data.objects.get(name)
        if obj:
            obj.hide_render = False
            obj.hide_set(False)

render("POC_Identity_BroadJaw", ["GEO-einar_hat", "GEO-einar_beard", "GEO-einar_beard.messy"], "einar-poc-face-broad.png")
render("POC_Identity_LongFace", ["GEO-einar_hat", "GEO-einar_beard", "GEO-einar_beard.messy", "GEO-einar_mustache", "GEO-einar_mustache.messy"], "einar-poc-face-long.png")
