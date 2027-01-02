"""Texture-driven micro-breeze. Preserve independent source densities and static figures."""
import hashlib,json,math,shutil
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
root=Path(__file__).resolve().parent
kit=root.parent.parent/'scene-kit-v1/dot-wild-ecology-v2'
manifest={'schema':1,'fps':24,'frames':48,'durationMs':2000,'sourceScope':'existing original plant art; no new original atoms or physics simulation','shadowPolicy':'existing contact/cast shadows fixed, no dynamic shadow simulation','plants':[]}
for plant,amp,phase in [('moonbell-flowers',10,.8),('cattail-reeds',15,0)]:
 for density in [1,4]:
  n=64*density; y,x=np.mgrid[:n,:n].astype(float); X=x*4/density;Y=y*4/density
  # C1 smooth bend, zero exactly in root zone. Spatial phase provides differential flex.
  f=np.clip((184-Y)/168,0,1); flex=f*f*(3-2*f)
  file=kit/f'{plant}-{density}x.png'; dst=root/'projects'/f'{plant}-{density}x'/'textures';dst.mkdir(parents=True,exist_ok=True)
  shutil.copyfile(file,dst/'static.png')
  rgba=np.array(Image.open(file).convert('RGBA')); src=rgba.astype(float)/255
  prem=src.copy();prem[:,:,:3]*=prem[:,:,3:]
  for k in range(48):
   t=k*math.tau/48
   dx=amp*flex*(.78*np.sin(t+phase-.95*(1-f))+.22*np.sin(2*t+phase+X/72+Y/112))
   # Slight differential bend across the crown, not a rigid translation. No vertical drift.
   dx+=amp*.10*flex*np.sin(t+phase+X/45)*(X-128)/128
   coords=[y,x-dx*density/4]
   warped=np.stack([map_coordinates(prem[:,:,c],coords,order=1,mode='constant',cval=0,prefilter=False) for c in range(4)],axis=-1)
   a=warped[:,:,3:];warped[:,:,:3]=np.divide(warped[:,:,:3],a,out=np.zeros_like(warped[:,:,:3]),where=a>1e-8)
   frame=np.clip(np.rint(warped*255),0,255).astype('uint8')
   frame[Y>=184]=rgba[Y>=184] # byte-exact roots including their original RGB
   Image.fromarray(frame).save(dst/f'wind-{k:02d}.png',optimize=True)
  manifest['plants'].append(dict(plant=plant,density=density,size=n,rootY=46*density,anchor=[32*density,58*density],source=str(file.relative_to(root.parent.parent)),sourceSha256=hashlib.sha256(file.read_bytes()).hexdigest(),amplitudeLogical=amp/4,phase=phase))
(root/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
