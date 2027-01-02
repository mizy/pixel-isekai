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
