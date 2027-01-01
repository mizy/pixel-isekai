from PIL import Image
import numpy as np,hashlib,json
from pathlib import Path
p=Path(__file__).resolve().parent/'source'
im=Image.open(p/'impact-crescent-original.png').convert('RGBA')
spec=[('ring',0,0,640,512,.50,.52),('dust',640,0,1080,512,.50,.79),('gold_sparks',1080,0,1536,512,.5,.5),('crescent',0,512,640,1024,.79,.5),('trail',640,512,1080,1024,.79,.5),('blue_sparks',1080,512,1536,1024,.50,.5)]
r={}
for id,l,t,rgt,b,px,py in spec:
 a=np.array(im.crop((l,t,rgt,b)));a[a[:,:,3]<12]=0;src=Image.fromarray(a);bbox=src.getbbox();assert bbox
 src=src.crop(bbox);src.thumbnail((280,180),Image.Resampling.LANCZOS)
 ar=np.array(src);ar[ar[:,:,3]<8]=0;src=Image.fromarray(ar);src.save(p/(id+'.png'))
 r[id]={'crop':[l,t,rgt,b],'size':list(src.size),'pivot':[round(src.width*px,2),round(src.height*py,2)],'sha256':hashlib.sha256((p/(id+'.png')).read_bytes()).hexdigest()}
(p/'receipt.json').write_text(json.dumps(r,indent=2)+'\n')
print({k:x['size'] for k,x in r.items()})
