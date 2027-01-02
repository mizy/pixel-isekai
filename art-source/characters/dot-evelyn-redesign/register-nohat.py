"""Align the genuinely painted no-hat crown with the existing F0 scalp.

Only the top of the independent no-hat reference is registered. The
original hatted visible hair pixels remain exactly unchanged.
"""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import map_coordinates
D=Path(__file__).resolve().parent/'standing'
im=np.asarray(Image.open(D/'completion-hair-raw.png').convert('RGB'))
mask=np.asarray(Image.open(D/'no-hat-semantic.png').convert('RGB'))
y,x=np.indices(im.shape[:2])
# Original nohat crown begins at 76-80 px; target is around 53-57 px.
# Lower hair, face and clothes stay fixed from y=184 downwards.
anchor=184;srcTop=77
# The rear oblique source needs an extra few pixels of real crown
# length; other directions preserve the measured original fit.
dstTop=np.full(y.shape,55,dtype=float)
dstTop[:,1065:1420]=44
dstTop[:,355:710]=50
dstTop[:,:355]=52
dstTop[:,1420:]=52
sy=np.where(y<anchor,srcTop+(y-dstTop)*(anchor-srcTop)/(anchor-dstTop),y)
out=np.stack([np.round(map_coordinates(im[:,:,c].astype(float),[sy,x],order=1,mode='constant',cval=255)).astype('uint8') for c in range(3)],axis=2)
m=np.stack([map_coordinates(mask[:,:,c],[sy,x],order=0,mode='constant',cval=0).astype('uint8') for c in range(3)],axis=2)
Image.fromarray(out).save(D/'completion-hair.png')
Image.fromarray(m).save(D/'no-hat-semantic.png')
