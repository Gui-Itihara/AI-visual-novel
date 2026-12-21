import bpy
import math
import os
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
SOURCE = os.path.join(ROOT, "tools", "world", "residential", "components.blend")
OUTPUT = os.path.join(ROOT, "public", "assets", "world", "residential", "architecture-components.glb")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for coll in list(bpy.data.collections):
    if coll.name != "Collection":
        bpy.data.collections.remove(coll)

root = bpy.context.scene.collection
groups = {}
for name in ("Doors", "Windows", "Stairs", "Structure", "Exterior details"):
    collection = bpy.data.collections.new(name)
    root.children.link(collection)
    groups[name] = collection

def material(name, color, metallic=0.0, roughness=0.7):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat

oak = material("Oak | satin oil", (0.29, 0.15, 0.075), 0.0, 0.38)
oak_light = material("Oak | raised panels", (0.41, 0.23, 0.12), 0.0, 0.42)
dark = material("Graphite powder coat", (0.055, 0.07, 0.075), 0.68, 0.3)
concrete = material("Architectural concrete", (0.43, 0.45, 0.43), 0.0, 0.84)
glass = material("Low emissivity glazing", (0.19, 0.32, 0.35), 0.22, 0.16)
glass.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = 0.66
glass.surface_render_method = "DITHERED"
white = material("Painted warm white", (0.78, 0.75, 0.68), 0.0, 0.48)

def cube(name, loc, scale, mat, collection, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Soft machined edges", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.profile = 0.5
        mod2 = obj.modifiers.new("Corner normals", "WEIGHTED_NORMAL")
        mod2.keep_sharp = True
    for coll in list(obj.users_collection):
        coll.objects.unlink(obj)
    collection.objects.link(obj)
    return obj

def empty(name, collection):
    obj = bpy.data.objects.new(name, None)
    collection.objects.link(obj)
    obj.empty_display_type = "PLAIN_AXES"
    return obj

def parent(obj, rig):
    obj.parent = rig
    obj.matrix_parent_inverse = rig.matrix_world.inverted()

def door_component(name, width, height):
    rig = empty(name, groups["Doors"])
    slab = cube(name + "_Leaf", (width / 2, 0, height / 2), (width, 0.095, height), oak, groups["Doors"], 0.025)
    parent(slab, rig)
    for y in (0.34, 0.79, 1.27, 1.73):
        if y >= height - 0.17:
            continue
        panel = cube(name + "_RaisedPanel", (width * 0.52, 0.053, y), (width * 0.72, 0.026, 0.32), oak_light, groups["Doors"], 0.022)
        parent(panel, rig)
    for x in (0.055, width - 0.055):
        for y in (0.14, height - 0.14):
            pin = cube(name + "_Hinge", (x, 0.067, y), (0.09, 0.018, 0.045), dark, groups["Doors"], 0.008)
            parent(pin, rig)
    knob = cube(name + "_HandleRose", (width - 0.105, 0.075, 1.02), (0.075, 0.024, 0.075), dark, groups["Doors"], 0.035)
    parent(knob, rig)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.045, location=(width - 0.105, 0.11, 1.02))
    handle = bpy.context.object
    handle.name = name + "_Lever"
    handle.data.materials.append(dark)
    for coll in list(handle.users_collection): coll.objects.unlink(handle)
    groups["Doors"].objects.link(handle)
    parent(handle, rig)
    frame = empty(name + "_Frame", groups["Doors"])
    for x in (-0.075, width + 0.075):
        j = cube(name + "_Jamb", (x, 0, height / 2), (0.15, 0.2, height + 0.08), white, groups["Doors"], 0.012)
        parent(j, frame)
    h = cube(name + "_Head", (width / 2, 0, height + 0.04), (width + 0.3, 0.2, 0.15), white, groups["Doors"], 0.012)
    parent(h, frame)
    return rig

door_component("Door_Exterior_Contemporary_01", 1.02, 2.18)
door_component("Door_Interior_Contemporary_01", 0.86, 2.08)

def window_component(name, width, height):
    rig = empty(name, groups["Windows"])
    frame_w, depth = 0.095, 0.16
    for x in (-width / 2 + frame_w / 2, width / 2 - frame_w / 2):
        p = cube(name + "_FrameVertical", (x, 0, height / 2), (frame_w, depth, height), dark, groups["Windows"], 0.016)
        parent(p, rig)
    for y in (frame_w / 2, height - frame_w / 2):
        p = cube(name + "_FrameHorizontal", (0, 0, y), (width, depth, frame_w), dark, groups["Windows"], 0.016)
        parent(p, rig)
    glazing = cube(name + "_Glass", (0, 0.005, height / 2), (width - 2 * frame_w, 0.025, height - 2 * frame_w), glass, groups["Windows"], 0.006)
    parent(glazing, rig)
    mullion = cube(name + "_Mullion", (0, 0.045, height / 2), (0.035, 0.055, height - 2 * frame_w), dark, groups["Windows"], 0.008)
    parent(mullion, rig)
    sill = cube(name + "_Sill", (0, 0.015, -0.055), (width + 0.22, 0.27, 0.11), white, groups["Windows"], 0.018)
    parent(sill, rig)
    head = cube(name + "_Lintel", (0, 0.015, height + 0.055), (width + 0.22, 0.27, 0.11), white, groups["Windows"], 0.018)
    parent(head, rig)
    return rig

window_component("Window_Fixed_Contemporary_01", 1.72, 1.38)
window_component("Window_Wide_Contemporary_01", 2.2, 1.5)

stairs = empty("Stair_Interior_Straight_01", groups["Stairs"])
step_count, rise, tread, stair_width = 8, 0.18, 0.29, 1.05
for i in range(step_count):
    z = i * tread
    z_up = (i + 0.5) * rise
    obj = cube("Stair_Tread_%02d" % (i + 1), (stair_width / 2, z + tread / 2, z_up), (stair_width, tread, 0.065), oak_light, groups["Stairs"], 0.018)
    parent(obj, stairs)
for x in (0.055, stair_width - 0.055):
    rail = cube("Stair_Stringer", (x, step_count * tread / 2, step_count * rise / 2), (0.09, step_count * tread + 0.12, step_count * rise + 0.18), oak, groups["Stairs"], 0.025)
    rail.rotation_euler.x = -math.atan2(step_count * rise, step_count * tread)
    parent(rail, stairs)

col = cube("Column_Concrete_Square_01", (0, 0, 1.5), (0.3, 0.3, 3.0), concrete, groups["Structure"], 0.018)
beam = cube("Beam_Concrete_01", (0, 0, 0), (3.0, 0.3, 0.25), concrete, groups["Structure"], 0.018)
rail = empty("Balcony_Railing_Modern_01", groups["Exterior details"])
top = cube("Balcony_TopRail", (0, 0, 1.05), (3.0, 0.09, 0.07), dark, groups["Exterior details"], 0.028); parent(top, rail)
bottom = cube("Balcony_BottomRail", (0, 0, 0.12), (3.0, 0.07, 0.055), dark, groups["Exterior details"], 0.02); parent(bottom, rail)
for i in range(13):
    baluster = cube("Balcony_Baluster_%02d" % (i + 1), (-1.42 + i * 0.237, 0, 0.58), (0.032, 0.045, 0.92), dark, groups["Exterior details"], 0.01); parent(baluster, rail)

# GLB node transforms and component pivots remain explicit and separate.
bpy.ops.object.select_all(action="SELECT")
bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
bpy.ops.wm.save_as_mainfile(filepath=SOURCE)
os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUTPUT, export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
print("Saved editable architecture component library:", SOURCE)
print("Exported independent GLB component nodes:", OUTPUT)
