"""Author two independent looped water-material layers from the original fountain texture.
Source unchanged. Field warps move sampled real painted caustics and stream highlights,
not sprites of geometric rings. Stone, flowers and outer silhouette are fixed.
"""
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np
from scipy import ndimage
import hashlib,json,math
root=Path(__file__).parent
source=root/'source/fountain-4x.png'
data=np.array(Image.open(source).convert('RGBA'))
h,w=data.shape[:2]; assert (w,h)==(256,256)
Y,X=np.mgrid[:h,:w].astype(float)
def polygon(points):
 im=Image.new('L',(w,h)); ImageDraw.Draw(im).polygon(points,fill=255)
 return np.array(im)>0
# Manually authored wet regions in the actual 256px fountain; constrain to water-colored material.
wet=(data[:,:,1].astype(float)-data[:,:,0]>10)&(data[:,:,2].astype(float)-data[:,:,0]>7)&(data[:,:,3]>248)
expanded=ndimage.binary_dilation(wet,iterations=1)
pool_poly=polygon([(49,137),(62,124),(78,117),(97,111),(102,119),(103,144),(119,158),(143,158),(154,146),(155,116),(171,114),(191,120),(205,136),(208,146),(196,161),(174,172),(147,178),(115,178),(90,174),(66,164),(50,151)])
left=polygon([(86,93),(94,94),(93,107),(90,124),(90,137),(93,144),(91,151),(77,151),(77,145),(82,137),(84,117)])
right=polygon([(161,93),(169,95),(171,112),(173,134),(177,146),(174,152),(164,152),(162,144),(165,137),(164,112)])
stream_poly=left|right
stream=(stream_poly&expanded)
pool=pool_poly&expanded&~ndimage.binary_dilation(stream,iterations=2)
# Select only wet regions actually within source opaque pixels.
pool &= data[:,:,3]==255; stream &= data[:,:,3]==255
def prepare(mask):
 dist=ndimage.distance_transform_edt(mask); opacity=np.clip(dist/2.25,0,1)*.91
 nearest=ndimage.distance_transform_edt(~mask,return_distances=False,return_indices=True)
 return opacity,nearest
pool_a,pool_near=prepare(pool);stream_a,stream_near=prepare(stream)
for name,m in [('pool',pool),('stream',stream)]:
 Image.fromarray((m*255).astype(np.uint8)).save(root/'source'/f'{name}-mask.png')
def read_wet(x,y,near):
 # use nearest wet pixel for invalid warped samples to prevent stone smearing.
 ny,nx=near
 extended=data[ny,nx,:3].astype(float)
 return np.stack([ndimage.map_coordinates(extended[:,:,c],[y,x],order=1,mode="nearest") for c in range(3)],axis=-1)
# True pixel texture advection: a stream scrolls downward 14 pixels per quarter-cycle,
# two offset layers crossfade smoothly when each wraps. Circular water uses outward
# phase-propagating displacements from actual splash locations, with anchored boundaries.
def stream_color(t):
 p=(t*4)%1; q=(p+.5)%1
 weight=.5-.5*np.cos(2*np.pi*p)
 a=read_wet(X+.55*np.sin(Y*.18+t*2*np.pi),Y-14*p,stream_near)
 b=read_wet(X+.55*np.sin(Y*.18+t*2*np.pi),Y-14*q,stream_near)
 return a*weight+b*(1-weight)
def pool_color(t):
 dx=np.zeros_like(X);dy=np.zeros_like(Y)
 for cx,cy in [(84,148),(171,148)]:
  xx=X-cx; yy=(Y-cy)*1.55
  rr=np.hypot(xx,yy)+.01
  envelope=np.exp(-rr/60)
  wave=(np.sin(rr*.36-t*6*np.pi)*1.55+np.sin(rr*.19-t*4*np.pi+cx*.13)*.48)*envelope
  dx+=wave*xx/rr;dy+=wave*yy/rr/1.55
 return read_wet(X+dx,Y+dy,pool_near)
def save_layer(name,i,rgb,alpha):
 arr=np.zeros_like(data);arr[:,:,:3]=np.clip(np.rint(rgb),0,255).astype(np.uint8);arr[:,:,3]=np.rint(alpha*255).astype(np.uint8);arr[arr[:,:,3]==0]=0
 Image.fromarray(arr).save(root/'projects/fountain/textures'/f'{name}-{i:02}.png')
for i in range(48):
 t=i/48
 save_layer('pool',i,pool_color(t),pool_a)
 save_layer('stream',i,stream_color(t),stream_a)
Image.fromarray(data).save(root/'projects/fountain/textures/base.png')
manifest={'source':'source/fountain-4x.png','sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'size':[w,h],'fixedAnchor':[128,232],'fps':24,'framesPerLoop':48,'duration':2000,'masks':{'pool':int(pool.sum()),'stream':int(stream.sum())},'scope':'Optional fixed-view textured flow derived from the existing original fountain; not new standalone original art, map integration or fluid-simulation fidelity.'}
(root/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(manifest)
