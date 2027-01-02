"""Assign exact original facial details and garment colors to existing semantic parts."""
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np
from scipy.ndimage import binary_fill_holes
D=Path(__file__).resolve().parent/'standing'
A=np.asarray(Image.open(D/'semantic-ai.png').convert('RGB'),dtype=np.int32)
C=np.array([[0,0,0],[255,0,0],[255,128,0],[255,255,0],[255,171,144],[0,255,255],[0,0,255],[0,255,0],[255,255,255],[128,0,255],[255,0,255],[128,64,0]],dtype=np.int32)
ids=np.argmin(((A[:,:,None,:]-C[None,None,:,:])**2).sum(3),axis=2)
y,x=np.indices(ids.shape);r,g,b=np.moveaxis(A,-1,0)
# Eyes, brows, lashes, freckles are actual facial features rather than scalp hair.
inside=binary_fill_holes(ids==3)
ids[inside&(ids==2)]=3
M=Image.new('L',(A.shape[1],A.shape[0]));p=ImageDraw.Draw(M)
for region in [[(123,180),(273,181),(273,246),(124,246)],[(518,182),(636,181),(640,242),(518,247)],[(911,181),(976,180),(985,240),(915,240)]]:p.polygon(region,fill=255)
ids[(np.array(M)>0)&(ids==2)]=3
# Toggle buckles above the waist are torso; belt and hanging keys remain part of skirt.
purple=(r>50)&(b>50)&(g<45)&(r>g*2)&(b>g*2)
ids[purple&(y<445)]=6
ids[purple&(y>=445)&(y<578)]=9
ids[purple&(y>=578)]=10
Image.fromarray(C[ids].astype('uint8'),'RGB').save(D/'semantic.png')
