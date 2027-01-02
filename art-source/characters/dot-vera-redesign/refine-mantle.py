"""Recover actual original mantle underside missed by the visible mask."""
from pathlib import Path
from PIL import Image
import numpy as np
D=Path(__file__).resolve().parent/'standing'
a=np.asarray(Image.open(D/'mantle-visible-semantic-ai.png').convert('RGB')).copy()
src=np.asarray(Image.open(D/'concept.png').convert('RGB'),dtype=np.int16)
sem=np.asarray(Image.open(D/'semantic.png').convert('RGB'))
r,g,b=np.moveaxis(src,-1,0);y,x=np.indices(r.shape)
# Manually verified original dark tan mantle underside rectangles, not
# vest pigment or any painted sleeve; no actual source RGB is altered.
regions=[(88,136,379,412),(250,299,378,412),(435,466,380,415),(592,624,378,415),(808,854,378,420),(1126,1165,378,416),(1264,1337,372,416),(1466,1499,378,415),(1640,1680,376,412)]
region=np.zeros_like(r,dtype=bool)
for x0,x1,y0,y1 in regions:region|=(x>=x0)&(x<=x1)&(y>=y0)&(y<=y1)
coat=(sem==[0,0,255]).all(2)
dark=(r<180)&(g<126)&(b<110)&(r-g>=8)&(g-b>=4)
a[region&coat&dark]=(0,255,0)
Image.fromarray(a).save(D/'mantle-visible-semantic.png')
