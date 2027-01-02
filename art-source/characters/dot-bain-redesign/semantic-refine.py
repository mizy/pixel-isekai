"""Bain's exact original palette and armor ownership, preserving actual texture."""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import binary_fill_holes,binary_dilation
D=Path(__file__).resolve().parent/'standing'
A=np.asarray(Image.open(D/'semantic-ai.png').convert('RGB'),dtype=np.int32)
C=np.array([[0,0,0],[255,0,0],[255,128,0],[255,255,0],[255,171,144],[0,255,255],[0,0,255],[0,255,0],[255,255,255],[128,0,255],[255,0,255],[128,64,0]],dtype=np.int32)
ids=np.argmin(((A[:,:,None,:]-C[None,None,:,:])**2).sum(3),axis=2)
y,x=np.indices(ids.shape)
ids[binary_fill_holes(ids==3)&(ids==2)]=3
# Arm armor includes the articulated pauldrons and bracers. All belt and
# armored hip panels move with the pelvis, not the torso or hand.
ids[(ids==6)&(y>=480)&(y<=625)]=9
ids[(ids==10)&(y<625)]=9
# The original generated mask assigned metal shoulder pads to chest.
# Preserve true articulated shoulder material from the actual original
# visible seam contours, using the five-panel source's measured positions.
from PIL import ImageDraw
M=Image.new('L',(A.shape[1],A.shape[0]));draw=ImageDraw.Draw(M)
polys=[
[(66,190),(77,194),(83,210),(78,223),(73,234),(72,249),(39,256),(33,244),(40,220),(43,206),(55,194)],
[(153,190),(166,193),(175,205),(181,223),(183,244),(176,254),(149,248),(146,231),(140,215),(142,202)],
[(263,190),(278,194),(289,206),(290,222),(282,232),(279,247),(273,255),(236,256),(234,241),(239,215),(245,201)],
[(345,195),(355,196),(364,206),(369,225),(368,246),(350,254),(345,236),(341,215)],
[(467,189),(485,188),(501,196),(510,211),(512,224),(502,235),(497,252),(450,255),(443,241),(445,215),(454,200)],
[(642,195),(651,192),(657,202),(651,218),(647,234),(647,251),(620,255),(618,243),(625,216),(631,201)],
[(709,190),(724,194),(737,206),(745,227),(744,247),(735,255),(699,247),(693,229),(685,213),(689,202)],
[(847,191),(860,196),(866,209),(861,225),(852,233),(849,249),(818,255),(813,243),(820,215),(831,199)],
[(927,191),(940,197),(950,213),(957,238),(953,255),(924,251),(920,234),(914,219),(914,204)]
]
for pts in polys:draw.polygon([(round(x*A.shape[1]/1000),round(y*A.shape[1]/1000))for x,y in pts],fill=255)
src=np.asarray(Image.open(D/'concept.png').convert('RGB'),dtype=np.int16);fg=(src.min(2)<215)|((src.max(2)-src.min(2))>12)
q=np.asarray(M)>0
ids[q&fg&((ids==6)|(ids==7)|(ids==0))]=7
# Visible arm armor is separately owned; neck scarf stays torso.
r,g,b=np.moveaxis(src,-1,0)
face=ids==3;hair=ids==2;first=np.argmax(face,axis=0);has=face.any(0)
edge=has[None,:]&(y<=first[None,:]+6)&(y<232)
ids[face&edge&binary_dilation(hair,iterations=7)&(r<140)&(g<110)&(b<130)]=2
skin=(r>172)&(r-g>=28)&(g-b>=14)
ids[hair&skin&binary_dilation(face,iterations=6)&(y<303)]=3
# Dark hairline rim and actual cast shade follow the removable curls.
# Keep brows/eyes in the independent face: only the paint border within
# a few source pixels of the hair, above the actual brows, is reassigned.
face=ids==3;hair=ids==2
front=(x<350)|((x>=380)&(x<700))|((x>=720)&(x<1020))
ids[face&front&binary_dilation(hair,iterations=4)&(y<230)&(r<235)&(g<175)&(b<130)]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
