"""Render repeatable, fast inspection angles from the editable avatar scene."""
import bpy
import os
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BLEND_PATH = os.path.join(ROOT, "public", "models", "map-avatar-rigged.blend")
OUT_DIR = os.path.join(ROOT, "tools", "avatar", "renders")
os.makedirs(OUT_DIR, exist_ok=True)

bpy.ops.wm.open_mainfile(filepath=BLEND_PATH)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 4
scene.cycles.device = "CPU"
scene.render.resolution_x = 400
scene.render.resolution_y = 500
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = False
scene.render.filepath = ""

camera = scene.camera
camera.data.type = "ORTHO"

def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()

views = [
    ("inspect-front", (0, -4.5, 1.68), (0, 0, 1.68), 1.02),
    ("inspect-profile", (4.5, -0.15, 1.68), (0, 0, 1.68), 1.02),
    ("inspect-back", (0, 4.5, 1.68), (0, 0, 1.68), 1.02),
    ("inspect-quarter", (3.2, -3.5, 1.68), (0, 0, 1.68), 1.12),
    ("inspect-full", (0, -5.0, 1.05), (0, 0, .90), 1.62),
]

for filename, position, target, scale in views:
    camera.location = position
    camera.data.ortho_scale = scale
    aim(camera, target)
    scene.render.filepath = os.path.join(OUT_DIR, filename + ".png")
    bpy.ops.render.render(write_still=True)

print("Inspection images saved in", OUT_DIR)
