"""Registered original five-view ownership; his map strap stays on torso."""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import binary_fill_holes,binary_dilation,distance_transform_edt
D=Path(__file__).resolve().parent/'standing'
A=np.asarray(Image.open(D/'semantic-ai.png').convert('RGB'),dtype=np.int32)
C=np.array([[0,0,0],[255,0,0],[255,128,0],[255,255,0],[255,171,144],[0,255,255],[0,0,255],[0,255,0],[255,255,255],[128,0,255],[255,0,255],[128,64,0]],dtype=np.int32)
ids=np.argmin(((A[:,:,None,:]-C[None,None,:,:])**2).sum(3),axis=2)
y,x=np.indices(ids.shape)
# Correct actual eyes/brows and visible original face interior.
ids[binary_fill_holes(ids==3)&(ids==2)]=3
# The diagonal map-case strap above the actual belt belongs to torso.
ids[(ids==9)&(y<465)]=6
# Gold cuff edging and hood ornament are actual garment materials,
# never facial skin. Classify by adjacent original garment ownership.
gold=(ids==3)&(y>=340)
ids[gold&binary_dilation(ids==7,iterations=12)]=7
ids[gold&(ids==3)]=6
src=np.asarray(Image.open(D/'concept.png').convert('RGB'),dtype=np.int16)
r,g,b=np.moveaxis(src,-1,0);face=ids==3;hair=ids==2
first=np.argmax(face,axis=0);has=face.any(0);edge=has[None,:]&(y<=first[None,:]+4)&(y<247)
ids[face&binary_dilation(hair,iterations=5)&edge&(r<190)&(g<130)&(b<100)]=2
# Label-line voids inside the original figure must not detach the
# material: restore nearest actual original semantic owner, not pixels.
fg=(src.min(2)<220)|((src.max(2)-src.min(2))>12)
inside=binary_fill_holes(ids>0)&fg&(ids==0)
_,ind=distance_transform_edt(ids==0,return_indices=True)
ids[inside]=ids[ind[0][inside],ind[1][inside]]
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# Actual rear chestnut strands surround visible ears. Do not mistake the
# central nape hairstyle for the bare skull when label holes are filled.
dark=(r<185)&(g<135)&(b<110)&(r-g>15)
ids[(ids==3)&(x>=1500)&(x<=1647)&(y<334)&dark]=2
ids[(ids==3)&(x>=1194)&(x<=1260)&(y>=246)&(y<=332)&dark&binary_dilation(ids==2,iterations=5)]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# Visible brow/iris/lash polygons measured from the actual concept. They
# override generated black line voids and avoid carrying a second eye with
# the removable chestnut wig.
from PIL import ImageDraw
M=Image.new('L',(A.shape[1],A.shape[0]));draw=ImageDraw.Draw(M)
for pts in [
 [(138,245),(148,241),(174,239),(192,242),(197,260),(188,278),(145,278),(132,261)],
 [(222,235),(246,229),(269,231),(275,243),(275,264),(262,277),(224,277),(213,258)],
 [(542,246),(550,240),(575,239),(597,244),(600,262),(590,281),(540,279),(536,263)],
 [(616,238),(636,230),(647,239),(648,259),(642,274),(612,273),(608,251)],
 [(936,235),(951,233),(972,237),(983,247),(980,268),(960,279),(931,274),(928,251)]
]:
 draw.polygon(pts,fill=255)
q=np.asarray(M)>0
ids[q&fg]=3
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# The original generic zone mislabeled green upper jacket shoulders as
# torso, leaving only cuff/forearm on arms. Use actual original-only
# sleeve semantic and preserve folded hood/torso by original ownership.
sm=np.asarray(Image.open(D/'visible-sleeves-semantic.png').convert('RGB'),dtype=np.int16)
qr,qg,qb=np.moveaxis(sm,-1,0)
sleeve=binary_dilation(binary_fill_holes((qg>145)&(qg-qr>60)&(qg-qb>60)),iterations=1)
ids[sleeve&fg&((ids==6)|(ids==7)|(ids==0))]=7
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# The cast hairline shadow belongs to the original wig; remove only
# the first original face boundary rows, protect measured eye polygons.
face=ids==3;hair=ids==2;first=np.argmax(face,axis=0);has=face.any(0)
edge=has[None,:]&(y<=first[None,:]+7)&(y<242)
shadow=(r-g>=34)&(g<187)&(r>155)
ids[face&binary_dilation(hair,iterations=7)&edge&(~q)&(shadow|(r<185))]=2
face=ids==3;hair=ids==2
skin=(r>226)&(g>175)&(b>120)&(r-g>22)&(g-b>12)
ids[hair&binary_dilation(face,iterations=7)&skin&(y<330)]=3
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
