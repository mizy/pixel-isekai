"""Evelyn actual guild hat, dark bob and scholarly outfit ownership."""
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
# Hat badge and actual gold band are part of the removable beret.
ids[binary_fill_holes(ids==1)&(y<198)]=1
# Real lapel/bib belong jacket, book case, tag and belt belong pelvis.
ids[(ids==9)&(y<435)]=6
ids[(ids==6)&(y>=438)&(y<=665)]=9
ids[(ids==10)&(y<654)]=9
src=np.asarray(Image.open(D/'concept.png').convert('RGB'),dtype=np.int16);r,g,b=np.moveaxis(src,-1,0)
face=ids==3;hair=ids==2;first=np.argmax(face,axis=0);has=face.any(0)
edge=has[None,:]&(y<=first[None,:]+6)&(y<214)
ids[face&edge&binary_dilation(hair,iterations=7)&(r<171)&(g<130)&(b<136)]=2
skin=(r>222)&(r-g>=23)&(g-b>=9)&(g>145)
ids[hair&skin&binary_dilation(face,iterations=7)&(y<300)]=3
# Real eyes and brows in exact original source; ochre iris is not hair.
from PIL import ImageDraw
M=Image.new('L',(A.shape[1],A.shape[0]));p=ImageDraw.Draw(M)
for pts in [
 [(126,196),(141,190),(165,193),(178,203),(174,225),(158,237),(139,231),(127,217)],
 [(203,196),(219,190),(242,193),(254,205),(250,225),(234,237),(214,231),(204,216)],
 [(133,176),(155,174),(171,181),(145,189)],
 [(213,178),(233,174),(246,183),(219,188)],
 [(510,194),(528,188),(551,190),(565,203),(561,226),(546,236),(526,232),(512,218)],
 [(593,193),(605,188),(620,190),(629,205),(624,226),(611,234),(599,228)],
 [(526,171),(548,169),(565,179),(538,186)],
 [(596,172),(616,169),(628,178),(601,185)],
 [(908,197),(926,187),(946,191),(959,202),(956,224),(940,234),(920,226)],
 [(927,171),(945,170),(956,180),(929,185)]
]:p.polygon(pts,fill=255)
q=np.asarray(M)>0;fg=(src.min(2)<215)|((src.max(2)-src.min(2))>12)
ids[q&fg]=3
# Indigo bangs cast a narrow contact shadow, separate from true face.
face=ids==3;hair=ids==2;near=binary_dilation(hair,iterations=9)
cool=(r<165)&(g<132)&(b>=g-5)&(r-g<33)
ids[face&near&(~q)&cool&(y<300)]=2
# The independent no-hat reference uses its own real image and mask,
# preserving the true hair crown rather than assuming invisible geometry.
B=np.asarray(Image.open(D/'no-hat-semantic-ai.png').convert('RGB'),dtype=np.int32)
j=np.argmin(((B[:,:,None,:]-C[None,None,:,:])**2).sum(3),axis=2)
j[binary_fill_holes(j==3)&(j==2)]=3
ns=np.asarray(Image.open(D/'completion-hair.png').convert('RGB'),dtype=np.int16)
nf=(ns.min(2)<215)|((ns.max(2)-ns.min(2))>12)
j[q&nf]=3
# The actual indigo strands are cooler than the amber/brown eye area:
# remove them from face even where the generic eye rectangle touches
# the fringe, without removing the real eye or eyebrow.
def face_edge(ids,rgb):
 r,g,b=np.moveaxis(rgb,-1,0)
 near=binary_dilation(ids==2,iterations=10)
 cool=(b>=g-3)&(b>r-11)&(r<170)&(g<138)&(r-g<24)
 ids[(ids==3)&near&cool&(y<300)]=2
 # Forehead hair shadow follows fringe, not the bare face.
 zone=((x<350)|((x>=380)&(x<700))|((x>=720)&(x<1020)))&(y<194)
 ids[(ids==3)&binary_dilation(ids==2,iterations=5)&zone&(~q)&(r<229)&(g<165)&(b<143)]=2
 return ids
ids=face_edge(ids,src);j=face_edge(j,ns)
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# The independent no-hat source is also the reusable hairstyle asset.
# Only its actual indigo hair should remain; the source face and ear
# skin next to the hair has a distinct warm chroma.
nr,ng,nb=np.moveaxis(ns,-1,0)
skin=(nr>166)&(ng>=117)&(nr-ng>=23)&(ng-nb>=8)&(nr-ng<80)
j[(j==2)&skin&binary_dilation(j==3,iterations=15)&(y>=160)&(y<=303)]=3
Image.fromarray(C[j].astype('uint8'),'RGB').save(D/'no-hat-semantic.png')
