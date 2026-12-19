import bpy, os, re
from pathlib import Path
base=Path(bpy.data.filepath).parent
out=base/'bakes'/'objects';out.mkdir(parents=True,exist_ok=True)
s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=1
s.render.bake.margin=16;s.render.bake.use_pass_color=True
s.render.bake.use_pass_direct=False;s.render.bake.use_pass_indirect=False
for name in ['GEO-eye.L','GEO-eye.R']:
    o=bpy.data.objects[name]
    uv=o.data.uv_layers.get('GLTFAtlas') or o.data.uv_layers.new(name='GLTFAtlas')
    o.data.uv_layers.active=uv
    for x in bpy.context.view_layer.objects:x.select_set(False)
    o.select_set(True);bpy.context.view_layer.objects.active=o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(island_margin=.012,area_weight=0.0,correct_aspect=True,scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    image=bpy.data.images.new('BAKE_'+name.replace('.','_'),2048,2048,alpha=False,float_buffer=False)
    targets=[]
    for slot in o.material_slots:
        m=slot.material
        if not m:continue
        if not m.use_nodes:m.use_nodes=True
        n=m.node_tree.nodes.new('ShaderNodeTexImage');n.name='GLTF_BAKE_TARGET';n.image=image
        for x in m.node_tree.nodes:x.select=False
        n.select=True;m.node_tree.nodes.active=n;targets.append((m,n))
    for x in bpy.context.view_layer.objects:x.select_set(False)
    o.select_set(True);bpy.context.view_layer.objects.active=o
    path=out/(re.sub(r'[^A-Za-z0-9_]+','_',name)+'_2048.png')
    with bpy.context.temp_override(object=o,active_object=o,selected_objects=[o],selected_editable_objects=[o]):
        bpy.ops.object.bake(type='DIFFUSE',pass_filter={'COLOR'},margin=16,use_clear=True)
    image.filepath_raw=str(path);image.file_format='PNG';image.save()
    print('EYE_BAKE',name,'UV','GLTFAtlas','bytes',os.path.getsize(path),flush=True)
    for m,n in targets:m.node_tree.nodes.remove(n)
bpy.ops.wm.save_as_mainfile(filepath=str(base/'einar_working.blend'))
print('SAVED_EYE_ATLAS_COPY',base/'einar_working.blend',flush=True)
