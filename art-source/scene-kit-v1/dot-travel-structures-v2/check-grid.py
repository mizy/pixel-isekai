"""Replay actual atlas glyphs, including old known failure and fresh actual source; no image mutation on disk."""
from pathlib import Path
from PIL import Image
import numpy as np,json,hashlib
from grid_preflight import find_grid
r=Path(__file__).parent
p=r/'source/travel-structures.png';o=r.parent/'dot-roadside-structure-v2/source/roadside-structures.png'
rows=[]
for kind,file in [('previous-known-regression',o),('fresh-atlas',p)]:
    a=np.array(Image.open(file).convert('RGBA'))[:,:,3];q=find_grid(a);assert q['status']=='OBSERVED'
    x,y=q['cuts'];h,w=a.shape;bad=a.copy();bad[y,int(w*.35):int(w*.65)]=255
    failure=find_grid(bad);assert failure['status']=='FAIL'
    rows.append({'kind':kind,'sourceSha256':hashlib.sha256(file.read_bytes()).hexdigest(),'actual':q,'blockedCentralGutter':failure})
(r/'preview/grid-proof.json').write_text(json.dumps({'schema':'scene-atlas-grid-proof-v1','scope':'Actual source alpha-based adaptive split, old known corpus only regression; synthetic blocked central gutter rejected; not formal image art score','rows':rows},indent=2)+'\n')
print(rows)
