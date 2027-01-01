from PIL import Image
from pathlib import Path
import numpy as np,hashlib,json
r=Path(__file__).parent
sheets={'lamp':['crystal-refraction','soft-spill','fine-star','sapphire-motes'],'glass':['teal-sweep','gold-stars','amber-sheen','rose-petal']}
out={}
for sheet,names in sheets.items():
 im=Image.open(r/'source'/f'{sheet}.png').convert('RGBA');a0=np.array(im)[:,:,3];assert (a0<24).mean()>.40,(sheet,'background too opaque')
 for i,id in enumerate(names):
  x,y=i%2,i//2;c=im.crop((x*im.width//2,y*im.height//2,(x+1)*im.width//2,(y+1)*im.height//2));a=np.array(c);h,w=a.shape[:2];yy,xx=np.indices((h,w));edge=np.minimum.reduce([xx,w-1-xx,yy,h-1-yy]);taper=np.clip(edge/28,0,1)
  # Exclude diffuse low-alpha haze; retain core painted colors/hue. Soft spill keeps smooth original falloff.
  cut=18 if id=='soft-spill' else 44
  alpha=a[:,:,3].astype(float);alpha=np.clip(np.maximum(0,alpha-cut)*255/(255-cut)*taper,0,255)
  if id=='soft-spill':
   # Limit neutral white fog to an emissive wash; colored source paint remains intact.
   rgb=a[:,:,:3]/255;chroma=(rgb.max(2)-rgb.min(2))/np.maximum(rgb.max(2),.01)
   alpha*=.28+.72*np.clip(chroma/.32,0,1)
  a[:,:,3]=alpha.astype('uint8');a[a[:,:,3]==0,:3]=0
  pic=Image.fromarray(a);box=pic.getbbox();assert box,(id,'empty');crop=pic.crop(box);outpic=Image.new('RGBA',(crop.width+16,crop.height+16));outpic.alpha_composite(crop,(8,8));p=r/'textures'/(id+'.png');outpic.save(p)
  out[id]={'size':list(outpic.size),'pivot':[outpic.width/2,outpic.height/2],'source':sheet,'cell':i,'alphaMax':int(np.array(outpic)[:,:,3].max()),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
(r/'pack-report.json').write_text(json.dumps(out,indent=2)+'\n')
