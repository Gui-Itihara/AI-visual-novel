import json,struct,sys,io
from PIL import Image
from pathlib import Path
p=Path(sys.argv[1]);b=p.read_bytes();jlen=struct.unpack_from('<I',b,12)[0]
g=json.loads(b[20:20+jlen]);binstart=20+jlen+8
rows=[]
for i,img in enumerate(g.get('images',[])):
    if 'bufferView' not in img: rows.append({'index':i,'external':img.get('uri')});continue
    bv=g['bufferViews'][img['bufferView']];start=binstart+bv.get('byteOffset',0);blob=b[start:start+bv['byteLength']]
    try:
        im=Image.open(io.BytesIO(blob));w,h=im.size;fmt=im.format
    except Exception: w=h=0;fmt='unknown'
    rows.append({'index':i,'name':img.get('name'), 'width':w,'height':h,'format':fmt,'bytes':len(blob),'rgbaBytes':w*h*4})
from collections import Counter
print(json.dumps({'images':len(rows),'uncompressedRGBABytes':sum(x.get('rgbaBytes',0) for x in rows),'withMipmapsApproxBytes':round(sum(x.get('rgbaBytes',0) for x in rows)*4/3),'fileBytes':p.stat().st_size,'resolutionCounts':dict(Counter(f"{x.get('width')}x{x.get('height')}" for x in rows)),'largestImages':sorted(rows,key=lambda x:x.get('rgbaBytes',0),reverse=True)[:8]},indent=2))
