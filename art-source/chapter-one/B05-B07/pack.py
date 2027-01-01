from PIL import Image
import numpy as np,hashlib,json
from pathlib import Path
p=Path(__file__).resolve().parent/'source';im=Image.open(p/'mineral-original.png').convert('RGBA')
spec=[('gather',0,0,768,512,.5,.5),('grit',768,0,1536,512,.36,.67)]
r={}
for id,l,t,rgt,b,px,py in spec:
 a=np.array(im.crop((l,t,rgt,b)));a[a[:,:,3]<12]=0;src=Image.fromarray(a);bbox=src.getbbox();assert bbox
 src=src.crop(bbox);src.thumbnail((260,180),Image.Resampling.LANCZOS)
 ar=np.array(src);ar[ar[:,:,3]<8]=0;src=Image.fromarray(ar);src.save(p/(id+'.png'))
 r[id]={'crop':[l,t,rgt,b],'size':list(src.size),'pivot':[round(src.width*px,2),round(src.height*py,2)],'sha256':hashlib.sha256((p/(id+'.png')).read_bytes()).hexdigest()}
shield=Image.open(p/'shield-original.png').convert('RGBA')
for id,box in [('ring',(0,0,920,1024)),('blue_sparks',(940,0,1536,1024))]:
 a=np.array(shield.crop(box));a[a[:,:,3]<12]=0;img=Image.fromarray(a);img=img.crop(img.getbbox());img.thumbnail((300,220),Image.Resampling.LANCZOS);f=p/(id+'.png');img.save(f);r[id]={'source':'shield-original.png','crop':list(box),'size':list(img.size),'pivot':[img.width*.5,img.height*.5],'sha256':hashlib.sha256(f.read_bytes()).hexdigest()}
for id in ['gold_sparks']:
 f=p/(id+'.png');a=Image.open(f);r[id]={'source':'B01-B02/source/'+id+'.png','size':list(a.size),'pivot':[a.width*.5,a.height*.5],'sha256':hashlib.sha256(f.read_bytes()).hexdigest()}
(p/'receipt.json').write_text(json.dumps(r,indent=2)+'\n')
print({k:x['size'] for k,x in r.items()})
