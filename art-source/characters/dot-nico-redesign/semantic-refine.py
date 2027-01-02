"""Exact source semantic ownership for Nico's foliage tuft, vest and herb pouch."""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import binary_fill_holes,binary_dilation
D=Path(__file__).resolve().parent/'standing'
A=np.asarray(Image.open(D/'semantic-ai.png').convert('RGB'),dtype=np.int32)
C=np.array([[0,0,0],[255,0,0],[255,128,0],[255,255,0],[255,171,144],[0,255,255],[0,0,255],[0,255,0],[255,255,255],[128,0,255],[255,0,255],[128,64,0]],dtype=np.int32)
ids=np.argmin(((A[:,:,None,:]-C[None,None,:,:])**2).sum(3),axis=2)
y,x=np.indices(ids.shape)
# Dark olive hair and pale sage highlight are independent from face.
ids[binary_fill_holes(ids==3)&(ids==2)]=3
# The whole skirt/apron, herb pouch and belt travel on the pelvis.
ids[(ids==6)&(y>=478)&(y<=665)]=9
ids[(ids==10)&(y<655)]=9
# Original pale green temple strands cross the generated yellow face mask.
# Keep actual lashes/iris/brows by measured original source polygons.
from PIL import ImageDraw
src=np.asarray(Image.open(D/'concept.png').convert('RGB'),dtype=np.int16)
r,g,b=np.moveaxis(src,-1,0)
protect=Image.new('L',(A.shape[1],A.shape[0])); p=ImageDraw.Draw(protect)
for pts in [
 [(128,218),(141,205),(171,207),(181,221),(177,252),(146,262),(127,246)],
 [(202,213),(220,205),(249,207),(259,222),(255,254),(219,263),(201,246)],
 [(512,218),(526,204),(566,205),(581,220),(577,252),(536,263),(515,248)],
 [(590,211),(615,202),(633,218),(630,252),(605,255),(592,246)],
 [(907,218),(921,202),(951,204),(963,218),(960,250),(925,255),(908,241)]
]: p.polygon(pts,fill=255)
q=np.asarray(protect)>0;fg=(src.min(2)<215)|((src.max(2)-src.min(2))>12)
# Green/olive hair contains more green than red, unlike warm skin.
olive=(g>=r-9)&(g>b+3)&(r<224)
shadow=(r<120)&(g<115)&(b<100)&(r-g<20)
face=ids==3;hair=ids==2
ids[face&fg&(~q)&(olive|shadow)&binary_dilation(hair,iterations=14)&(y<333)]=2
# The actual face and eyes remain independent where the source's
# segmentation intersected the irises.
ids[q&fg&(ids==2)&(~olive|((y>=222)&(y<=250)))]=3
# Return colored real hair tips only where not protecting actual eyes.
# Reassign original peach ear, forehead and nape pixels from olive hair.
# The dark cast fringes at the true boundary move with the hairstyle.
face=ids==3;hair=ids==2
skin=(r>150)&(r-g>=23)&(g-b>=8)
ids[hair&skin&binary_dilation(face,iterations=16)&(y<321)]=3
face=ids==3;hair=ids==2
first=np.argmax(face,axis=0);has=face.any(0)
edge=has[None,:]&(y<=first[None,:]+9)&(y<223)
warmShadow=(r<204)&(g<163)&(b<135)&(r-g>10)
ids[face&binary_dilation(hair,iterations=8)&edge&(~q)&(warmShadow|((r<170)&(g<150)))]=2
# Original hairline shadow along cheeks/ears, not the lips or eyeliner.
sideBand=((x<135)|(x>249))&((x<430)|((x>625)&(x<720))|((x>815)&(x<915))|((x>1200)&(x<1340)))
ids[(ids==3)&binary_dilation(ids==2,iterations=8)&(~q)&(y>220)&(y<320)&sideBand&((r<190)&(g<155)&(b<125)&(r-g<40))]=2
# Explicit rear collar/hair/skin boundary. The nape is neck, never wig.
ids[(ids==2)&skin&(y>=309)&(y<=335)&(x>=1460)]=4
# Precisely protect actual brows and eyes (not the green side fringe).
P=Image.new('L',(A.shape[1],A.shape[0])); pd=ImageDraw.Draw(P)
for pts in [
 [(136,221),(145,217),(170,220),(181,232),(179,252),(165,263),(143,260),(135,244)],
 [(205,220),(220,217),(239,221),(252,233),(249,253),(235,263),(215,259),(205,245)],
 [(142,207),(168,205),(178,214),(142,219)],
 [(208,205),(225,201),(241,204),(249,212),(213,214)],
 [(515,220),(529,215),(552,218),(572,231),(569,251),(548,263),(527,258),(515,242)],
 [(593,220),(604,211),(620,214),(626,228),(621,250),(606,257),(596,247)],
 [(526,206),(549,202),(568,212),(535,215)],
 [(594,199),(616,196),(625,207),(597,213)],
 [(909,221),(923,216),(947,221),(956,230),(953,251),(934,256),(924,243),(910,239)],
 [(923,204),(942,201),(954,210),(926,215)]
]:pd.polygon(pts,fill=255)
Q=np.asarray(P)>0
head=(y<324)&((ids==2)|(ids==3))
olive=(g>=r-18)&(g>b+2)&(r<225)
hairDark=(r<145)&(g<135)&(b<117)&(r-g<29)
ids[head&(~Q)&(olive|hairDark)&(ids==3)]=2
# Actual fringe cast line, precise pale forehead cutoff; eyes/brows protected.
front=(x<340)|((x>=380)&(x<680))|((x>=725)&(x<1015))
edge=binary_dilation(ids==2,iterations=9)
ids[head&front&edge&(~Q)&(y<222)&(r<225)&(g<192)&(b<160)&(ids==3)]=2
# Move true peach ear/skin pixels out of the wig, observing each
# face region and genuine upper scalp boundary, not a broad rectangle.
faceSkin=(r>165)&(r-g>=24)&(g-b>=9)
ids[head&faceSkin&(y>=180)&(~((y<222)&edge&(r<225)))&(ids==2)]=3
# Genuine eye signal takes priority over same-green hair colors.
ids[head&Q&fg]=3
# Leave the tiny dark hair-point at the outer eye if it is actually olive.
ids[head&Q&olive&((x<141)|(x>=253)&(x<=285))&(y>=220)&(y<=260)]=2
# The hair casts a thin peach outline on the visible forehead and cheek.
# Carry just that contact shadow with the actual fringe. A 5px source
# overlap corresponds to less than one game pixel; actual eye/eyebrow,
# lip and ear pixels remain independently assigned.
face=ids==3;hair=ids==2
fringe=binary_dilation(hair,iterations=5)
forehead=((x<340)|((x>=380)&(x<680))|((x>=725)&(x<1015)))&(y<=223)
mouth=((x>=163)&(x<=220)&(y>=271)&(y<=302))|((x>=560)&(x<=605)&(y>=270)&(y<=303))|((x>=947)&(x<=982)&(y>=274)&(y<=301))
cheek=((x>=128)&(x<=152))|((x>=240)&(x<=268))|((x>=480)&(x<=510))|((x>=860)&(x<=898))|((x>=1270)&(x<=1302))
ids[face&fringe&(~Q)&(~mouth)&(forehead|(cheek&(y>=230)&(y<=310)))]=2
# Rear actual beige collar belongs to neck, not the bald head.
ids[(ids==3)&(x>=1450)&(y>=319)&(r-g<29)&(g-b<35)]=4
# Preserve the genuine dark lashes in the outer corners and return bright
# skin on the border from the wig. Only a narrow darker contact shadow
# remains attached to the actual hair, rather than a painted face strip.
lashes=((x>=123)&(x<=185))|((x>=199)&(x<=263))|((x>=510)&(x<=581))|((x>=590)&(x<=634))|((x>=905)&(x<=965))
trueLash=(r<105)&(g<78)&(b<70)&(r-g>9)
ids[(ids==2)&lashes&trueLash&(y>=216)&(y<=257)]=3
brightSkin=(r>=235)&(g>=173)&(b>=113)&(r-g>=20)&(g-b>=8)
ids[(ids==2)&brightSkin&(y>=171)&(y<=316)&binary_dilation(ids==3,iterations=10)]=3
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
