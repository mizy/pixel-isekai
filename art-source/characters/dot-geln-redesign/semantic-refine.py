from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import label,binary_dilation
p=Path(__file__).resolve().parent/'standing'
a=np.array(Image.open(p/'semantic-ai.png').convert('RGB'))
h,w=a.shape[:2];Y,X=np.indices((h,w))
# Beard is facial hair and remains part of the face silhouette; the scalp
# hair and the independently removable goggle/strap stay separate.
orange=(a[:,:,0]>200)&(a[:,:,1]>60)&(a[:,:,1]<190)&(a[:,:,2]<60)
# Hand-marked bounds measured against the 1774×887 original same-position
# template; rear-up has no visible beard.
regions=[(145,296,193,276),(530,660,193,276),(872,982,192,277),(1234,1320,191,274)]
for x0,x1,y0,y1 in regions:
 m=orange&(X>=x0)&(X<=x1)&(Y>=y0)&(Y<=y1);a[m]=(255,255,0)
# Green shirt collar/upper back inside the shoulder belongs to torso.
green=(a[:,:,1]>160)&(a[:,:,0]<100)&(a[:,:,2]<100)
for x0,x1,y0,y1 in [(151,285,245,306),(492,620,248,308),(810,927,249,271),(1139,1279,246,316),(1490,1618,250,315)]:
 m=green&(X>=x0)&(X<=x1)&(Y>=y0)&(Y<=y1);a[m]=(0,0,255)
blue=(a[:,:,2]>160)&(a[:,:,0]<90)&(a[:,:,1]<80)
a[blue&(Y>442)&(Y<581)]=(128,0,255)
# Refine the original cloth transitions using actual source position, not
# a synthetic outline. The second AI mask was slightly taller than the new
# shorter body reference below the belt.
src=np.array(Image.open(p/'concept.png').convert('RGB')).astype('int16')
rgb=src;fg=(rgb.max(2)-rgb.min(2)>12)|(rgb.max(2)<145)
red,green0,blue0=np.moveaxis(rgb,-1,0)
apron=(a[:,:,0]>70)&(a[:,:,0]<180)&(a[:,:,1]<80)&(a[:,:,2]>150)
leg=(a[:,:,0]>170)&(a[:,:,1]<100)&(a[:,:,2]>150)
boot=(a[:,:,0]>80)&(a[:,:,0]<180)&(a[:,:,1]>20)&(a[:,:,1]<110)&(a[:,:,2]<65)
# The leggings begin under the photographed hems (around 546–550).
# The dark outline is assigned to the apron, warm actual trousers to leg.
warm=(red>green0+17)&(red>blue0+24)
a[apron&fg&warm&(Y>=548)]=(255,0,255)
# Actual cuffs are at 647–653, boot texture from that row.
a[(leg|boot)&fg&(Y>=650)]=(128,64,0)
# Back nape is a 4px strip partly occluded by real hair tips. The
# template missed it; select only actual visible skin pixels (not collar).
nape=(X>=1503)&(X<=1598)&(Y>=247)&(Y<=253)&(red>95)&(green0<105)&(red-green0>=35)&(green0-blue0>=10)
a[nape]=(255,171,144)
Image.fromarray(a).save(p/'semantic.png')
