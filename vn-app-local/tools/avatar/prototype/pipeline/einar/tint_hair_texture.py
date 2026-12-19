import bpy,os
from pathlib import Path
base=Path(bpy.data.filepath).parent
src=bpy.data.images.load(str(base/'textures'/'einar.hair.color.tif'),check_existing=True)
src.colorspace_settings.name='Non-Color'
w,h=map(int,src.size);pixels=list(src.pixels)
out=bpy.data.images.new('Einar_Hair_Color_GLTF',w,h,alpha=False,float_buffer=False)
out.colorspace_settings.name='sRGB';result=[]
lo=(.32,.29,.24);mid=(.58,.54,.47);hi=(.86,.82,.73)
for i in range(w*h):
 v=max(0,min(1,pixels[i*4]));
 if v<.5:t=v*2;color=tuple(lo[k]*(1-t)+mid[k]*t for k in range(3))
 else:t=(v-.5)*2;color=tuple(mid[k]*(1-t)+hi[k]*t for k in range(3))
 result.extend((*color,1.0))
out.pixels=result;out.filepath_raw=str(base/'bakes'/'hair_color_tinted.png');out.file_format='PNG';out.save()
print('HAIR_TEXTURE',w,h,os.path.getsize(out.filepath_raw))
