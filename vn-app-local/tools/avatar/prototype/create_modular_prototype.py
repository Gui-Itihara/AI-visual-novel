import bpy, os, importlib, math
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
OUT = os.path.join(ROOT, "public", "models", "avatar-prototype")
RENDERS = os.path.join(ROOT, "tools", "avatar", "prototype", "renders")
os.makedirs(OUT, exist_ok=True)
os.makedirs(RENDERS, exist_ok=True)

module = "bl_ext.user_default.mpfb"
try:
    bpy.ops.preferences.addon_enable(module=module)
except Exception:
    pass
importlib.import_module(module)
HS = importlib.import_module(module + ".services.humanservice").HumanService
TS = importlib.import_module(module + ".services.targetservice").TargetService
LS = importlib.import_module(module + ".services.locationservice").LocationService

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
macro = TS.get_default_macro_info_dict()
macro.update({"gender": 0.92, "age": 0.38, "muscle": 0.48, "weight": 0.46, "height": 0.53, "proportions": 0.5})
macro["race"] = {"asian": 0.12, "caucasian": 0.72, "african": 0.16}
human = HS.create_human(mask_helpers=True, detailed_helpers=False, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
human.name = "Modular Prototype | MPFB hm08"
for poly in human.data.polygons:
    poly.use_smooth = True
skin = os.path.join(LS.get_user_data("skins"), "middleage_caucasian_male", "middleage_caucasian_male.mhmat")
HS.set_character_skin(skin, human, skin_type="ENHANCED_SSS")

# Create the shared game rig before importing components, so MPFB can bind their
# weights/parents to the same armature rather than leaving them rigid in space.
rig = HS.add_builtin_rig(human, "game_engine", import_weights=True)
if not rig:
    raise RuntimeError("MPFB game_engine rig could not be created")
print("RIG_CREATED", rig.name, len(rig.data.bones))

assets = [
    ("eyes/high-poly/high-poly.mhclo", "Eyes", "face", "eyes"),
    ("hair/short03/short03.mhclo", "Hair", "hair", "short"),
    ("hair/afro01/afro01.mhclo", "Hair", "hair", "afro"),
    ("clothes/toigo_basic_tucked_t-shirt/toigo_basic_tucked_t-shirt.mhclo", "Clothes", "top", "tshirt"),
    ("clothes/namuhekam_male_polo_shirt/namuhekam_male_polo_shirt.mhclo", "Clothes", "top", "polo"),
    ("clothes/toigo_harem_pants/toigo_harem_pants.mhclo", "Clothes", "pants", "harem"),
    ("clothes/toigo_wool_pants/toigo_wool_pants.mhclo", "Clothes", "pants", "wool"),
    ("clothes/shoes02/shoes02.mhclo", "Clothes", "shoes", "boots"),
    ("clothes/shoes06/shoes06.mhclo", "Clothes", "shoes", "sneakers"),
    ("clothes/wdg_scruffy_beard/wdg_scruffy_beard.mhclo", "Clothes", "beard", "scruffy"),
    ("clothes/rehmanpolanski_beard_viking/rehmanpolanski_beard_viking.mhclo", "Clothes", "beard", "viking"),

]
component_objects = {}
for rel, asset_type, category, variant in assets:
    path = os.path.join(LS.get_user_data(), *rel.split("/"))
    if not os.path.isfile(path):
        raise FileNotFoundError(path)
    before = set(bpy.data.objects)
    HS.add_mhclo_asset(path, human, asset_type=asset_type, subdiv_levels=1, set_up_rigging=True, import_weights=True, interpolate_weights=True)
    created = [obj for obj in bpy.data.objects if obj not in before and obj.type == "MESH"]
    if not created:
        raise RuntimeError("No mesh generated for " + rel)
    component_objects[(category, variant)] = created
    for index, obj in enumerate(created):
        obj.name = f"part__{category}__{variant}" + (f"__{index}" if len(created) > 1 else "")
        obj.data.name = obj.name + "_mesh"
        obj["componentCategory"] = category
        obj["componentVariant"] = variant
        obj["compatibility"] = "mpfb.hm08.game_engine"
        print("COMPONENT", category, variant, obj.name, len(obj.data.vertices),
              "groups", len(obj.vertex_groups), "armatures", [m.object.name for m in obj.modifiers if m.type == "ARMATURE" and m.object])

# Make two conservative, sampled motion clips on the common game rig.
pose_bones = rig.pose.bones
required = ["thigh_l", "thigh_r", "calf_l", "calf_r", "upperarm_l", "upperarm_r", "spine_02"]
missing = [name for name in required if name not in pose_bones]
if missing:
    raise RuntimeError("Expected game-engine joints absent: " + ", ".join(missing))

def make_action(name, frames, angles):
    action = bpy.data.actions.new(name)
    rig.animation_data_create()
    rig.animation_data.action = action
    for frame, values in zip(frames, angles):
        bpy.context.scene.frame_set(frame)
        for bone_name, xyz in values.items():
            bone = pose_bones[bone_name]
            bone.rotation_mode = "XYZ"
            bone.rotation_euler = xyz
            bone.keyframe_insert(data_path="rotation_euler", frame=frame, group=bone_name)
    rig.animation_data.action = None
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, frames[0], action)
    strip.action_frame_start = frames[0]
    strip.action_frame_end = frames[-1]
    strip.blend_type = "REPLACE"
    return action

zero = (0.0, 0.0, 0.0)
make_action("PrototypeIdle", [1, 16, 31], [
    {"spine_02": zero}, {"spine_02": (math.radians(0.7), 0.0, 0.0)}, {"spine_02": zero},
])
make_action("PrototypeWalk", [1, 7, 13, 19, 25], [
    {"thigh_l": (math.radians(-22), 0, 0), "thigh_r": (math.radians(22), 0, 0), "calf_l": (math.radians(12), 0, 0), "calf_r": zero, "upperarm_l": (math.radians(12), 0, 0), "upperarm_r": (math.radians(-12), 0, 0)},
    {"thigh_l": zero, "thigh_r": zero, "calf_l": zero, "calf_r": zero, "upperarm_l": zero, "upperarm_r": zero},
    {"thigh_l": (math.radians(22), 0, 0), "thigh_r": (math.radians(-22), 0, 0), "calf_l": zero, "calf_r": (math.radians(12), 0, 0), "upperarm_l": (math.radians(-12), 0, 0), "upperarm_r": (math.radians(12), 0, 0)},
    {"thigh_l": zero, "thigh_r": zero, "calf_l": zero, "calf_r": zero, "upperarm_l": zero, "upperarm_r": zero},
    {"thigh_l": (math.radians(-22), 0, 0), "thigh_r": (math.radians(22), 0, 0), "calf_l": (math.radians(12), 0, 0), "calf_r": zero, "upperarm_l": (math.radians(12), 0, 0), "upperarm_r": (math.radians(-12), 0, 0)},
])

defaults = {("top", "polo"), ("pants", "harem"), ("shoes", "sneakers"), ("hair", "afro"), ("beard", "viking")}
for (category, variant), objects in component_objects.items():
    active = (category, variant) in defaults
    for obj in objects:
        obj.hide_render = not active
        obj.hide_set(not active)

# Studio-only render, with one real selection for every replaceable category.
world = bpy.data.worlds.new("Modular test neutral world")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.2, 0.22, 0.26, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.45
scene = bpy.context.scene
scene.world = world

def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()

def light(name, location, energy, size):
    bpy.ops.object.light_add(type="AREA", location=location)
    obj = bpy.context.object
    obj.name = name
    obj.data.energy = energy
    obj.data.shape = "DISK"
    obj.data.size = size
    aim(obj, (0, 0, 1.0))

light("Large key", (-3, -4, 5), 760, 3.5)
light("Soft fill", (3, -2, 3), 470, 3)
light("Rim", (1, 2, 4), 780, 2)
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.01))
floor = bpy.context.object
floor.name = "Studio floor"
floor_mat = bpy.data.materials.new("Matte studio floor")
floor_mat.diffuse_color = (0.1, 0.12, 0.15, 1)
floor_mat.use_nodes = True
floor_mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.1, 0.12, 0.15, 1)
floor.data.materials.append(floor_mat)
bpy.ops.object.camera_add(location=(3.1, -6.2, 2.7))
camera = bpy.context.object
camera.name = "Modular prototype camera"
camera.data.lens = 52
aim(camera, (0, 0, 1.0))
scene.camera = camera
scene.render.engine = "CYCLES"
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.resolution_x = 900
scene.render.resolution_y = 1200
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.render.filepath = os.path.join(RENDERS, "modular-human-default.png")

blend_path = os.path.join(os.path.dirname(__file__), "human-modular-prototype.blend")
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
bpy.ops.render.render(write_still=True)

# Export every variant. The Three viewer hides inactive nodes by their stable
# part__<category>__<variant> names after GLTFLoader loads.
for objects in component_objects.values():
    for obj in objects:
        obj.hide_set(False)
        obj.hide_render = False
bpy.ops.object.select_all(action="DESELECT")
for obj in scene.objects:
    if obj.type in {"MESH", "ARMATURE"} and obj != floor:
        obj.select_set(True)
bpy.context.view_layer.objects.active = rig
glb_path = os.path.join(OUT, "human-modular-prototype.glb")
bpy.ops.export_scene.gltf(filepath=glb_path, export_format="GLB", use_selection=True, use_visible=False,
                          export_animations=True, export_nla_strips=True, export_skins=True, export_morph=True,
                          export_force_sampling=True, export_apply=False, export_image_format="AUTO")
scene.frame_set(1)
print("MODULAR_EXPORT", glb_path, os.path.getsize(glb_path), "bones", len(rig.data.bones),
      "actions", [(track.name, len(track.strips)) for track in rig.animation_data.nla_tracks])
