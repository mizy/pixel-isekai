from PIL import Image
from pathlib import Path
import numpy as np
p=Path(__file__).resolve().parent/'standing'
a=np.array(Image.open(p/'semantic-ai.png').convert('RGB'))
src=np.array(Image.open(p/'concept.png').convert('RGB')).astype('int16')
h,w=a.shape[:2];Y,X=np.indices((h,w));r,g,b=np.moveaxis(a.astype('int16'),-1,0)
# Face eyebrows have been accidentally red-labeled as helmet. Select only
# red inside the actual yellow face opening, not visor/cheek plates.
yellow=(r>170)&(g>170)&(b<100)
from scipy.ndimage import binary_fill_holes,binary_dilation
yfill=binary_fill_holes(yellow)
red=(r>160)&(g<80)&(b<80)
a[red&yfill&(Y>180)&(Y<290)]=(255,255,0)
# Red brow stripes are open to mask border; match dark eyebrow pixel
# groups inside the original visible face opening, never metal surfaces.
for (x0,x1,y0,y1) in [(141,264,195,218),(522,631,194,216),(910,958,197,215),(1279,1302,194,213)]:
 sel=red&(X>=x0)&(X<=x1)&(Y>=y0)&(Y<=y1)
 a[sel]=(255,255,0)
# Visor vents are metal/opaque dark recesses, NOT transparent missing data.
# Reassign only nearly black label pixels within the true red armor mask
# hole, excluding actual white background.
red=(a[:,:,0]>130)&(a[:,:,1]<80)&(a[:,:,2]<80)
fill=binary_fill_holes(red)
a[fill&(~red)&(~yellow)&(Y<190)]=(255,0,0)
# Lower blue panel belongs to articulated tassets, including central
# fabric pennant/crest. Preserve belt in upper torso above these bounds.
blue=(a[:,:,2]>140)&(a[:,:,0]<100)&(a[:,:,1]<100)
a[blue&(Y>500)&(Y<615)]=(128,0,255)
# The high gold-edged metal gorget is torso equipment, not bare skin
# even though the semantic generator labeled the neck band peach.
rr,gg,bb=np.moveaxis(src,-1,0)
peach=(a[:,:,0]>200)&(a[:,:,1]>120)&(a[:,:,1]<220)&(a[:,:,2]>70)&(a[:,:,2]<180)
skin=(rr>175)&(gg>100)&(bb>60)&((rr-gg)>(gg-bb)*.85)&(rr-gg>20)
a[peach&(Y>280)&(~skin)]=(0,0,255)
# Short-body source's shin armor has its own true cuff near y674.
mag=(a[:,:,0]>170)&(a[:,:,1]<100)&(a[:,:,2]>160)
boot=(a[:,:,0]>75)&(a[:,:,0]<180)&(a[:,:,1]>15)&(a[:,:,1]<125)&(a[:,:,2]<70)
a[(mag|boot)&(Y>=675)]=(128,64,0)
Image.fromarray(a).save(p/'semantic.png')
