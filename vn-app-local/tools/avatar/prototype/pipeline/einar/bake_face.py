import bpy,os,json
from pathlib import Path
base=Path(bpy.data.filepath).parent
out=base/'bakes';out.mkdir(exist_ok=True)
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=1
scene.render.bake.margin=16;scene.render.bake.use_pass_color=True;scene.render.bake.use_pass_direct=False;scene.render.bake.use_pass_indirect=False
obj=bpy.data.objects['GEO-einar_head']
uv=obj.data.uv_layers.get('UVMap')
if uv: obj.data.uv_layers.active=uv
for other in bpy.context.view_layer.objects: other.select_set(False)
obj.select_set(True);bpy.context.view_layer.objects.active=obj
material=obj.material_slots[0].material
results=[]
for label,size,baketype,colorspace,filterset in [
 ('base',2048,'DIFFUSE','sRGB',{'COLOR'}),
 ('roughness',1024,'ROUGHNESS','Non-Color',None),
 ('normal',2048,'NORMAL','Non-Color',None),
]:
 image=bpy.data.images.new('EinarHead_'+label,size,size,alpha=False,float_buffer=False)
 image.colorspace_settings.name=colorspace
 node=material.node_tree.nodes.new('ShaderNodeTexImage');node.name='GLTF_BAKE_TARGET_'+label;node.image=image
 for n in material.node_tree.nodes: n.select=False
 node.select=True;material.node_tree.nodes.active=node
 kw={'type':baketype,'margin':16,'use_clear':True}
 if filterset is not None: kw['pass_filter']=filterset
 print('BAKE_START',label,size,baketype,flush=True)
 with bpy.context.temp_override(object=obj,active_object=obj,selected_objects=[obj],selected_editable_objects=[obj]):
  bpy.ops.object.bake(**kw)
 image.filepath_raw=str(out/f'einar_head_{label}_{size}.png');image.file_format='PNG';image.save()
 results.append({'label':label,'size':size,'path':image.filepath_raw,'bytes':os.path.getsize(image.filepath_raw)})
 print('BAKE_DONE',json.dumps(results[-1]),flush=True)
 material.node_tree.nodes.remove(node)
print('BAKE_RESULTS',json.dumps(results))
