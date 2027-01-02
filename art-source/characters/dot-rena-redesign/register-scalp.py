"""Anatomical registration of actual independently drawn upper scalp.

Only the hidden crown texture is broadened into the F0 silhouette. The
visible original face, body, collar and boots are not transformed.
"""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import map_coordinates
D=Path(__file__).resolve().parent/'standing'
im=np.asarray(Image.open(D/'completion-head-legs-raw.png').convert('RGB'))
out=im.copy()
# Per-view source facial anchors measured on the independently redrawn
# bald completion. Smooth row-based width fit keeps features below the brows; the fade extends over the natural skull contour.
for x0,x1,anchor,amount in [(0,355,186,.24),(355,710,581,.19),(710,1065,920,.11),(1065,1420,1210,.17),(1420,1774,1567,.23)]:
 y,x=np.indices((270,x1-x0));x=x+x0
 # Broadest at parietal scalp, smoothly attenuated above eyebrows.
 t=np.clip((270-y)/150,0,1);s=1+amount*(t*t*(3-2*t))
 sx=anchor+(x-anchor)/s
 for c in range(3):out[:270,x0:x1,c]=np.round(map_coordinates(im[:,:,c].astype(float),[y,sx],order=1,mode='constant',cval=255)).astype('uint8')
Image.fromarray(out).save(D/'completion-head-legs.png')
