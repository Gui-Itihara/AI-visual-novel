"""Render the exact v3 face-study baseline using the isolated v3 scene setup."""
import bpy, os
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../../.."))
WORK = os.path.join(ROOT, ".scratch-analysis", "einar-export", "einar_identity_sculpt_poc_v3.blend")
OUT = os.path.join(ROOT, "tools", "avatar", "prototype", "renders", "einar-sculpt-poc-v3-source.png")
bpy.ops.wm.open_mainfile(filepath=WORK)
head = bpy.data.objects["GEO-einar_head"]
for key in head.data.shape_keys.key_blocks: key.value = 0.0
bpy.context.scene.camera = bpy.data.objects.get("CAM-Camera.1-Face") or bpy.data.objects.get("CAM-Camera.2-Frontal")
bpy.context.scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print("BASELINE_RENDER", OUT)
