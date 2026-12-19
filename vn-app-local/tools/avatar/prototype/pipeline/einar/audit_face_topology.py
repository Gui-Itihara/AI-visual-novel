"""Audit Einar face/eye/mouth topology in an isolated experimental blend."""
import bpy, json, os
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
from collections import Counter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../../.."))
BLEND = os.path.join(ROOT, ".scratch-analysis", "einar-export", "einar_identity_sculpt_poc_v4.blend")
bpy.ops.wm.open_mainfile(filepath=BLEND)
scene = bpy.context.scene
head = bpy.data.objects["GEO-einar_head"]
camera = bpy.data.objects.get("CAM-Camera.1-Face")
shape = head.data.shape_keys
variant = shape.key_blocks.get("POC_Identity_AltA_StructuralSculpt")
for key in shape.key_blocks: key.value = 0.0
depsgraph = bpy.context.evaluated_depsgraph_get()
mouth=[]
if camera and variant:
    for i, v in enumerate(head.data.vertices):
        uv = world_to_camera_view(scene, camera, head.matrix_world @ v.co)
        if 0.32 < uv.x < 0.58 and 0.29 < uv.y < 0.43:
            d = variant.data[i].co - v.co
            mouth.append((i, tuple(round(c,5) for c in v.co), tuple(round(c,5) for c in d), round(uv.x,4), round(uv.y,4)))

rows=[]
for name in ("GEO-einar_head", "GEO-eye.L", "GEO-eye.R", "GEO-eye.cornea.L", "GEO-eye.cornea.R", "Eye_Sphere.L", "Eye_Sphere.R"):
    ob=bpy.data.objects.get(name)
    if ob and ob.type=='MESH':
        mesh=ob.data
        rows.append({"object":name,"vertices":len(mesh.vertices),"polygons":len(mesh.polygons),"loops":len(mesh.loops),"shape_keys":len(mesh.shape_keys.key_blocks)-1 if mesh.shape_keys else 0,"vertex_groups":len(ob.vertex_groups),"modifiers":[(m.name,m.type) for m in ob.modifiers]})
print("FACE_MESHES",json.dumps(rows))
print("MOUTH_PROJECTED_VERTEX_COUNT",len(mouth))
print("MOUTH_LOCAL_BOUNDS",json.dumps({axis:[min(row[1][i] for row in mouth),max(row[1][i] for row in mouth)] for i,axis in enumerate('xyz')} if mouth else {}))
print("MOUTH_SCULPT_DELTA_MAX",json.dumps([max(abs(row[2][i]) for row in mouth) for i in range(3)] if mouth else []))
print("MOUTH_SAMPLE",json.dumps(mouth[:12]))
if camera and variant:
    bands=(("mouth",.26,.38),("nose",.38,.50),("eyes",.50,.66),("forehead",.66,.85),("jaw",.10,.26))
    for label,lo,hi in bands:
        group=[]
        for i,v in enumerate(head.data.vertices):
            uv=world_to_camera_view(scene,camera,head.matrix_world @ v.co)
            if .25 < uv.x < .70 and lo < uv.y < hi:
                delta=variant.data[i].co-v.co
                group.append((v.co,delta))
        if group:
            print("BAND",label,"count",len(group),"z",(min(a[0].z for a in group),max(a[0].z for a in group)),"y",(min(a[0].y for a in group),max(a[0].y for a in group)),"delta_max",[max(abs(a[1][j]) for a in group) for j in range(3)])
print("HEAD_ARMT_MOD",[(m.name,m.type,getattr(getattr(m,'object',None),'name',None)) for m in head.modifiers])
print("HEAD_VERTEX_GROUPS",len(head.vertex_groups))
