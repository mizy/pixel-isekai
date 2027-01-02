"""True registered semantic mask; scalp hair/short braid, face and collar."""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import binary_fill_holes,binary_dilation
D=Path(__file__).resolve().parent/'standing'
A=np.asarray(Image.open(D/'semantic-ai.png').convert('RGB'),dtype=np.int32)
C=np.array([[0,0,0],[255,0,0],[255,128,0],[255,255,0],[255,171,144],[0,255,255],[0,0,255],[0,255,0],[255,255,255],[128,0,255],[255,0,255],[128,64,0]],dtype=np.int32)
ids=np.argmin(((A[:,:,None,:]-C[None,None,:,:])**2).sum(3),axis=2)
y,x=np.indices(ids.shape);r,g,b=np.moveaxis(A,-1,0)
ids[binary_fill_holes(ids==3)&(ids==2)]=3
# Actual braid ends measured on source; colored vest underneath is not wig.
for x0,x1,end in [(0,365,398),(365,712,401),(712,1050,408),(1050,1394,360),(1394,1774,340)]:
 ids[(ids==2)&(x>=x0)&(x<x1)&(y>end)&(y<470)]=6
purple=(r>45)&(b>55)&(g<55)&(b>r*1.20)&(b>g*2)
ids[purple&(y>=477)&(y<=678)]=9
# Transfer tiny actual dark cast-hair rim while preserving eyes and brows.
src=np.asarray(Image.open(D/'concept.png').convert('RGB'),dtype=np.int16)
sr,sg,sb=np.moveaxis(src,-1,0);face=ids==3;hair=ids==2
first=np.argmax(face,axis=0);has=face.any(0)
top=has[None,:]&(y<=first[None,:]+5)&(y<200)
rim=(sg>=sr-12)&(sg>sb+4)&(sr<177)
ids[face&binary_dilation(hair,iterations=5)&top&rim]=2
# Hair and eyes are both green, so protect the actual iris and brow
# polygons. The actual green curls in the ear/cheek boundary stay on wig.
face=ids==3;hair=ids==2
eyes=np.zeros_like(face)
for x0,x1,y0,y1 in [(130,184,183,263),(205,263,183,263),(535,584,183,263),(594,638,183,263),(930,984,183,263),(1298,1314,200,262)]:
 eyes|=(x>=x0)&(x<=x1)&(y>=y0)&(y<=y1)
green=(sg>=sr-10)&(sg>sb+6)&(sr<220)
ids[face&binary_dilation(hair,iterations=9)&green&(~eyes)]=2
face=ids==3;hair=ids==2;first=np.argmax(face,axis=0);has=face.any(0)
top=has[None,:]&(y<=first[None,:]+6)&(y<215)
shadow=(sr-sg>=32)&(sg<185)&(sr>155)
ids[face&binary_dilation(hair,iterations=7)&top&(~eyes)&(shadow|(y<=first[None,:]+1))]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# Actual pale exposed temple skin is not part of the hairstyle. Restore
# the bright skin islands only; leave the narrow cast shadow with hair.
face=ids==3;hair=ids==2
skin=(sr>226)&(sg>174)&(sb>123)&(sr-sg>22)&(sg-sb>12)
ids[hair&binary_dilation(face,iterations=9)&skin&(y<320)]=3
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# The actual darker upper hairline shadow stays with the removable wig;
# only the first few original face rows, above real eyebrow landmarks.
face=ids==3;hair=ids==2
first=np.argmax(face,axis=0);has=face.any(0)
edge=has[None,:]&(y<=first[None,:]+7)&(y<205)
dark=(sr<205)|((sg<177)&(sr-sg>22))
ids[face&binary_dilation(hair,iterations=7)&edge&dark&(~(eyes&(y>=199)))]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
