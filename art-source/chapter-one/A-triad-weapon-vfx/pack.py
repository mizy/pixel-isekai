"""Crop original generated painterly spell effects; preserve RGB and genuine alpha.
No simulation, gameplay changes, or weapon mechanics."""
import json,hashlib
from pathlib import Path
from PIL import Image
import numpy as np
root=Path(__file__).parent
names={'sword':['glacial_crescent','violet_fractures','gold_silk_arc','amber_comet_dust'],'bow':['windstream','lilac_star_motes','gold_feather_trail','gold_star_sparks'],'staff':['emerald_petals','purple_star_veil','sun_blossom','floating_motes']}
output={}
for family,parts in names.items():
 im=Image.open(root/'source'/f'{family}.png').convert('RGBA');alpha=np.array(im)[:,:,3]
 assert (alpha==0).mean()>.12,(family,'not enough actual transparency')
 for i,id in enumerate(parts):
  x,y=i%2,i//2;crop=im.crop((x*im.width//2,y*im.height//2,(x+1)*im.width//2,(y+1)*im.height//2));a=np.array(crop)
  h,w=a.shape[:2];yy,xx=np.indices((h,w));edge=np.minimum.reduce([xx,yy,w-1-xx,h-1-yy]);taper=np.clip(edge/16,0,1)
  alpha=a[:,:,3].astype(float);a[:,:,3]=np.clip(np.maximum(0,alpha-24)*255/(255-24)*taper,0,255).astype('uint8');a[a[:,:,3]==0,:3]=0
  c=Image.fromarray(a);box=c.getchannel('A').getbbox();assert box
  q=c.crop(box);out=Image.new('RGBA',(q.width+12,q.height+12));out.alpha_composite(q,(6,6));f=root/'textures'/f'{id}.png';out.save(f)
  output[id]={'family':family,'sourceCell':i,'source':f'source/{family}.png','size':list(out.size),'pivot':[out.width/2,out.height/2],'alphaMax':int(np.array(out)[:,:,3].max()),'sha256':hashlib.sha256(f.read_bytes()).hexdigest()}
(root/'pack-report.json').write_text(json.dumps(output,indent=2)+'\n')
