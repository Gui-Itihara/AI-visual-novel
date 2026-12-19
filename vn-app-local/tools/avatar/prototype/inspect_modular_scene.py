import bpy, os
path = os.path.join(os.path.dirname(__file__), "human-modular-prototype.blend")
bpy.ops.wm.open_mainfile(filepath=path)
for obj in bpy.context.scene.objects:
    if obj.type == "MESH":
        armature_mods = [m.object.name for m in obj.modifiers if m.type == "ARMATURE" and m.object]
        masks = [(m.name, getattr(m, "vertex_group", ""), getattr(m, "invert_vertex_group", False)) for m in obj.modifiers if m.type == "MASK"]
        print("MESH", obj.name, "verts", len(obj.data.vertices), "groups", len(obj.vertex_groups), "armatures", armature_mods, "masks", masks)
