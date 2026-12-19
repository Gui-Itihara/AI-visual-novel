import bpy,os,re
from pathlib import Path
base=Path(bpy.data.filepath).parent;out=base/'bakes'/'pbr';out.mkdir(parents=True,exist_ok=True)
s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=1;s.render.bake.margin=16
targets=['GEO-einar_hat','GEO-einar_jacket_main','GEO-einar_sweater','GEO-einar_pants_main','GEO-einar_boot_main.L','GEO-einar_boot_main.R']
def safe(n):return re.sub(r'[^A-Za-z0-9_]+','_',n)
for name in targets:
 o=bpy.data.objects.get(name)
 if not o or o.type!='MESH' or not o.data.uv_layers:continue
 uv=o.data.uv_layers.get('UVMap') or o.data.uv_layers[0];o.data.uv_layers.active=uv
 for label,baketype in [('roughness','ROUGHNESS'),('normal','NORMAL')]:
  size=1024;im=bpy.data.images.new(f'BAKE_{safe(name)}_{label}',size,size,alpha=False,float_buffer=False)
  im.colorspace_settings.name='Non-Color'; nodes=[]
  for slot in o.material_slots:
   m=slot.material
   if not m:continue
   if not m.use_nodes:m.use_nodes=True
   n=m.node_tree.nodes.new('ShaderNodeTexImage');n.name='GLTF_BAKE_TARGET';n.image=im
   for x in m.node_tree.nodes:x.select=False
   n.select=True;m.node_tree.nodes.active=n;nodes.append((m,n))
  for x in bpy.context.view_layer.objects:x.select_set(False)
  o.select_set(True);bpy.context.view_layer.objects.active=o
  try:
   print('BAKE_PBR_START',name,label,flush=True)
   with bpy.context.temp_override(object=o,active_object=o,selected_objects=[o],selected_editable_objects=[o]):bpy.ops.object.bake(type=baketype,margin=16,use_clear=True)
   im.filepath_raw=str(out/f'{safe(name)}_{label}.png');im.file_format='PNG';im.save()
   print('BAKE_PBR_DONE',name,label,os.path.getsize(im.filepath_raw),flush=True)
  except Exception as e:print('BAKE_PBR_FAIL',name,label,repr(e),flush=True)
  finally:
   for m,n in nodes:m.node_tree.nodes.remove(n)
