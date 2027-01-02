"""Optional texture-local surface ripples over existing trough. No fluid solver or generated geometry."""
from pathlib import Path
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
import numpy as np,hashlib,math,json,shutil
r=Path(__file__).resolve().parent;kit=r.parent.parent/'scene-kit-v1/dot-mining-workshop-v2'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
high=np.array(Image.open(kit/'ore-washing-trough-4x.png').convert('RGBA'))
# Authored interior water plane only; intentionally inside the timber rim, outlet lip and front rocks.
polygon=[(49,119),(147,76),(181,85),(91,139),(51,151),(43,143)]
poly=Image.new('L',(256,256));ImageDraw.Draw(poly).polygon(polygon,fill=255)
inside=(np.array(poly)>0)&(high[:,:,3]==255);dist=distance_transform_edt(inside)
feather=np.clip((dist-2)/7,0,1);feather=feather*feather*(3-2*feather)
# Isolate the blue/cyan surface highlight texture; do not displace the pebbles or wood.
rgb=high[:,:,:3].astype(float)
blue=np.maximum(0,np.minimum(rgb[:,:,1]-rgb[:,:,0]*.83,rgb[:,:,2]-rgb[:,:,0]*.88))
smooth=gaussian_filter(blue,2.15);detail=blue-smooth
Y,X=np.mgrid[:256,:256].astype(float);u=-(X-128)*.89+(Y-108)*.46;v=(X-128)*.46+(Y-108)*.89
# Use an actual measured texture residual, and a subtle travelling ripple phase
# along the shallow channel. Only surface reflectance is animated, no geometry.
weight=feather*np.clip((blue+8)/30,.15,1)
supports={4:(inside&(feather>0)),1:None}
lo=np.array(Image.open(kit/'ore-washing-trough-1x.png').convert('RGBA'))
supports[1]=(supports[4].reshape(64,4,64,4).sum(axis=(1,3))>=8)&(lo[:,:,3]==255)
m={'schema':1,'fps':24,'durationMs':2000,'frames':48,'polygon4x':polygon,'sourceScope':'deterministic local authored water reflectance texture only, fixed gravel and timber art; no fluid simulation; no new original','variants':[]}
for d,b in [(4,high),(1,lo)]:
 p=r/'projects'/f'trough-{d}x'/'textures';p.mkdir(parents=True,exist_ok=True)
 f=kit/f'ore-washing-trough-{d}x.png';shutil.copyfile(f,p/'base.png')
 Image.fromarray((supports[d]*255).astype('uint8')).save(r/'source'/f'water-mask-{d}x.png')
 m['variants'].append(dict(density=d,size=64*d,anchor=[32*d,58*d],source=str(f.relative_to(r.parent.parent)),sourceSha256=sha(f),mask=f'source/water-mask-{d}x.png',maskSha256=sha(r/'source'/f'water-mask-{d}x.png'),support=int(supports[d].sum())))
for i in range(48):
 t=i*math.tau/48
 # Three different texture-driven wave phases. The moving modulation uses the
 # painted reflection itself; no polygon, lines or geometric "water" sprites.
 wave=2.0*np.sin(u*.22-t*2+.45*np.sin(v*.15))+1.0*np.sin(v*.28+t)
 dx=-.89*wave;dy=.46*wave
 adv=map_coordinates(detail,[Y-dy,X-dx],order=1,mode='nearest',prefilter=False)
 pulse=.52*np.sin(u*.21-t*2+.70*np.sin(v*.17))+.22*np.sin(u*.34-v*.13-t)
 gain=.72*weight*(.65*(adv-detail)+pulse*(3.5+np.minimum(blue,45)*.23))
 delta=np.stack([gain*.46,gain*.90,gain*1.25],axis=-1)
 for d,b in [(4,high),(1,lo)]:
  raw=delta if d==4 else delta.reshape(64,4,64,4,3).mean(axis=(1,3))
  rgb=np.clip(np.rint(b[:,:,:3].astype(float)+raw),0,255).astype('uint8')
  support=supports[d];overlay=np.zeros_like(b);overlay[support,:3]=rgb[support];overlay[support,3]=255
  Image.fromarray(overlay).save(r/'projects'/f'trough-{d}x'/'textures'/f'water-{i:02d}.png',optimize=True)
(r/'manifest.json').write_text(json.dumps(m,indent=2)+'\n')
