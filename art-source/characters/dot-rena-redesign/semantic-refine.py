"""Actual source ownership for Rena's wavy hair, sleeve ties and net pouch."""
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
# Belt, sash, netting and needle pouch follow the pelvis.
ids[(ids==6)&(y>=456)&(y<=680)]=9
ids[(ids==10)&(y<673)]=9
src=np.asarray(Image.open(D/'concept.png').convert('RGB'),dtype=np.int16);r,g,b=np.moveaxis(src,-1,0)
face=ids==3;hair=ids==2;first=np.argmax(face,axis=0);has=face.any(0)
edge=has[None,:]&(y<=first[None,:]+7)&(y<215)
ids[face&edge&binary_dilation(hair,iterations=8)&(r<201)&(g<131)&(b<107)&(r-g>16)]=2
skin=(r>222)&(r-g>=24)&(g-b>=11)&(g>145)
ids[hair&skin&binary_dilation(face,iterations=8)&(y<315)]=3
# Front bib pocket and shell belong to the torso above the rust sash.
ids[(ids==9)&(y<453)]=6
ids[(ids==5)&(y<453)]=6
# Eyes and eyebrows are actual identity material despite the source
# semantic generator using orange for their colored iris and brow.
from PIL import ImageDraw
M=Image.new('L',(A.shape[1],A.shape[0]));p=ImageDraw.Draw(M)
for pts in [
 [(114,198),(127,191),(148,193),(161,204),(157,225),(146,237),(127,235),(115,222)],
 [(194,199),(208,191),(229,194),(242,205),(238,226),(225,237),(205,234),(194,222)],
 [(129,174),(153,174),(166,185),(142,187),(124,183)],
 [(192,178),(215,171),(232,174),(243,181),(220,187),(195,189)],
 [(508,197),(519,189),(542,191),(560,204),(556,226),(542,237),(521,233),(509,222)],
 [(589,198),(600,190),(617,192),(626,205),(624,228),(611,235),(598,229),(589,218)],
 [(519,173),(541,171),(560,181),(531,188),(515,185)],
 [(592,174),(611,171),(623,179),(606,186),(592,186)],
 [(912,199),(930,190),(949,192),(965,205),(960,227),(947,236),(927,228),(916,219)],
 [(927,174),(945,173),(957,181),(938,188),(925,185)]
]:p.polygon(pts,fill=255)
q=np.asarray(M)>0;fg=(src.min(2)<215)|((src.max(2)-src.min(2))>12)
ids[q&fg]=3
# Original cast fringe shadows travel with the bun and side locks; exact
# visible face remains unchanged in its original assembly.
face=ids==3;hair=ids==2
edge=binary_dilation(hair,iterations=5)
fringe=((x<350)|((x>=380)&(x<700))|((x>=720)&(x<1020)))&(y<196)
warmShadow=(r<231)&(g<164)&(b<135)&(r-g>25)
ids[face&edge&fringe&(~q)&warmShadow]=2
# Preserve true dark eye lashes and olive iris across the outer eye corners,
# excluding the auburn hair by color and measured original eye bands.
eyes=((x>=111)&(x<=168))|((x>=190)&(x<=248))|((x>=504)&(x<=565))|((x>=587)&(x<=629))|((x>=907)&(x<=968))
lash=(r<107)&(g<85)&(b<80)&(r-g>8)
iris=(g>r-9)&(g>b+4)&(r<180)
ids[(ids==2)&eyes&(y>=194)&(y<=236)&(lash|iris)]=3
# Actual auburn line fragments obscuring eyebrows belong to the hairstyle.
hairBrown=(r<150)&(g<99)&(b<84)&(r-g>30)
ids[(ids==3)&binary_dilation(ids==2,iterations=5)&hairBrown&(y>=154)&(y<193)&(~q)]=2
# The visible original curl crosses the left brow. The reddish curl
# highlight differs from the actual dark eyebrow; return only that curl.
redCurl=(r>=96)&(r<=210)&(r-g>=40)&(g-b>=10)
curlZone=((x>=121)&(x<=160))|((x>=513)&(x<=548))
ids[(ids==3)&redCurl&curlZone&(y>=157)&(y<183)&binary_dilation(ids==2,iterations=10)]=2
# Hair carries no genuine dark eyeliner/iris, including the thin far eye.
outerEye=((x>=237)&(x<=258))|((x>=607)&(x<=638))|((x>=950)&(x<=972))
ids[(ids==2)&outerEye&(y>=196)&(y<=230)&(lash|iris)]=3
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
