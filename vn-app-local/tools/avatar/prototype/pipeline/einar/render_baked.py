import bpy, os
import sys
from mathutils import Vector
from pathlib import Path

base = Path(__file__).resolve().parent
args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
glb_path = Path(args[0]).resolve() if args else base / 'einar_baked_experimental.glb'
outdir = Path(args[1]).resolve() if len(args)>1 else Path(r'C:\Users\WINDOWS 11 PRO\Documents\AI-visual-novel-1\vn-app-local\tools\avatar\prototype\renders')
outdir.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(glb_path))
s = bpy.context.scene
s.render.engine = 'BLENDER_EEVEE'
s.eevee.taa_render_samples = 24
s.render.resolution_x = 800
s.render.resolution_y = 1000
s.render.resolution_percentage = 100
s.render.image_settings.file_format = 'PNG'
s.render.film_transparent = False
s.world = bpy.data.worlds.new('Neutral studio')
s.world.color = (.17, .17, .17)

def area(name, loc, power, color, size, target):
    d = bpy.data.lights.new(name, 'AREA')
    d.energy, d.color, d.shape, d.size = power, color, 'DISK', size
    o = bpy.data.objects.new(name, d)
    s.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - o.location).to_track_quat('-Z', 'Y').to_euler()

area('Key softbox', (-3, -4, 3), 750, (1.0, .86, .75), 3, (0, 0, .95))
area('Fill softbox', (3, -2, 2), 500, (.72, .82, 1.0), 3, (0, 0, .95))
area('Rim softbox', (0, 3, 2.8), 900, (1.0, .82, .65), 2, (0, 0, 1.0))
cam_data = bpy.data.cameras.new('Comparison camera')
cam = bpy.data.objects.new('Comparison camera', cam_data)
s.collection.objects.link(cam)
s.camera = cam
views = [
    ('body-front', (0, 0, .42), (0, -4.25, .42), 35),
    ('face', (0, 0, 1.65), (0, -1.0, 1.65), 68),
    ('profile', (0, 0, .42), (4, 0, .42), 35),
    ('back', (0, 0, .42), (0, 4.25, .42), 35),
]
requested = set(args[2:])
for view, target, loc, lens in views:
    if requested and view not in requested: continue
    cam.location = loc
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    s.render.filepath = str(outdir / f'einar-baked-gltf-{view}.png')
    print('RENDER_VIEW', view, flush=True)
    bpy.ops.render.render(write_still=True)
