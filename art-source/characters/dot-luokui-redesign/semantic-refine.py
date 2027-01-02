"""Actual original shoulder/leather/glove and hair ownership for Luokui."""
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
# Actual belt and hip panels move with pelvis, torso harness stays chest.
ids[(ids==6)&(y>=532)&(y<=630)]=9
ids[(ids==9)&(y<512)]=6
ids[(ids==10)&(y<622)]=9
# Actual warm visible face skin, hair boundary and forearm armor.
src=np.asarray(Image.open(D/'concept.png').convert('RGB'),dtype=np.int16);r,g,b=np.moveaxis(src,-1,0)
face=ids==3;hair=ids==2;first=np.argmax(face,axis=0);has=face.any(0)
edge=has[None,:]&(y<=first[None,:]+6)&(y<210)
ids[face&edge&binary_dilation(hair,iterations=7)&(r<166)&(g<120)&(b<104)]=2
skin=(r>184)&(r-g>=30)&(g-b>=12)
ids[hair&skin&binary_dilation(face,iterations=7)&(y<305)]=3
# Measured visible eyebrow/iris and short beard regions. Facial stubble
# and the actual lower chin fringe must not be detachable hairstyle.
from PIL import ImageDraw
M=Image.new('L',(A.shape[1],A.shape[0]));p=ImageDraw.Draw(M)
for pts in [
 [(121,180),(139,173),(176,181),(183,201),(173,221),(146,222),(124,210)],
 [(194,180),(215,173),(244,181),(252,203),(241,221),(210,223),(196,210)],
 [(122,243),(152,238),(214,238),(238,248),(230,281),(213,299),(154,298),(131,279)],
 [(515,180),(538,175),(569,182),(582,200),(574,221),(542,223),(517,210)],
 [(585,179),(605,174),(621,182),(627,201),(617,220),(597,222)],
 [(495,239),(530,239),(608,239),(619,253),(614,284),(598,292),(526,287),(500,272)],
 [(910,179),(933,174),(956,180),(965,196),(959,219),(932,222),(914,207)],
 [(874,241),(913,238),(979,239),(991,261),(978,286),(959,297),(909,284),(883,267)],
 [(1257,245),(1286,241),(1311,247),(1322,265),(1310,280),(1288,288),(1262,276)]
]:p.polygon(pts,fill=255)
q=np.asarray(M)>0;fg=(src.min(2)<215)|((src.max(2)-src.min(2))>12)
ids[q&fg]=3
# A single forehead tuft is independent from the dark eyebrows.
ids[(ids==3)&(~q)&binary_dilation(ids==2,iterations=6)&(y<193)&(r<181)&(g<131)&(b<109)]=2
# The short beard extends across the lower chin and face profile.
# This character has no long locks near the chin; keep the brown
# hair behind the ear only, never a floating beard or cheek rim.
chin=((x>=105)&(x<=257)&(x<355))|((x>=491)&(x<=646))|((x>=878)&(x<=999))|((x>=1260)&(x<=1335))
ids[(ids==2)&chin&(y>=258)&(y<=311)&fg]=3
# Actual forehead tufts extend into the generic eye-box; only the dark
# source strand above the eyebrow is hair, not a facial stripe.
tuft=((x>=156)&(x<=192)&(y>=135)&(y<=184))|((x>=530)&(x<=581)&(y>=143)&(y<=187))|((x>=912)&(x<=952)&(y>=143)&(y<=187))
ids[(ids==3)&tuft&(r<175)&(g<124)&(b<106)&binary_dilation(ids==2,iterations=10)]=2
# Correct rear nape above the actual collar from the original source.
ids[(ids==4)&(x>1420)&(y<285)&(r<177)&(g<132)&(b<115)]=2
# Actual far-side rolled fringe must stay on wig; it is outside the
# visible cheek silhouette in SE, not a spare eyebrow/eye.
farCurl=(x>=620)&(x<=646)&(y>=148)&(y<=227)
frontRim=((x>=115)&(x<=161))&(y>=145)&(y<177)
ids[(ids==3)&(farCurl|frontRim)&(r<180)&(g<126)&(b<111)&binary_dilation(ids==2,iterations=13)]=2
# Brown far-side fringe immediately outside the eye is not eyeliner.
ids[(ids==3)&(x>=612)&(x<=647)&(y>=160)&(y<=213)&(r>=70)&(r<171)&(g<125)&(b<106)&binary_dilation(ids==2,iterations=14)]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
