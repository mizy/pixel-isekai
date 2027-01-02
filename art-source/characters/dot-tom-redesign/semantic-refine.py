"""Exact source semantic ownership for Tom's vest, face and lamp trinkets."""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import binary_fill_holes,binary_dilation
D=Path(__file__).resolve().parent/'standing'
A=np.asarray(Image.open(D/'semantic-ai.png').convert('RGB'),dtype=np.int32)
C=np.array([[0,0,0],[255,0,0],[255,128,0],[255,255,0],[255,171,144],[0,255,255],[0,0,255],[0,255,0],[255,255,255],[128,0,255],[255,0,255],[128,64,0]],dtype=np.int32)
ids=np.argmin(((A[:,:,None,:]-C[None,None,:,:])**2).sum(3),axis=2)
y,x=np.indices(ids.shape)
# Original bright eyes, lashes and open smile belong to face, not hair.
ids[binary_fill_holes(ids==3)&(ids==2)]=3
# Upper star pendant and decorative collar belong to vest.
ids[(ids==5)&(y<465)]=6
# Tool-bearing belt and lower vest tails travel with the pelvis.
ids[((ids==6)|(ids==5))&(y>=450)&(y<=575)]=9
ids[(ids==10)&(y<535)]=9
src=np.asarray(Image.open(D/'concept.png').convert('RGB'),dtype=np.int16)
r,g,b=np.moveaxis(src,-1,0);face=ids==3;hair=ids==2
first=np.argmax(face,axis=0);has=face.any(0);edge=has[None,:]&(y<=first[None,:]+5)&(y<193)
ids[face&binary_dilation(hair,iterations=6)&edge&(r<195)&(g<135)&(b<105)]=2
# Rear central nape is actual curled honey-brown hair, ears stay face.
ids[(ids==3)&(x>=1504)&(x<=1644)&(y<300)&(r<180)&(g<130)&(r-g>14)]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# The white notebook paper and chalk are not fingers. Coordinates match
# actual visible tool interiors; no hand pixels are replaced.
for x0,x1,y0,y1 in [(105,190,449,526),(477,546,448,528),(900,948,451,526),(1195,1240,449,511)]:
 ids[(ids==8)&(x>=x0)&(x<=x1)&(y>=y0)&(y<=y1)]=9
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# The amber irises, bright smile and brown eyebrows are actual face, not
# honey-coloured hair. Measured visible polygons repair missed orange.
from PIL import ImageDraw
M=Image.new('L',(A.shape[1],A.shape[0]));draw=ImageDraw.Draw(M)
for pts in [
 [(130,198),(139,185),(169,183),(179,191),(181,205),(182,230),(169,246),(137,242),(126,224)],
 [(213,190),(237,183),(257,183),(267,201),(266,228),(251,245),(213,242),(205,225)],
 [(539,191),(566,182),(586,185),(600,201),(599,229),(582,247),(543,242),(529,222)],
 [(616,187),(633,185),(639,200),(638,232),(632,245),(610,240),(607,220)],
 [(930,187),(950,181),(974,190),(983,204),(978,228),(962,242),(926,240),(917,220)]
]:
 draw.polygon(pts,fill=255)
q=np.asarray(M)>0
fg=(src.min(2)<220)|((src.max(2)-src.min(2))>12)
ids[q&fg]=3
# Real hairline shadow belongs to curls, not the removed hairstyle face.
face=ids==3;hair=ids==2;first=np.argmax(face,axis=0);has=face.any(0)
edge=has[None,:]&(y<=first[None,:]+6)&(y<210)
shadow=(r-g>=35)&(g<187)&(r>155)
ids[face&binary_dilation(hair,iterations=6)&edge&(~q)&(shadow|(r<185))]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# Return actual warm light temple skin to face; preserve hair's dark rim.
face=ids==3;hair=ids==2
skin=(r>230)&(g>180)&(b>120)&(r-g>22)&(g-b>12)
ids[hair&binary_dilation(face,iterations=7)&skin&(y<300)]=3
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
# Two measured source curls: forehead cowlick tip between eyebrows and
# SE outside eyelash silhouette. They remain wig, not face pixels.
darkHair=(r<196)&(g<142)&(b<117)&(r-g>14)&(g-b>8)
ids[(ids==3)&darkHair&(((x>=181)&(x<=204)&(y>=169)&(y<=200))|((x>=642)&(x<=660)&(y>=190)&(y<=240)))]=2
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
