import bpy, os, sys, json
from mathutils import Vector
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
OUT = os.path.join(ROOT, 'public', 'models', 'avatar-prototype')
os.makedirs(OUT, exist_ok=True)
# MPFB2 must be installed in Blender's user extension repo. This local setup uses the scratch profile.
module = 'bl_ext.user_default.mpfb'
try:
    bpy.ops.preferences.addon_enable(module=module)
except Exception:
    pass
import importlib
mpfb = importlib.import_module(module)
HS = importlib.import_module(module + '.services.humanservice').HumanService
TS = importlib.import_module(module + '.services.targetservice').TargetService
LS = importlib.import_module(module + '.services.locationservice').LocationService
# Clean isolated scene
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
macro = TS.get_default_macro_info_dict()
macro.update({'gender': 0.92, 'age': 0.38, 'muscle': 0.48, 'weight': 0.46, 'height': 0.53, 'proportions': 0.5})
macro['race'] = {'asian': 0.12, 'caucasian': 0.72, 'african': 0.16}
print('MACRO_DEFAULT', macro)
# Keep native MakeHuman topology/targets rather than procedural primitives.
human = HS.create_human(mask_helpers=True, detailed_helpers=False, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
human.name = 'Prototype Human | CC0 MakeHuman topology'
# smooth display normals
for p in human.data.polygons: p.use_smooth = True
# Apply free CC0 skin material, native high-poly eye proxy, natural hair mesh, casual clothing.
data = LS.get_mpfb_data
skin = os.path.join(LS.get_user_data('skins'), 'middleage_caucasian_male', 'middleage_caucasian_male.mhmat')
HS.set_character_skin(skin, human, skin_type='ENHANCED_SSS')
assets = os.path.join(os.path.dirname(LS.get_user_data()), 'data')
# Add eye geometry and hair/clothes using the standard MakeHuman asset loader.
for rel, typ in [('eyes/high-poly/high-poly.mhclo','Eyes'),('hair/short03/short03.mhclo','Hair'),('clothes/male_casualsuit03/male_casualsuit03.mhclo','Clothes'),('clothes/shoes02/shoes02.mhclo','Clothes')]:
    path = os.path.join(LS.get_user_data(rel.split('/')[0]), *rel.split('/')[1:])
    if not os.path.exists(path):
        # asset files resolved from MPFB data directory
        path = os.path.join(LS.get_user_data(), *rel.split('/'))
    print('ASSET',typ,path,os.path.exists(path))
    if os.path.exists(path):
        try: HS.add_mhclo_asset(path, human, asset_type=typ, subdiv_levels=1, set_up_rigging=True)
        except Exception as e: print('ASSET ERROR',path,repr(e))
# Rig weights from MPFB's humanoid rig data
try:
    rig = HS.add_builtin_rig(human, 'game_engine', import_weights=True)
    print('RIG',rig)
except Exception as e: print('RIG ERROR',repr(e))
# Studio floor and photographic three-point lighting
world=bpy.data.worlds.new('Neutral studio world') if not bpy.data.worlds else bpy.data.worlds[0]
bpy.context.scene.world=world; world.use_nodes=True; world.node_tree.nodes['Background'].inputs['Color'].default_value=(0.26,0.29,0.34,1); world.node_tree.nodes['Background'].inputs['Strength'].default_value=0.35
# camera looks toward front (MakeHuman faces -Y)
def point(obj, target): obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
def area(name, loc, power, size, color):
    bpy.ops.object.light_add(type='AREA', location=loc); o=bpy.context.object; o.name=name; o.data.energy=power; o.data.shape='DISK'; o.data.size=size; o.data.color=color; point(o,(0,0,1.0))
area('Key softbox',(-3,-4,5),850,3.5,(1.0,.82,.72)); area('Fill softbox',(3,-2,3),500,3,(.72,.82,1)); area('Rim',(1,2,4),1000,2,(1,.9,.76))
bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,0)); floor=bpy.context.object; floor.name='Studio floor'; mat=bpy.data.materials.new('Matte studio'); mat.diffuse_color=(.12,.14,.17,1); mat.use_nodes=True; mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.12,.14,.17,1); mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.82; floor.data.materials.append(mat)
bpy.ops.object.camera_add(location=(3.1,-6.2,2.7)); cam=bpy.context.object; cam.name='Inspection camera'; point(cam,(0,0,1.0)); cam.data.lens=52; bpy.context.scene.camera=cam
scene=bpy.context.scene; scene.render.engine='CYCLES'; scene.cycles.samples=48; scene.cycles.use_denoising=True
scene.render.resolution_x=1200; scene.render.resolution_y=1500; scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'; scene.render.film_transparent=False
# Color management
scene.view_settings.view_transform='AgX'; scene.view_settings.look='AgX - Medium High Contrast'
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'human-prototype.blend'))
# Export self-contained glb with embedded maps and rig.
for ob in bpy.context.selected_objects: ob.select_set(False)
for ob in bpy.context.scene.objects:
    if ob.type in {'MESH','ARMATURE'} and ob.name not in {'Studio floor'}: ob.select_set(True)
bpy.context.view_layer.objects.active=human
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'human-prototype.glb'), export_format='GLB', use_selection=True, export_animations=True, export_skins=True, export_morph=True, export_apply=False, export_image_format='AUTO')
scene.render.filepath=os.path.join(ROOT,'tools','avatar','prototype','renders','beauty.png'); os.makedirs(os.path.dirname(scene.render.filepath),exist_ok=True)
bpy.ops.render.render(write_still=True)
print('DONE',len(human.data.vertices),len(bpy.context.scene.objects))



