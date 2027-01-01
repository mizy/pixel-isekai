"""Slice generated transparent VFX sheets, preserve painted RGB and authored alpha;
remove diffuse neutral haze and stray low-alpha pixels, taper the cell boundary to avoid rectangular seams; painted RGB is unchanged."""
from PIL import Image
from pathlib import Path
import numpy as np, json, hashlib
p=Path(__file__).resolve().parent
names={'epic':['violet_ribbon','amethyst_shard','twilight_mist','violet_comet','violet_flare','violet_dust'],'legendary':['solar_feather','amber_prism','phoenix_plume','gold_leaf','prism_burst','ember_trail']}
report={}
for tier,ids in names.items():
 src=Image.open(p/'source'/f'{tier}.png').convert('RGBA')
 for i,id in enumerate(ids):
  x,y=i%3,i//3
  crop=src.crop((x*src.width//3,y*src.height//2,(x+1)*src.width//3,(y+1)*src.height//2))
  a=np.array(crop);h,w=a.shape[:2]
  yy,xx=np.indices((h,w));edge=np.minimum.reduce([xx,yy,w-1-xx,h-1-yy])
  taper=np.clip(edge/24,0,1);taper=taper*taper*(3-2*taper)
  alpha=a[:,:,3].astype(float)
  rgb=a[:,:,:3].astype(float)/255
  sat=(rgb.max(2)-rgb.min(2))/np.maximum(rgb.max(2),1e-6)
  cut=64 if tier=='epic' else 25
  chroma=(.42+.58*np.clip(sat/.35,0,1)) if tier=='epic' else 1
  a[:,:,3]=np.clip(np.maximum(0,alpha-cut)*255/(255-cut)*taper*chroma,0,255).astype(np.uint8)
  a[a[:,:,3]==0,:3]=0
  im=Image.fromarray(a)
  box=im.getchannel('A').point(lambda v:255 if v>=12 else 0).getbbox()
  assert box is not None,id
  # Preserve original tight alpha at boundaries; add explicit transparent gutters.
  crop=im.crop((max(0,box[0]-4),max(0,box[1]-4),min(w,box[2]+4),min(h,box[3]+4)))
  out=Image.new('RGBA',(crop.width+12,crop.height+12));out.paste(crop,(6,6))
  f=p/'textures'/f'{id}.png';out.save(f)
  a=np.array(out)[:,:,3]
  assert a.min()==0 and a.max()>100 and not a[0,:].any() and not a[-1,:].any() and not a[:,0].any() and not a[:,-1].any()
  report[id]={'tier':tier,'sourceCell':i,'size':out.size,'alphaMax':int(a.max()),'sha256':hashlib.sha256(f.read_bytes()).hexdigest(),'pivot':[out.width/2,out.height/2]}
(p/'pack-report.json').write_text(json.dumps(report,indent=2)+'\n')
print('packed',len(report),'painted alpha effect parts')
