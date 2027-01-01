"""Split the original illumination texture sheet into four independent transparent
effects. No static object pixels are edited; these are optional MZA layers."""
from PIL import Image
from pathlib import Path
import numpy as np,hashlib,json
r=Path(__file__).parent
im=Image.open(r/'source'/'glass-glints.png').convert('RGBA');a0=np.array(im)[:,:,3];assert (a0==0).mean()>.08
names=['teal-caustic','star-glint','amber-reflection','rose-refraction'];out={}
for i,id in enumerate(names):
 x,y=i%2,i//2;c=im.crop((x*im.width//2,y*im.height//2,(x+1)*im.width//2,(y+1)*im.height//2));a=np.array(c);h,w=a.shape[:2];yy,xx=np.indices((h,w));edge=np.minimum.reduce([xx,w-1-xx,yy,h-1-yy]);taper=np.clip(edge/24,0,1)
 alpha=a[:,:,3].astype(float);a[:,:,3]=np.clip(np.maximum(0,alpha-24)*255/(255-24)*taper,0,255).astype('uint8');a[a[:,:,3]==0,:3]=0
 pic=Image.fromarray(a);box=pic.getbbox();assert box;crop=pic.crop(box);tile=Image.new('RGBA',(crop.width+12,crop.height+12));tile.alpha_composite(crop,(6,6));p=r/'textures'/(id+'.png');tile.save(p);out[id]={'size':list(tile.size),'pivot':[tile.width/2,tile.height/2],'sourceCell':i,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
(r/'pack-report.json').write_text(json.dumps(out,indent=2)+'\n')
