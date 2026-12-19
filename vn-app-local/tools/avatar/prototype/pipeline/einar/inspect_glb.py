import struct,json,os,collections,sys
from pathlib import Path
p=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).parent/'einar_experimental.glb'
data=open(p,'rb').read(); magic,version,total=struct.unpack_from('<4sII',data,0)
length,kind=struct.unpack_from('<I4s',data,12); gltf=json.loads(data[20:20+length].decode('utf8'))
accessors=gltf.get('accessors',[]); meshes=gltf.get('meshes',[]); triangles=0; vertex_count=0; mesh_prim=0
for m in meshes:
 for prim in m.get('primitives',[]):
  mesh_prim+=1
  pos=prim.get('attributes',{}).get('POSITION')
  if pos is not None: vertex_count+=accessors[pos].get('count',0)
  if prim.get('mode',4)==4:
   idx=prim.get('indices')
   triangles+=(accessors[idx]['count']//3) if idx is not None else (accessors[pos]['count']//3 if pos is not None else 0)
print(json.dumps({'fileBytes':len(data),'glbVersion':version,'meshes':len(meshes),'primitives':mesh_prim,'vertices':vertex_count,'triangles':triangles,'materials':len(gltf.get('materials',[])),'textures':len(gltf.get('textures',[])),'images':len(gltf.get('images',[])),'skins':len(gltf.get('skins',[])),'joints':sum(len(s.get('joints',[])) for s in gltf.get('skins',[])),'animations':len(gltf.get('animations',[])),'nodes':len(gltf.get('nodes',[])),'morphTargets':sum(len(p.get('targets',[])) for m in meshes for p in m.get('primitives',[])),'extensionsUsed':gltf.get('extensionsUsed',[]),'bufferBytes':gltf.get('buffers',[{}])[0].get('byteLength',0)},indent=2))
