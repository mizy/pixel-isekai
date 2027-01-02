"""Normalize true five-view semantic regions and preserve Lilly's face/clip."""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import binary_fill_holes,binary_dilation
D=Path(__file__).resolve().parent/'standing'
A=np.asarray(Image.open(D/'semantic-ai.png').convert('RGB'),dtype=np.int32)
C=np.array([[0,0,0],[255,0,0],[255,128,0],[255,255,0],[255,171,144],[0,255,255],[0,0,255],[0,255,0],[255,255,255],[128,0,255],[255,0,255],[128,64,0]],dtype=np.int32)
ids=np.argmin(((A[:,:,None,:]-C[None,None,:,:])**2).sum(3),axis=2)
y,x=np.indices(ids.shape);r,g,b=np.moveaxis(A,-1,0)
# Eyes, lashes, smile and brows inside actual face ownership stay on face.
ids[binary_fill_holes(ids==3)&(ids==2)]=3
# The tiny gold BUTTONS are coat details, not scalp hair.
ids[(ids==2)&(y>355)&(y<470)]=6
purple=(r>45)&(b>55)&(g<55)&(b>r*1.20)&(b>g*2)
ids[purple&(y>=450)&(y<=700)]=9
# Real hairline's small dark peach antialias shadow travels with hair.
src=np.asarray(Image.open(D/'concept.png').convert('RGB'),dtype=np.int16)
sr,sg,sb=np.moveaxis(src,-1,0);face=ids==3;hair=ids==2
first=np.argmax(face,axis=0);has=face.any(0)
top=has[None,:]&(y<=first[None,:]+6)&(y<190)
shadow=(sr-sg>=32)&(sg<188)&(sr>158)
ids[face&binary_dilation(hair,iterations=6)&top&(shadow|(y<=first[None,:]+1))]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# The actual far iris in SE is missed by the AI orange label. The
# measured iris/lash polygon belongs to the face, never the hair atom.
from PIL import ImageDraw
M=Image.new('L',(A.shape[1],A.shape[0]));draw=ImageDraw.Draw(M)
draw.polygon([(613,207),(636,205),(643,216),(641,240),(629,252),(610,251),(606,235)],fill=255)
ids[(np.asarray(M)>0)&((src.min(2)<230)|(src.max(2)-src.min(2)>12))]=3
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
