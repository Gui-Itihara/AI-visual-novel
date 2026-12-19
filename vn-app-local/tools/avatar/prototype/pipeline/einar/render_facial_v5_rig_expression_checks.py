"""Exercise original Einar jaw/mouth controls with the v5 identity key."""
import bpy, os
from mathutils import Vector
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),"../../../../.."))
WORK=os.path.join(ROOT,".scratch-analysis","einar-export","einar_facial_reconstruction_v5.blend")
OUT=os.path.join(ROOT,"tools","avatar","prototype","renders")
bpy.ops.wm.open_mainfile(filepath=WORK)
scene=bpy.context.scene
head=bpy.data.objects["GEO-einar_head"]
rig=bpy.data.objects["RIG-einar"]
keys=head.data.shape_keys.key_blocks
identity=keys["POC_FacialReconstruction_v5"]
cam=bpy.data.objects["CAM-Camera.1-Face"]
target=head.matrix_world @ Vector((0.0,-0.03,1.59))
offset=cam.location-target
dist=offset.length
vert=offset.normalized().z
front=bpy.data.objects.new("POC_v5_expression_front",cam.data.copy())
scene.collection.objects.link(front)
front.data.lens=85.0
front.location=target+Vector((0.0,-(1.0-vert*vert)**0.5,vert))*dist
front.rotation_euler=(target-front.location).to_track_quat("-Z","Y").to_euler()
scene.camera=front
scene.render.engine="CYCLES"
scene.cycles.samples=3
scene.cycles.use_denoising=True
scene.render.resolution_x=scene.render.resolution_y=450
scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
jaw=rig.pose.bones["MSTR-Jaw"]
left=rig.pose.bones["ACT-Mouth_Corner.L"]
right=rig.pose.bones["ACT-Mouth_Corner.R"]

def clear_pose():
    jaw.rotation_mode="XYZ"
    jaw.rotation_euler=(0,0,0)
    left.location=(0,0,0)
    right.location=(0,0,0)
    for k in keys: k.value=0.0
    identity.value=1.0

def render(name):
    bpy.context.view_layer.update()
    print("CONTROL_VALUES",name,"jaw",keys["A_JawOpen"].value,"smile",keys["C_LipsSmile.L"].value,keys["C_LipsSmile.R"].value)
    scene.render.filepath=os.path.join(OUT,name)
    bpy.ops.render.render(write_still=True)

clear_pose()
left.location.x=0.0035
right.location.x=-0.0035
render("einar-reconstruction-v5-derived-smile-check.png")
clear_pose()
jaw.rotation_euler.x=0.045
render("einar-reconstruction-v5-derived-jaw-check.png")
