from pathlib import Path
from PIL import Image
import numpy as np
from scipy import ndimage
import json,hashlib
root=Path(__file__).resolve().parent;source=root/'source/grass-tufts-original.png';im=Image.open(source).convert('RGBA');w,h=im.size
out=root/'source/grass-parts';out.mkdir(exist_ok=True);meta=[]
for i in range(4):
 a=np.array(im.crop((i*w//4,0,(i+1)*w//4,h)))
 labels,n=ndimage.label(a[:,:,3]>=120);counts=np.bincount(labels.ravel());counts[0]=0
 solid=labels==counts.argmax();mask=ndimage.binary_dilation(solid,iterations=3);a[:,:,3]=np.where(mask,a[:,:,3],0);a[a[:,:,3]==0,:3]=0
 yy,xx=np.where(solid);x0,x1,y0,y1=xx.min(),xx.max()+1,yy.min(),yy.max()+1
 # Pivot at a visibly opaque root just above the actual lowest stem pixels.
 dist=ndimage.distance_transform_edt(solid);sel=np.zeros_like(solid);sel[int(y0+.83*(y1-y0)):y1,int(x0+.28*(x1-x0)):int(x0+.72*(x1-x0))]=True
 py,px=np.unravel_index(np.argmax(dist*sel),dist.shape);assert dist[py,px]>2
 scale=min(46/(x1-x0),39/(y1-y0));s=1/scale
 ox,oy=28,44
 cv=Image.fromarray(a).transform((56,52),Image.Transform.AFFINE,(s,0,px-s*ox,0,s,py-s*oy),Image.Resampling.BICUBIC)
 arr=np.array(cv);arr[arr[:,:,3]<8]=0;cv=Image.fromarray(arr);assert arr[oy,ox,3]>100,(i,'root missing')
 id=f'tuft_{i}';cv.save(out/(id+'.png'))
 meta.append({'id':id,'sourceBox':[int(x0),int(y0),int(x1-x0),int(y1-y0)],'sourceCell':i,'pivot':[ox,oy],'rootAlpha':int(arr[oy,ox,3]),'nativeOpaqueBounds':list(cv.getbbox())})
(root/'grass-receipt.json').write_text(json.dumps({'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'nativeDensity':3,'variants':meta},indent=2)+'\n')
print('four original grass variants, exact centered visible root')
