import bpy
import os
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
SCAN = os.path.join(ROOT, ".scratch-analysis", "human-scan-poc", "scan")
OBJ = os.path.join(SCAN, "HSR0042-Body-002_LOD2.obj")
TEX = os.path.join(SCAN, "HSR0042-Body-002_LOD2_u0_v0_diffuse.png")
OUT = os.path.join(ROOT, "public", "models", "avatar-prototype")
RENDER = os.path.join(ROOT, "tools", "avatar", "prototype", "renders")
os.makedirs(OUT, exist_ok=True)
os.makedirs(RENDER, exist_ok=True)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.wm.obj_import(filepath=OBJ, forward_axis="Y", up_axis="Z")
mesh_objects = [obj for obj in bpy.context.selected_objects if obj.type == "MESH"]
if not mesh_objects:
    raise RuntimeError("OBJ import produced no mesh")
model = mesh_objects[0]
model.name = "HSRD-100 HSR0042 Body Scan LOD2"
model.data.name = model.name + " Mesh"
for poly in model.data.polygons:
    poly.use_smooth = True

material = bpy.data.materials.new("HSRD-100 photogrammetry diffuse")
material.diffuse_color = (0.5, 0.5, 0.5, 1)
material.use_nodes = True
nodes = material.node_tree.nodes
bsdf = nodes.get("Principled BSDF")
image = bpy.data.images.load(TEX, check_existing=True)
image.colorspace_settings.name = "sRGB"
texture = nodes.new("ShaderNodeTexImage")
texture.image = image
texture.label = "Original HSRD-100 16K diffuse"
material.node_tree.links.new(texture.outputs["Color"], bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value = 0.78
model.data.materials.clear()
model.data.materials.append(material)

bpy.context.view_layer.objects.active = model
model.select_set(True)
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
bounds = [model.matrix_world @ Vector(corner) for corner in model.bound_box]
min_z = min(v.z for v in bounds)
model.location.z -= min_z
model.rotation_euler.z = 0
model.update_tag()
model.select_set(True)
bpy.context.view_layer.objects.active = model

world = bpy.data.worlds.new("HSRD neutral studio")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.20, 0.22, 0.26, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.35
scene = bpy.context.scene
scene.world = world

def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()

def area(name, location, power, size, color):
    bpy.ops.object.light_add(type="AREA", location=location)
    light = bpy.context.object
    light.name = name
    light.data.energy = power
    light.data.shape = "DISK"
    light.data.size = size
    light.data.color = color
    aim(light, (0, 0, 0.95))

area("Large warm key", (-2.5, 3.8, 4.1), 450, 2.8, (1.0, 0.83, 0.72))
area("Soft fill", (3.2, 2.0, 2.6), 280, 2.5, (0.72, 0.83, 1.0))
area("Back rim", (0.5, 2.0, 3.4), 500, 1.8, (1.0, 0.9, 0.76))
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.006))
floor = bpy.context.object
floor.name = "Studio floor"
floor_mat = bpy.data.materials.new("Studio charcoal")
floor_mat.diffuse_color = (0.08, 0.09, 0.11, 1)
floor_mat.use_nodes = True
floor_mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.08, 0.09, 0.11, 1)
floor.data.materials.append(floor_mat)

bpy.ops.object.camera_add(location=(2.15, 4.0, 1.65))
camera = bpy.context.object
camera.name = "HSRD character inspection"
camera.data.lens = 56
aim(camera, (0.04, 0, 0.91))
scene.camera = camera
scene.render.engine = "CYCLES"
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.resolution_x = 960
scene.render.resolution_y = 1280
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = os.path.join(RENDER, "hsrd100-hsr0042-body-front.png")
scene.view_settings.view_transform = "AgX"
scene.render.film_transparent = False
bpy.ops.render.render(write_still=True)

# Save the editable, isolated proof scene with its source texture embedded. The scan source stays in scratch.
image.pack()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(__file__), "hsrd100-hsr0042-poc.blend"))

# Export only the scan mesh; the studio floor and lights stay out of the runtime asset.
bpy.ops.object.select_all(action="DESELECT")
model.select_set(True)
bpy.context.view_layer.objects.active = model
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "hsrd100-hsr0042-poc.glb"), export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
print("HSRD_EXPORT", os.path.getsize(os.path.join(OUT, "hsrd100-hsr0042-poc.glb")), "bytes")
