import bpy, os
from collections import Counter

path = os.path.join(os.path.dirname(__file__), "../../../public/models/avatar-prototype/human-prototype.blend")
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(path))
for obj in bpy.context.scene.objects:
    if obj.type != "MESH":
        continue
    print("MESH", obj.name, "verts", len(obj.data.vertices), "parent", obj.parent.name if obj.parent else None,
          "groups", len(obj.vertex_groups), "mods", [(m.type, m.object.name if m.type == "ARMATURE" and m.object else None) for m in obj.modifiers])
    if obj.vertex_groups:
        print("GROUPS", obj.name, [g.name for g in obj.vertex_groups[:8]])
for obj in bpy.context.scene.objects:
    if obj.type == "ARMATURE":
        print("ARMATURE", obj.name, "bones", len(obj.data.bones), "actions", [a.name for a in bpy.data.actions])
