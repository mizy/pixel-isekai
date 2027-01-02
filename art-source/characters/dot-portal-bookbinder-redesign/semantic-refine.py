from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import binary_fill_holes
D=Path(__file__).resolve().parent/'standing';A=np.asarray(Image.open(D/'semantic-ai.png').convert('RGB'),dtype=np.int32)
C=np.array([[0,0,0],[255,0,0],[255,128,0],[255,255,0],[255,171,144],[0,255,255],[0,0,255],[0,255,0],[255,255,255],[128,0,255],[255,0,255],[128,64,0]],dtype=np.int32)
ids=np.argmin(((A[:,:,None,:]-C[None,None,:,:])**2).sum(3),axis=2);y,x=np.indices(ids.shape);r,g,b=np.moveaxis(A,-1,0)
# Preserve facial detail ownership and all actual collar/cuff source pixels.
ids[binary_fill_holes(ids==3)&(ids==2)]=3
# Dark purple inside pockets/attached tools is still lower apron, never a boot.
purple=(r>45)&(b>55)&(g<55)&(b>r*1.20)&(b>g*2)
ids[purple&(y>=482)&(y<=668)]=9
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
