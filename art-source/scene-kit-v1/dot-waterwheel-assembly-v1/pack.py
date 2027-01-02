from PIL import Image
from scipy import ndimage
from pathlib import Path
import numpy as np,json,hashlib
r=Path(__file__).parent;p=r/'source/wheel-parts.png';sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();a=Image.open(p).convert('RGBA');w,h=a.size;rows={}
# One original sheet with four real source texture islands, preserving wheel holes.
raw=np.array(a);l,_=ndimage.label(raw[:,:,3]>=128);cnt=np.bincount(l.ravel());cnt[0]=0
components=[]
for k in cnt.argsort()[-4:]:
 ys,xs=np.where(l==k);components.append((float(ys.mean()),float(xs.mean()),int(k)))
components.sort();top=sorted(components[:2],key=lambda q:q[1]);bottom=sorted(components[2:],key=lambda q:q[1]);islands=list(zip(['disc','support','paddle','cap'],top+bottom,[(192,192),(116,116),(64,28),(28,28)]))
for name,(_,_,label),target in islands:
 core=l==label;mask=ndimage.binary_dilation(core,iterations=2);b=raw.copy();b[~mask]=0;b[:,:,3][b[:,:,3]>=246]=255;b[b[:,:,3]<8]=0
 rect=(0,0,w,h)
 z=Image.fromarray(b);box=z.getbbox();assert box;crop=z.crop(box);x,y=crop.size
 if name=='disc':assert .94<x/y<1.06,(x,y)
 f=r/'textures'/f'{name}-4x.png';crop.resize(target,Image.Resampling.LANCZOS).save(f);crop.resize(tuple(t//4 for t in target),Image.Resampling.BOX).save(r/'textures'/f'{name}-1x.png')
 rows[name]=dict(rect=rect,crop=box,sourceSize=[x,y],texture4x=target,sha256=sha(f))
(r/'source-manifest.json').write_text(json.dumps(dict(original=str(p.relative_to(r.parent.parent.parent)),originalSha256=sha(p),historicalSource='dot-travel-structures-v2/mill-waterwheel-4x.png',textures=rows,scope='new true flat wheel face, fixed support, tread texture and axle cap; old artwork preserved separately'),indent=2)+'\n')
