import bpy,os,json,re,math
from pathlib import Path
from mathutils import Vector
base=Path(bpy.data.filepath).parent; maps=base/'bakes'; baked_dir=maps/'objects'
scene=bpy.context.scene
ATTR='HairTint'
def safe(n):return re.sub(r'[^A-Za-z0-9_]+','_',n)
def tex_node(mat,image,colorspace=None,uv_name='UVMap'):
 n=mat.node_tree.nodes.new('ShaderNodeTexImage');n.image=image
 if colorspace:n.image.colorspace_settings.name=colorspace
 uv=mat.node_tree.nodes.new('ShaderNodeUVMap');uv.uv_map=uv_name;mat.node_tree.links.new(uv.outputs['UV'],n.inputs['Vector'])
 return n
def pbr(name,base_image,rough=.68,normal_image=None,metal=0.0,vertex=False,uv_name='UVMap'):
 m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(.45,.4,.36,1)
 nd=m.node_tree.nodes;nd.clear();out=nd.new('ShaderNodeOutputMaterial');bs=nd.new('ShaderNodeBsdfPrincipled');m.node_tree.links.new(bs.outputs['BSDF'],out.inputs['Surface'])
 if base_image:
  t=tex_node(m,base_image,'sRGB',uv_name);m.node_tree.links.new(t.outputs['Color'],bs.inputs['Base Color'])
 if vertex:
  c=nd.new('ShaderNodeVertexColor');c.layer_name=ATTR
  if base_image:
   t=next(n for n in nd if n.type=='TEX_IMAGE')
   mul=nd.new('ShaderNodeMixRGB');mul.blend_type='MULTIPLY';mul.inputs[0].default_value=1.0;m.node_tree.links.new(t.outputs['Color'],mul.inputs[1]);m.node_tree.links.new(c.outputs['Color'],mul.inputs[2]);m.node_tree.links.new(mul.outputs['Color'],bs.inputs['Base Color'])
  else:m.node_tree.links.new(c.outputs['Color'],bs.inputs['Base Color'])
 bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
 if normal_image:
  normal_image.colorspace_settings.name='Non-Color'
  t=tex_node(m,normal_image,'Non-Color',uv_name)
  nm=nd.new('ShaderNodeNormalMap')
  m.node_tree.links.new(t.outputs['Color'],nm.inputs['Color'])
  m.node_tree.links.new(nm.outputs['Normal'],bs.inputs['Normal'])
 return m
# Face: Cycles baked maps retain the original skin shading layers, roughness, and tangent detail.
head=bpy.data.objects.get('GEO-einar_head')
if head:
 base_img=bpy.data.images.load(str(maps/'einar_head_base_2048.png'),check_existing=True)
 rough_img=bpy.data.images.load(str(maps/'einar_head_roughness_1024.png'),check_existing=True)
 normal_img=bpy.data.images.load(str(maps/'einar_head_normal_2048.png'),check_existing=True);normal_img.colorspace_settings.name='Non-Color'
 rough_img.colorspace_settings.name='Non-Color'
 mat=pbr('Einar_Skin_Baked_GLTF',base_img,rough=.7)
 nd=mat.node_tree.nodes;bs=next(n for n in nd if n.type=='BSDF_PRINCIPLED')
 r=tex_node(mat,rough_img,'Non-Color');mat.node_tree.links.new(r.outputs['Color'],bs.inputs['Roughness'])
 t=next(n for n in nd if n.type=='TEX_IMAGE')
 nm=nd.new('ShaderNodeNormalMap');nt=tex_node(mat,normal_img,'Non-Color');mat.node_tree.links.new(nt.outputs['Color'],nm.inputs['Color']);mat.node_tree.links.new(nm.outputs['Normal'],bs.inputs['Normal'])
 bs.inputs['Subsurface Weight'].default_value=.08
 head.data.materials.clear();head.data.materials.append(mat)
# Other visible meshes use Cycles-baked material base color, never viewport color as the texture source.
char=bpy.data.collections.get('CH-einar');members=set(char.all_objects) if char else set(scene.objects)
missing=[];assigned=0
for o in members:
 if o.type!='MESH' or o.name=='GEO-einar_head' or not o.visible_get() or o.hide_render or o.name.startswith('WGT-') or not len(o.data.polygons):continue
 path=baked_dir/f'{safe(o.name)}_{2048 if any(o.name.startswith(k) for k in ["GEO-eye","GEO-einar_hat","GEO-einar_jacket_main","GEO-einar_sweater","GEO-einar_pants_main"]) else 1024 if any(k in o.name for k in ["jacket","pants","boot","glove","fingers","GEO-body_anchor","GEO-hand_wrist"]) or len(o.data.polygons)>3000 else 512}.png'
 if not path.exists():
  # Preserve a physically based source material only when no successful bake exists; record the miss.
  missing.append(o.name);continue
 image=bpy.data.images.load(str(path),check_existing=True)
 uv_name='GLTFAtlas' if o.name in {'GEO-eye.L','GEO-eye.R'} else 'UVMap'
 if uv_name=='GLTFAtlas' and o.data.uv_layers.get(uv_name):
  for layer in list(o.data.uv_layers):
   if layer.name!=uv_name:o.data.uv_layers.remove(layer)
  o.data.uv_layers.active=o.data.uv_layers[uv_name]
 metal=.72 if any(k in o.name.lower() for k in ['arm','bolt','hyd_','motor','frame','wrist','guard','fastener','steel']) else 0.0
 rough=.42 if metal else .72
 normpath=base/'bakes'/'pbr'/f'{safe(o.name)}_normal.png'
 roughpath=base/'bakes'/'pbr'/f'{safe(o.name)}_roughness.png'
 norm=bpy.data.images.load(str(normpath),check_existing=True) if normpath.exists() else None
 rmap=bpy.data.images.load(str(roughpath),check_existing=True) if roughpath.exists() else None
 if rmap:rmap.colorspace_settings.name='Non-Color'
 m=pbr('Einar_Baked_'+safe(o.name),image,rough,normal_image=norm,metal=metal,uv_name=uv_name)
 if 'eye.cornea' in o.name.lower():
  # The baked diffuse atlas is not a useful substitute for a transparent corneal shell.
  # Retain the source shell geometry, but use a glTF-compatible clear, low-roughness layer.
  bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
  for link in list(m.node_tree.links):
   if link.to_node==bs and link.to_socket==bs.inputs['Base Color']:m.node_tree.links.remove(link)
  bs.inputs['Base Color'].default_value=(1,1,1,1);bs.inputs['Alpha'].default_value=.12
  bs.inputs['Roughness'].default_value=.025;bs.inputs['IOR'].default_value=1.376
  bs.inputs['Coat Weight'].default_value=.9
  m.surface_render_method='DITHERED'
  image=None
 if rmap:
  bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');rn=tex_node(m,rmap,'Non-Color');m.node_tree.links.new(rn.outputs['Color'],bs.inputs['Roughness'])
 o.data.materials.clear();o.data.materials.append(m)
 for poly in o.data.polygons:poly.material_index=0
 assigned+=1
print('BAKED_MESH_MATERIALS',assigned,'MISSING',missing,flush=True)
# Convert the native Blender groom curves into two crossed, tapered polygon ribbons per strand.
# Source paths are sampled, not replaced by spheres or generic primitives.
rig=bpy.data.objects.get('RIG-einar')
head_bone=next((b.name for b in rig.data.bones if b.use_deform and 'head' in b.name.lower()),None) if rig else None
hair_image_path=base/'bakes'/'hair_color_tinted.png'
hair_image=bpy.data.images.load(str(hair_image_path),check_existing=True) if hair_image_path.exists() else None
hairmat=pbr('Einar_Groom_Cards_GLTF',hair_image,.72,metal=0.0,vertex=True)
verts=[];faces=[];uvs=[];tints=[];hair_sources=[];rig_inv=rig.matrix_world.inverted() if rig else None
view=Vector((0,-1,0))
for o in list(scene.objects):
 if o.type!='CURVES' or not o.name.startswith('GEO-einar_'):continue
 d=o.data;posattr=d.attributes.get('position');rattr=d.attributes.get('radius');uvattr=d.attributes.get('surface_uv_coordinate')
 if not posattr:continue
 transform=(rig_inv@o.matrix_world) if rig_inv else o.matrix_world.copy()
 linear=transform.to_3x3()
 light=(.92,.87,.78) if any(k in o.name for k in ['beard','mustache','eyebrow']) else (.72,.69,.63)
 dark=(.62,.58,.51) if any(k in o.name for k in ['beard','mustache','eyebrow']) else (.43,.40,.36)
 start_verts=len(verts);strands=0
 for ci,curve in enumerate(d.curves):
  count=curve.points_length
  if count<2:continue
  first=curve.first_point_index;ids=list(range(first,first+count,2))
  if ids[-1]!=first+count-1:ids.append(first+count-1)
  if len(ids)<2:continue
  points=[transform@Vector(posattr.data[i].vector) for i in ids]
  radii=[max(0.00009,(rattr.data[i].value if rattr else .00008)*2.8) for i in ids]
  uvroot=tuple(uvattr.data[ci].vector) if uvattr and ci<len(uvattr.data) else (.5,.5)
  for crossed in range(2):
   card=[]
   for j,p in enumerate(points):
    tangent=(points[min(j+1,len(points)-1)]-points[max(j-1,0)]).normalized()
    facing=linear@view
    side=tangent.cross(facing)
    if side.length<1e-6:side=tangent.cross(Vector((1,0,0)))
    side.normalize()
    if crossed:side=tangent.cross(side).normalized()
    t=j/(len(points)-1); taper=1.0 if t<.92 else max(.08,(1.0-t)/.08)
    width=radii[j]*taper
    ix=len(verts);card.append((ix,ix+1));verts.extend([p-side*width,p+side*width])
    uvs.extend([uvroot,uvroot])
    tint=tuple(dark[k]*(1-t)+light[k]*t for k in range(3))
    tints.extend([(*tint,1),(*tint,1)])
   for j in range(len(card)-1):
    a,b=card[j];c,e=card[j+1]
    faces.append((a,b,e,c))
  strands+=1
 hair_sources.append({'name':o.name,'curves':len(d.curves),'points':len(d.points),'ribbonVertices':len(verts)-start_verts,'strands':strands})
print('GROOM_COUNTS',json.dumps(hair_sources),flush=True)
if verts and rig:
 mesh=bpy.data.meshes.new('Einar_Groom_Card_Mesh');mesh.from_pydata(verts,[],faces);mesh.update()
 uv=mesh.uv_layers.new(name='UVMap')
 for poly in mesh.polygons:
  for li in poly.loop_indices:uv.data[li].uv=uvs[mesh.loops[li].vertex_index]
 col=mesh.color_attributes.new(name=ATTR,type='FLOAT_COLOR',domain='POINT')
 for i,c in enumerate(tints):col.data[i].color=c
 mesh.color_attributes.active_color=col
 obj=bpy.data.objects.new('GEO-einar_groom_cards',mesh);scene.collection.objects.link(obj);obj.parent=rig;obj.matrix_world=rig.matrix_world.copy()
 obj.data.materials.append(hairmat)
 if head_bone:
  group=obj.vertex_groups.new(name=head_bone);group.add(list(range(len(verts))),1.0,'REPLACE')
  mod=obj.modifiers.new('RIG-GroomHead','ARMATURE');mod.object=rig
 print('GROOM_MESH',len(verts),'verts',len(faces),'quads','head_bone',head_bone,flush=True)
# Export only visible Einar collection content plus the converted groom and the one deform rig.
members=set(char.all_objects) if char else set(scene.objects);members.add(bpy.data.objects.get('GEO-einar_groom_cards'))
chosen=[]
for o in members:
 if not o or o.name.startswith('WGT-'):continue
 if o.type=='ARMATURE' and o.name!='RIG-einar':continue
 if o.type!='MESH':continue
 if o.type=='MESH' and o.name=='GEO-einar_groom_cards':chosen.append(o);continue
 if not o.visible_get() or o.hide_render or not len(o.data.polygons):continue
 chosen.append(o)
if rig and rig not in chosen:chosen.append(rig)
for o in bpy.context.view_layer.objects:o.select_set(False)
for o in chosen:o.select_set(True)
bpy.context.view_layer.objects.active=rig
target=base/'einar_baked_experimental.glb'
print('EXPORT_BAKED_START',len(chosen),'objects',flush=True)
res=bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',use_selection=True,export_materials='EXPORT',export_image_format='AUTO',export_animations=False,export_skins=True,export_morph=True,export_morph_normal=True,export_apply=True,export_gn_mesh=True,export_copyright='Einar Rig (CC-BY) Blender Foundation | studio.blender.org',export_draco_mesh_compression_enable=False)
print('EXPORT_BAKED_RESULT',res,os.path.getsize(target) if target.exists() else None,'MISSING_BAKES',missing,flush=True)
with open(base/'baked_manifest.json','w',encoding='utf8') as f:json.dump({'missingBakes':missing,'bakedMeshMaterials':assigned,'hairSources':hair_sources,'hairVertices':len(verts),'hairQuads':len(faces),'headBone':head_bone},f,indent=2)
