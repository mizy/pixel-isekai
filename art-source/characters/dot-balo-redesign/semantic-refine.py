"""Normalize five view zones, with the original moustache and merchant tools."""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import binary_fill_holes
D=Path(__file__).resolve().parent/'standing'
A=np.asarray(Image.open(D/'semantic-ai.png').convert('RGB'),dtype=np.int32)
C=np.array([[0,0,0],[255,0,0],[255,128,0],[255,255,0],[255,171,144],[0,255,255],[0,0,255],[0,255,0],[255,255,255],[128,0,255],[255,0,255],[128,64,0]],dtype=np.int32)
ids=np.argmin(((A[:,:,None,:]-C[None,None,:,:])**2).sum(3),axis=2)
y,x=np.indices(ids.shape)
ids[binary_fill_holes(ids==3)&(ids==2)]=3
# The curled moustache is facial identity; never carry it with a hairstyle.
for x0,x1,y0,y1 in [(137,252,243,281),(530,632,242,280),(940,1006,244,280),(1295,1328,244,280)]:
 ids[(ids==2)&(x>=x0)&(x<=x1)&(y>=y0)&(y<=y1)]=3
# Belt, hanging abacus/pouches/tags and trouser pelvis move with the hips.
# Genuine rolled sleeves and hands remain independently owned.
ids[(ids==6)&(y>=468)&(y<=620)]=9
ids[(ids==10)&(y<567)]=9
# Correct the dark rim and central back curls to the actual wig, leaving
# original ears and eyebrows/moustache on independent face.
from scipy.ndimage import binary_dilation
src=np.asarray(Image.open(D/'concept.png').convert('RGB'),dtype=np.int16)
r,g,b=np.moveaxis(src,-1,0)
hair=ids==2;face=ids==3
first=np.argmax(face,axis=0);has=face.any(0)
rim=has[None,:]&(y<=first[None,:]+7)&(y<184)&(r<200)&(g<140)&(b<95)
ids[face&binary_dilation(hair,iterations=6)&rim]=2
ids[(ids==3)&(x>=1518)&(x<=1650)&(y<286)&(r<190)&(g<120)&(b<85)]=2
# Move the original cast-hair shadow and two-pixel antialias fringe
# with the wig rather than leaving a wig outline on the naked forehead.
face=ids==3;hair=ids==2
first=np.argmax(face,axis=0);has=face.any(0)
top=has[None,:]&(y<=first[None,:]+8)&(y<190)
shadow=(r-g>=37)&(g<184)&(r>155)
ids[face&binary_dilation(hair,iterations=8)&top&(shadow|(y<=first[None,:]+2))]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
