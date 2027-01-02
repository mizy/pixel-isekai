"""Preserve the exact registered concept features; normalize generated semantic labels."""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import binary_fill_holes
D=Path(__file__).resolve().parent/'standing'
A=np.asarray(Image.open(D/'semantic-ai.png').convert('RGB'),dtype=np.int32)
C=np.array([[0,0,0],[255,0,0],[255,128,0],[255,255,0],[255,171,144],[0,255,255],[0,0,255],[0,255,0],[255,255,255],[128,0,255],[255,0,255],[128,64,0]],dtype=np.int32)
ids=np.argmin(((A[:,:,None,:]-C[None,None,:,:])**2).sum(3),axis=2)
y,x=np.indices(ids.shape);r,g,b=np.moveaxis(A,-1,0)
ids[binary_fill_holes(ids==3)&(ids==2)]=3
# The generated labels include darker violet details of the painter's apron
# and skirt; those belong to the skirt, not to the footwear or torso.
purple=(r>45)&(b>55)&(g<55)&(b>r*1.20)&(b>g*2)
ids[purple&(y>=455)&(y<=665)]=9
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# The actual hairline's dark purple edge belongs to the wig, not the bare
# face. Keep eyes, brows, blush and nose on the face. Correct the upper
# hairline and temple by source-color evidence within the mask boundary.
from scipy.ndimage import binary_dilation
src=np.asarray(Image.open(D/'concept.png').convert('RGB'),dtype=np.int16)
sr,sg,sb=np.moveaxis(src,-1,0)
face=ids==3;hair=ids==2;adj=binary_dilation(hair,iterations=5)
purple_edge=(sr<200)&(sb>sg+7)
# Below the brow line only the very narrow side outline, not the eye.
upper=(y<178)|((y<230)&(sr<137)&(sb>sg+14))
ids[face&adj&purple_edge&upper]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# The pink rim is a cast hairline shadow from the original painting. It
# belongs to the hair atom as well; actual uncovered brow pixels do not.
face=ids==3;hair=ids==2
first=np.argmax(face,axis=0);has=face.any(0)
near_top=has[None,:]&(y<=first[None,:]+10)&(y<181)
shadow=(sr-sg>=27)&(sg<205)&(sr>175)
ids[face&binary_dilation(hair,iterations=9)&near_top&shadow]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# The two-pixel antialiased fringe also travels with the detachable hair.
face=ids==3;hair=ids==2;first=np.argmax(face,axis=0);has=face.any(0)
ids[face&binary_dilation(hair,iterations=3)&has[None,:]&(y<=first[None,:]+2)&(y<180)]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# Manually verified actual eye/brow polygons, not painted image pixels.
# Palette shadows within the independently marked face must not be
# misclassified as black background, clothing, or orange hair.
from PIL import ImageDraw
regions=[
 [(143,181),(181,181),(188,201),(188,238),(135,243),(124,225),(128,210),(138,197)],
 [(213,181),(252,181),(265,206),(277,215),(272,236),(211,244),(205,215)],
 [(539,180),(587,181),(594,197),(596,238),(528,245),(519,229),(520,214),(534,201)],
 [(615,181),(634,181),(642,199),(643,237),(608,244),(605,218)],
 [(932,185),(978,185),(986,210),(985,238),(941,243),(920,226),(921,208)]
]
M=Image.new('L',(A.shape[1],A.shape[0]));draw=ImageDraw.Draw(M)
for rgn in regions:draw.polygon(rgn,fill=255)
mask=np.asarray(M)>0
# Actual foreground only; near the region edge preserve purple hair.
lavender=(sr>116)&(sb>sg+10)&(sr>sg+9)&(sb>=sr-20)&(sb<sr+32)
blue_eye=(sb>sr+35)&(sb>sg+12)
ids[mask&((src.min(2)<235)|(src.max(2)-src.min(2)>12))&((ids!=2)|blue_eye)&(~lavender)]=3
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# The isolated profile hair tip, beyond the actual eye, is not face skin.
ids[(ids==3)&(x>=984)&(x<=1005)&(y>=195)&(y<238)&(sr<155)&(sb>sg+5)]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
