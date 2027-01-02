"""Actual source ownership for Tiya's chocolate hair and silver wave mantle."""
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
# True berry sash, lace net and woven pouch stay pelvis-owned.
ids[(ids==6)&(y>=455)&(y<=665)]=9
ids[(ids==10)&(y<655)]=9
src=np.asarray(Image.open(D/'concept.png').convert('RGB'),dtype=np.int16);r,g,b=np.moveaxis(src,-1,0)
face=ids==3;hair=ids==2;first=np.argmax(face,axis=0);has=face.any(0)
edge=has[None,:]&(y<=first[None,:]+7)&(y<213)
ids[face&edge&binary_dilation(hair,iterations=8)&(r<190)&(g<130)&(b<102)]=2
skin=(r>226)&(r-g>=23)&(g-b>=10)&(g>145)
ids[hair&skin&binary_dilation(face,iterations=8)&(y<315)]=3
# Source eyes, brows and lashes are measured on the actual original,
# preserving the half-fringe with the wig, not the underlying face.
from PIL import ImageDraw
M=Image.new('L',(A.shape[1],A.shape[0]));p=ImageDraw.Draw(M)
for pts in [
 [(130,199),(143,191),(166,192),(180,204),(176,228),(161,237),(143,232),(133,219)],
 [(202,199),(218,190),(239,192),(253,205),(249,226),(232,238),(213,232),(202,217)],
 [(143,185),(165,182),(177,188),(144,193)],
 [(216,179),(234,177),(248,184),(222,191)],
 [(519,198),(535,190),(559,193),(575,206),(571,228),(552,237),(532,233),(520,218)],
 [(589,198),(603,191),(618,193),(627,207),(624,226),(610,234),(598,229)],
 [(532,182),(553,178),(570,184),(541,190)],
 [(599,176),(616,175),(626,181),(604,188)],
 [(911,197),(931,188),(950,191),(962,201),(959,225),(942,236),(924,227)],
 [(927,177),(943,174),(956,180),(930,188)]
]:p.polygon(pts,fill=255)
q=np.asarray(M)>0;fg=(src.min(2)<215)|((src.max(2)-src.min(2))>12)
ids[q&fg]=3
face=ids==3;hair=ids==2
brown=(r<200)&(g<135)&(b<112)&(r-g>=10)
fringe=binary_dilation(hair,iterations=12)
ids[face&fringe&(~q)&brown&(y<317)]=2
# Thin darker painted contact rim travels with the hair, preserving
# genuine eyebrows/eyes and smooth visible face.
front=(x<350)|((x>=380)&(x<700))|((x>=720)&(x<1020))
ids[(ids==3)&binary_dilation(ids==2,iterations=5)&front&(~q)&(y<205)&(r<228)&(g<168)&(b<140)]=2
skin=(r>225)&(r-g>=22)&(g-b>=7)&(g>=164)
ids[(ids==2)&skin&binary_dilation(ids==3,iterations=9)&(y>=160)&(y<=310)]=3
# Keep actual colored irises and black lash corners in the independent face.
eyes=((x>=125)&(x<=182))|((x>=200)&(x<=260))|((x>=515)&(x<=578))|((x>=588)&(x<=633))|((x>=907)&(x<=968))
lash=(r<105)&(g<85)&(b<80)&(r-g>8)
iris=(g>r-10)&(g>b-12)&(r<175)
ids[(ids==2)&eyes&(y>=194)&(y<=235)&(lash|iris)]=3
# Visible original bangs partly cover the left brow and cheek. Don't
# carry dark hairpoint with the bare head just because it is in the
# eye-region polygon. Preserve true brows and green iris at their source.
near=binary_dilation(ids==2,iterations=8)
curlzone=((x>=116)&(x<=184))|((x>=490)&(x<=555))|((x>=885)&(x<=945))
brown=(r<181)&(g<124)&(b<105)&(r-g>=15)
ids[(ids==3)&near&curlzone&(y<195)&(y>=153)&brown]=2
side=((x>=117)&(x<=140))|((x>=246)&(x<=276))|((x>=467)&(x<=516))|((x>=860)&(x<=906))|((x>=1253)&(x<=1296))
ids[(ids==3)&near&side&(y>=228)&(y<305)&(r<209)&(g<153)&(b<127)]=2
# Skin rim next to the face never belongs to the wig.
skin=(r>180)&(g>=139)&(r-g>=22)&(r-g<68)&(g-b>=8)
ids[(ids==2)&skin&binary_dilation(ids==3,iterations=7)&(y>=160)&(y<=308)]=3
# Narrow original dark bang tips overlap the eye rectangles but not the
# actual iris/pupil. Separate precisely along their real source shape.
B=Image.new('L',(A.shape[1],A.shape[0]));bpd=ImageDraw.Draw(B)
for pts in [
 [(122,174),(136,173),(151,186),(156,199),(145,204),(132,196)],
 [(498,174),(512,180),(525,187),(529,201),(518,207),(507,197)],
 [(902,166),(923,177),(938,188),(937,204),(926,214),(918,199)]
]:bpd.polygon(pts,fill=255)
tip=np.asarray(B)>0
ids[(ids==3)&tip&((r<150)&(g<115)&(b<100))]=2
# The subtle boundary shadow at the original forehead/side locks follows
# the wig. Prevent it from painting a second fringe on the bare scalp.
f=ids==3;h=ids==2
zone=((x<350)|((x>=380)&(x<700))|((x>=720)&(x<1020)))&(y<195)
ids[f&binary_dilation(h,iterations=5)&zone&(~q)&(r<236)&(g<185)&(b<157)]=2
# Remaining three original fringe extremities were outside the first
# polygons, immediately before the actual eye's outermost lash.
outerTip=(((x>=117)&(x<=130))|((x>=497)&(x<=514))|((x>=900)&(x<=915)))&(y>=190)&(y<=218)
ids[(ids==3)&outerTip&(r<150)&(g<115)&(b<100)]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
