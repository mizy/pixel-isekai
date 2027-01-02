"""High-resolution source diagnostic; do not assume disconnected detail is invalid."""
from pathlib import Path
import json,hashlib
from PIL import Image
import numpy as np
from scipy import ndimage
r=Path(__file__).parent
m=json.loads((r/'asset-manifest.json').read_text())
def stats(a,t):
    labels,_=ndimage.label(a>=t,structure=np.ones((3,3)))
    counts=np.bincount(labels.ravel());counts[0]=0
    return {'alphaThreshold':t,'foregroundPixels':int(counts.sum()),'components':int(np.count_nonzero(counts)),'smallComponents':int(np.count_nonzero((counts>0)&(counts<12))),'smallComponentPixels':int(counts[counts<12].sum())}
rows=[]
for item in m['items']:
    path=r/item['source'];assert hashlib.sha256(path.read_bytes()).hexdigest()==item['sourceSha256']
    original=np.array(Image.open(path).convert('RGBA').crop(item['sourceRect']))[:,:,3]
    cleaned=np.array(Image.open(r/item['raw']).convert('RGBA'))[:,:,3]
    row={'id':item['id'],'original':[stats(original,t) for t in [8,64,128]],'normalized':[stats(cleaned,t) for t in [8,64,128]]}
    rows.append(row)
assert all(x['normalized'][0]['smallComponentPixels']==0 for x in rows)
(r/'preview/source-alpha-review.json').write_text(json.dumps({'scope':'High-resolution source connectivity diagnostic, not score: the 12 native pixel speckle size is specific to this atlas density; disconnected detail can be intentional. Source bytes retained.','rows':rows},indent=2)+'\n')
print([(x['id'],x['original'][0]['smallComponentPixels'],x['normalized'][0]['smallComponentPixels']) for x in rows])

a=np.array(Image.open(r/m['items'][0]['source']).convert('RGBA'));h,w=a.shape[:2]
original_grid=[]
for i in range(4):
    x0,x1=i%2*w//2,(i%2+1)*w//2;y0,y1=i//2*h//2,(i//2+1)*h//2
    core=a[y0:y1,x0:x1,3]>=128
    original_grid.append({'cell':i,'edgeCorePixels':int(core[0].sum()+core[-1].sum()+core[:,0].sum()+core[:,-1].sum())})
assert any(v['edgeCorePixels'] for v in original_grid)
preserved=[];coverage=np.zeros((h,w),dtype=np.uint8)
for item in m['items']:
    x0,y0,x1,y1=item['sourceRect'];coverage[y0:y1,x0:x1]+=1;o=a[y0:y1,x0:x1,3]
    b=np.array(Image.open(r/item['raw']))[:,:,3];p=np.zeros_like(o);x,y,xx,yy=item['crop'];p[y:yy,x:xx]=b
    original=o>=128;clean=p>=128;total=int(original.sum());ret=int((original&clean).sum());edge=int(original[0].sum()+original[-1].sum()+original[:,0].sum()+original[:,-1].sum())
    preserved.append({'id':item['id'],'sourceCoverage':ret/total,'originalCorePixels':total,'removedCorePixels':total-ret,'transparentFraction':float(np.mean(o==0)),'edgeCorePixels':edge})
assert np.all(coverage==1) and all(s['sourceCoverage']>=.998 and s['edgeCorePixels']==0 for s in preserved)
(r/'preview/source-preservation.json').write_text(json.dumps({'scope':'Own original atlas supported pixels retained in corrected quadrants, not reference-art scoring. Initial equal-grid source-cut diagnostic retained.','initialEqualGrid':original_grid,'rows':preserved},indent=2)+'\n')
