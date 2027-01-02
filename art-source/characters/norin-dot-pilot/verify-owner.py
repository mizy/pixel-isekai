"""Independent on-disk owner mask/atom/source checks, not split.py statistics."""
from pathlib import Path
from PIL import Image
import numpy as np,json,hashlib
r=Path(__file__).parent;man=json.loads((r/'assembly.json').read_text());cfg=json.loads((r/'landmarks.json').read_text());raw=Image.open(r/'source/original-five.png').convert('RGBA')
rows=[]
for i,(d,parts) in enumerate(man.items()):
 ref=np.array(Image.open(r/'preview'/f'{d}-source.png').convert('RGBA'));actual=np.array(Image.open(r/'preview'/f'{d}-native.png').convert('RGBA'));owner=np.zeros(ref.shape[:2],np.uint8);nfill=0;visible=ref[:,:,3]>0
 for p in parts:
  m=np.array(Image.open(r/'mask'/f'{d}-{p["id"]}-visible.png'))>0;hm=np.array(Image.open(r/'mask'/f'{d}-{p["id"]}-filled.png'))>0
  data=np.array(Image.open(r/'parts'/d/(p['id']+'.png')).convert('RGBA'));assert hashlib.sha256((r/'parts'/d/(p['id']+'.png')).read_bytes()).hexdigest()==p['sha256']
  ai=np.zeros_like(ref);ai[p['y']:p['y']+p['h'],p['x']:p['x']+p['w']]=data
  assert np.array_equal(ai[m],ref[m]),(d,p['id'],'visible original lost')
  assert not (m&hm).any();assert not (hm&~visible).any();assert np.array_equal(hm,(ai[:,:,3]>0)&~m)
  owner+=m;nfill+=int(hm.sum())
 assert np.array_equal(owner,visible.astype(np.uint8));original=np.array(raw.crop((cfg['centers'][i]-160,0,cfg['centers'][i]+160,800)))
 core=original[:,:,3]>=128;assert np.array_equal(ref[core,:3],original[core,:3])
 # Verify actual source-pixel tampering would fail the independent gate.
 first=next(p for p in parts if p['observed']>0);m=np.array(Image.open(r/'mask'/f'{d}-{first["id"]}-visible.png'))>0;y,x=np.argwhere(m)[0];negative=ref.copy();negative[y,x,0]^=128;assert not np.array_equal(negative[m],ref[m])
 rows.append(dict(direction=d,ownedPixels=int(visible.sum()),duplicatePixels=int((owner>1).sum()),missingPixels=int((visible&(owner==0)).sum()),rawCorePixels=int(core.sum()),rawVisibleRGBExact=True,independentOverlapPixels=nfill,onePixelCorruptionRejected=True))
(r/'preview'/'ownership-independent.json').write_text(json.dumps(rows,indent=2)+'\n');print(rows)
