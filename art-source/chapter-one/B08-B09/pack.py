from PIL import Image
import numpy as np,hashlib,json
from pathlib import Path
p=Path(__file__).resolve().parent/'source'
im=Image.open(p/'movement-original.png').convert('RGBA')
spec=[('wind',0,512,768,1024,.19,.5),('wisp',768,512,1536,1024,.19,.5),('dust',768,0,1536,512,.5,.79)]
r={}
for id,l,t,rgt,b,px,py in spec:
 a=np.array(im.crop((l,t,rgt,b)));a[a[:,:,3]<12]=0;src=Image.fromarray(a);bbox=src.getbbox();assert bbox
 src=src.crop(bbox);src.thumbnail((280,140),Image.Resampling.LANCZOS)
 ar=np.array(src);ar[ar[:,:,3]<8]=0;src=Image.fromarray(ar);src.save(p/(id+'.png'))
 r[id]={'crop':[l,t,rgt,b],'size':list(src.size),'pivot':[round(src.width*px,2),round(src.height*py,2)],'sha256':hashlib.sha256((p/(id+'.png')).read_bytes()).hexdigest()}
f=p/'contact_sparks.png';a=Image.open(f);r['contact_sparks']={'source':'B01-B02/source/blue_sparks.png','size':list(a.size),'pivot':[a.width*.5,a.height*.5],'sha256':hashlib.sha256(f.read_bytes()).hexdigest()}
(p/'receipt.json').write_text(json.dumps(r,indent=2)+'\n')
print({k:x['size'] for k,x in r.items()})
