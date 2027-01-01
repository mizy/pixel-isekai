from PIL import Image
import numpy as np,hashlib,json
from pathlib import Path
p=Path(__file__).resolve().parent/'source'
im=Image.open(p/'elemental-original.png').convert('RGBA')
spec=[('ice_charge',0,0,470,512,.50,.50),('ice_ring',470,0,1050,512,.50,.50),('ice_crystal',1050,0,1536,512,.35,.70),('star_charge',0,512,470,1024,.50,.50),('star_aura',470,512,1050,1024,.50,.50),('star_ripple',1050,512,1536,1024,.50,.5)]
r={}
for id,l,t,rgt,b,px,py in spec:
 a=np.array(im.crop((l,t,rgt,b)));a[a[:,:,3]<12]=0;src=Image.fromarray(a);bbox=src.getbbox();assert bbox
 src=src.crop(bbox);src.thumbnail((280,220),Image.Resampling.LANCZOS)
 ar=np.array(src);ar[ar[:,:,3]<8]=0;src=Image.fromarray(ar);src.save(p/(id+'.png'))
 r[id]={'crop':[l,t,rgt,b],'size':list(src.size),'pivot':[round(src.width*px,2),round(src.height*py,2)],'sha256':hashlib.sha256((p/(id+'.png')).read_bytes()).hexdigest()}
(p/'receipt.json').write_text(json.dumps(r,indent=2)+'\n')
print({k:x['size'] for k,x in r.items()})
