"""Normalize original semantic ownership for Pip's beard, clasp and ferry token."""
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
# The green vest fasteners are decorative metal, not independent sleeves.
for x0,x1 in [(164,237),(564,647),(965,1014)]:
 ids[(ids==7)&(x>=x0)&(x<=x1)&(y>=355)&(y<=490)]=6
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
