import bpy, json
from pathlib import Path
rig = bpy.data.objects.get('RIG-einar')
bones = list(rig.data.bones) if rig else []
weighted = set()
mesh_rows=[]
char=bpy.data.collections.get('CH-einar')
members=char.all_objects if char else bpy.context.scene.objects
for o in members:
    if o.type != 'MESH':
        continue
    if not o.visible_get() or o.hide_render or o.name.startswith('WGT-') or any(t in o.name for t in ['.proxy','.base','_preview']):
        continue
    used=set()
    for v in o.data.vertices:
        for g in v.groups:
            if g.weight > 1e-5 and g.group < len(o.vertex_groups):
                used.add(o.vertex_groups[g.group].name)
    if used:
        weighted |= used
    keys=[]
    if o.data.shape_keys:
        keys=[k.name for k in o.data.shape_keys.key_blocks if k.name!='Basis']
    if used or keys:
        mesh_rows.append({'mesh':o.name,'weightedGroups':len(used),'shapeKeys':len(keys),'keyNames':keys})
deform={b.name for b in bones if b.use_deform}
weighted_deform=weighted & deform
required=set(weighted_deform)
for n in list(weighted_deform):
    b=rig.data.bones.get(n)
    while b and b.parent:
        required.add(b.parent.name);b=b.parent
summary={
 'armature':rig.name if rig else None,
 'bones':len(bones),
 'deformBones':len(deform),
 'weightedGroupsAcrossMeshes':len(weighted),
 'weightedDeformBones':len(weighted_deform),
 'deformBonesPlusAncestors':len(required),
 'weightedGroupsNotDeform':sorted(weighted-deform),
 'deformBonesNeverWeighted':sorted(deform-weighted),
 'weightedGroups':sorted(weighted),
 'shapeKeyCount':sum(r['shapeKeys'] for r in mesh_rows),
 'shapeKeyMeshes':mesh_rows,
}
path=Path(bpy.data.filepath).parent/'rig_analysis.json'
path.write_text(json.dumps(summary,indent=2),encoding='utf8')
print(json.dumps({k:v for k,v in summary.items() if k!='shapeKeyMeshes'},indent=2),flush=True)
print('SHAPEKEY_MESHES',json.dumps(mesh_rows,ensure_ascii=False),flush=True)
