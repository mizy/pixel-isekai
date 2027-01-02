"""Yuchuan's source ownership: beard, swept bun and actual rope tools."""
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
# All waist apron, carpenter's ruler and rope remain on the hip.
ids[(ids==6)&(y>=508)&(y<=650)]=9
ids[(ids==10)&(y<630)]=9
src=np.asarray(Image.open(D/'concept.png').convert('RGB'),dtype=np.int16);r,g,b=np.moveaxis(src,-1,0)
face=ids==3;hair=ids==2;first=np.argmax(face,axis=0);has=face.any(0)
edge=has[None,:]&(y<=first[None,:]+6)&(y<205)
ids[face&edge&binary_dilation(hair,iterations=7)&(r<165)&(g<131)&(b<115)]=2
skin=(r>195)&(r-g>=28)&(g-b>=14)
ids[hair&skin&binary_dilation(face,iterations=6)&(y<300)]=3
# Shoulder strap and buckles above the actual belt are torso material.
ids[(ids==9)&(y<496)]=6
# Real dark brows, blue irises, moustache and gray beard are face.
from PIL import ImageDraw
M=Image.new('L',(A.shape[1],A.shape[0]));p=ImageDraw.Draw(M)
for pts in [
 [(121,183),(144,177),(173,186),(178,205),(168,223),(141,225),(125,211)],
 [(194,183),(211,178),(238,184),(247,204),(236,223),(211,225),(195,211)],
 [(130,242),(147,235),(208,235),(229,245),(225,279),(208,294),(150,294),(133,277)],
 [(518,181),(541,178),(573,185),(580,203),(572,223),(541,225),(522,212)],
 [(588,182),(605,178),(621,187),(624,206),(614,223),(596,221)],
 [(536,241),(553,235),(616,235),(624,259),(615,286),(597,297),(550,293)],
 [(916,181),(937,176),(959,184),(970,202),(963,222),(935,223),(920,211)],
 [(925,240),(942,238),(984,241),(990,263),(980,288),(950,293),(931,280)],
 [(1288,249),(1305,243),(1321,260),(1314,282),(1301,294),(1289,288)]
]:p.polygon(pts,fill=255)
q=np.asarray(M)>0;fg=(src.min(2)<215)|((src.max(2)-src.min(2))>12)
ids[q&fg]=3
# All erroneous blue iris islands above the neck are part of the face.
ids[(ids==6)&(y<235)]=3
# Short gray chin beard extends a little beyond the first semantic face
# polygon. It must not become a detached fragment in the hairstyle.
bd=Image.new('L',(A.shape[1],A.shape[0]));bp=ImageDraw.Draw(bd)
for pts in [
 [(130,260),(148,253),(211,255),(232,268),(226,291),(213,307),(153,306),(138,291)],
 [(541,263),(563,255),(618,256),(626,275),(614,297),(598,308),(549,300)],
 [(932,258),(953,253),(989,255),(990,277),(977,302),(948,306),(933,284)],
 [(1283,250),(1304,246),(1323,260),(1313,286),(1301,301),(1289,294)]
]:bp.polygon(pts,fill=255)
mask=np.asarray(bd)>0
ids[mask&fg&(ids==2)]=3
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
