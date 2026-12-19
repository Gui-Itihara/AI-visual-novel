import bpy, os
from mathutils import Vector
root=os.path.abspath('.')
blend=os.path.join(root,'public/models/avatar-prototype/human-prototype.blend')
out=os.path.join(root,'tools/avatar/prototype/renders')
os.makedirs(out,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=blend)
s=bpy.context.scene;s.render.engine='BLENDER_WORKBENCH';s.display.shading.light='STUDIO';s.display.shading.color_type='MATERIAL';s.display.shading.show_shadows=True;s.display.shading.show_cavity=True;s.display.shading.cavity_type='BOTH';s.render.resolution_x=720;s.render.resolution_y=900;s.render.resolution_percentage=100
cam=s.camera
views={'front':((0,-4.5,1.9),(0,0,.9)),'profile':((4.0,0,1.65),(0,0,1.0)),'back':((0,4.5,1.9),(0,0,.9)),'quarter':((1.8,-3.8,2.1),(0,0,.95)),'face':((0,-1.45,1.62),(0,0,1.48))}
for name,(pos,target) in views.items():
 cam.location=pos; cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler(); cam.data.lens=50 if name!='face' else 65
 s.render.filepath=os.path.join(out,name+'.png'); bpy.ops.render.render(write_still=True); print('VIEW',name)
