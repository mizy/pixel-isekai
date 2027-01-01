from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np,hashlib,json
r=Path(__file__).parent;p=r/'source/water-atlas.png';im=Image.open(p).convert('RGBA');a=np.array(im);alpha=a[:,:,3];lab,n=ndimage.label(alpha>=35,structure=np.ones((3,3)));counts=np.bincount(lab.ravel());counts[0]=0;objs=ndimage.find_objects(lab);order=np.argsort(counts)[::-1];items=[]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def choose(predicate):return max([int(i) for i in order if i and predicate(objs[i-1],counts[i])],key=lambda i:counts[i])
ids={
 'crown':choose(lambda b,c:b[0].start<400 and b[1].start<300 and c>10000),
 'crest':choose(lambda b,c:b[0].start<400 and b[1].start>500 and c>10000),
 'droplet':choose(lambda b,c:b[0].start>600 and b[1].start<450 and c>10000),
 'foam':choose(lambda b,c:b[0].start>700 and b[1].start>500 and c>10000)
}
for name,i in ids.items():
 selected=[i]
 if name=='crown':
  selected+= [int(j) for j in order if j!=i and j and 90<counts[j]<2000 and objs[j-1][0].stop<555 and objs[j-1][1].stop<600]
 if name=='crest':
  selected+= [int(j) for j in order if j!=i and j and 90<counts[j]<2000 and objs[j-1][0].stop<570 and objs[j-1][1].start>615]
 keep=ndimage.binary_dilation(np.isin(lab,selected),iterations=5)
 b=a.copy();b[:,:,3]=np.where(keep&(alpha>=8),alpha,0);b[b[:,:,3]==0,:3]=0;src=Image.fromarray(b);bb=src.getbbox();raw=src.crop(bb);raw.save(r/'textures'/f'{name}-raw.png')
 # Crown/crest anchored near the contact plane, droplets near center, foam ground center.
 w,h=raw.size;orig=[w*.50,h*.85]if name in ('crown','crest')else [w/2,h*.965]if name=='droplet'else [w/2,h/2]
 dest=[128,210]if name in ('crown','crest')else [128,236]if name=='droplet'else [128,128]
 s=min((dest[0]-10)/max(orig[0],1),(256-dest[0]-10)/max(w-orig[0],1),(dest[1]-10)/max(orig[1],1),(256-dest[1]-10)/max(h-orig[1],1),1)
 for d in [1,4]:
  v=s*d/4;dx,dy=np.array(dest)*d/4
  out=raw.transform((64*d,64*d),Image.Transform.AFFINE,(1/v,0,orig[0]-dx/v,0,1/v,orig[1]-dy/v),Image.Resampling.BICUBIC);out.save(r/'textures'/f'{name}-{d}x.png')
 items.append(dict(id=name,source='source/water-atlas.png',sourceSha=sha(p),raw=f'textures/{name}-raw.png',texture=f'textures/{name}-4x.png',logical=f'textures/{name}-1x.png',sourceRect=bb,sourceSize=list(raw.size),sourcePixelsPerLogicalPixel=4/s,pivot=dest))
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='water V2 replacement candidate; no runtime or gameplay changes',items=items,anchor=[192,207],duration=1720,textureOrigin='original transparent painterly water generation',version='water-fluid-v2'),ensure_ascii=False,indent=2)+'\n')
print([(x['id'],x['sourceSize'])for x in items])
