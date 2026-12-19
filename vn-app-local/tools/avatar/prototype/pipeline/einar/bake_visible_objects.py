import bpy,os,json,re,time
from pathlib import Path
base=Path(bpy.data.filepath).parent;out=base/'bakes'/'objects';out.mkdir(parents=True,exist_ok=True)
s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=1
s.render.bake.margin=12;s.render.bake.use_pass_color=True;s.render.bake.use_pass_direct=False;s.render.bake.use_pass_indirect=False
char=bpy.data.collections.get('CH-einar');members=set(char.all_objects) if char else set(s.objects)
objs=[o for o in members if o.type=='MESH' and o.visible_get() and not o.name.startswith('WGT-') and not any(t in o.name for t in ['.proxy','.base','_preview']) and len(o.data.polygons)>0]
sizes={'GEO-einar_eye':2048,'GEO-eye':2048,'GEO-einar_hat':2048,'GEO-einar_jacket_main':2048,'GEO-einar_sweater':2048,'GEO-einar_pants_main':2048}
def size_for(o):
 if o.name=='GEO-einar_head':return 0
 for k,v in sizes.items():
  if o.name.startswith(k):return v
 if any(x in o.name for x in ['jacket','pants','boot','glove','fingers','GEO-body_anchor','GEO-hand_wrist']):return 1024
 if len(o.data.polygons)>3000:return 1024
 return 512
for o in objs:
 size=size_for(o)
 if not size or not o.material_slots:continue
 uv=o.data.uv_layers.active_render or o.data.uv_layers.get('UVMap') or (o.data.uv_layers[0] if len(o.data.uv_layers) else None)
 if not uv: print('SKIP_NO_UV',o.name,flush=True);continue
 o.data.uv_layers.active=uv
 image=bpy.data.images.new('BAKE_'+re.sub(r'[^A-Za-z0-9_]+','_',o.name),size,size,alpha=False,float_buffer=False)
 targets=[]
 for slot in o.material_slots:
  m=slot.material
  if not m:continue
  if not m.use_nodes:m.use_nodes=True
  n=m.node_tree.nodes.new('ShaderNodeTexImage');n.name='GLTF_BAKE_TARGET';n.image=image
  for x in m.node_tree.nodes:x.select=False
  n.select=True;m.node_tree.nodes.active=n;targets.append((m,n))
 if not targets:continue
 for x in bpy.context.view_layer.objects:x.select_set(False)
 o.select_set(True);bpy.context.view_layer.objects.active=o
 print('BAKE_OBJECT_START',o.name,'uv',uv.name,'size',size,'polys',len(o.data.polygons),'mats',len(targets),flush=True)
 try:
  with bpy.context.temp_override(object=o,active_object=o,selected_objects=[o],selected_editable_objects=[o]):
   bpy.ops.object.bake(type='DIFFUSE',pass_filter={'COLOR'},margin=12,use_clear=True)
  image.filepath_raw=str(out/f'{re.sub(r"[^A-Za-z0-9_]+","_",o.name)}_{size}.png');image.file_format='PNG';image.save()
  print('BAKE_OBJECT_DONE',o.name,os.path.getsize(image.filepath_raw),flush=True)
 except Exception as e: print('BAKE_OBJECT_FAIL',o.name,repr(e),flush=True)
 finally:
  for m,n in targets:m.node_tree.nodes.remove(n)
print('BAKE_OBJECTS_FINISHED',len(objs),flush=True)
