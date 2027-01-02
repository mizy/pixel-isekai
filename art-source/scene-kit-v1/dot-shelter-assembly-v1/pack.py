"""Single-state shelter, split only the two depth layers necessary for occupancy.
Source existing and immutable. At each density, keep exact disjoint source pixels."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFilter
import numpy as np,json,hashlib
r=Path(__file__).parent;source=r.parent/'dot-travel-structures-v2';sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
# Roof + its visible front supports. Rightmost pillar is visually rear; the
# bench and rear supports remain together. All are constant static materials.
roof=[(0,0),(256,0),(256,126),(217,126),(197,122),(160,122),(145,123),(125,123),(111,124),(72,125),(61,124),(35,126),(0,126)]
# Use a larger simple roof region selecting original pixels only. Polygon lower
# edge follows roof soffit, avoiding the bench (well below). Front support masks
# include source feet. Need no cosmetic beam-by-beam separation.
left=[(37,118),(68,117),(68,126),(54,147),(54,201),(58,205),(60,220),(55,224),(30,224),(29,220),(35,203),(37,149)]
right=[(117,112),(170,112),(154,128),(151,146),(151,205),(154,211),(158,227),(154,232),(129,232),(127,226),(131,213),(136,208),(136,143),(125,129)]
rows=[]
for d in (1,4):
 p=source/f'wayfarer-shelter-{d}x.png';a=np.array(Image.open(p).convert('RGBA'));n=64*d
 m=Image.new('1',(n,n));draw=ImageDraw.Draw(m)
 for poly in [roof,left,right]:draw.polygon([(round(x*d/4),round(y*d/4)) for x,y in poly],fill=1)
 front=np.array(m,dtype=bool);f=a.copy();b=a.copy();f[~front]=0;b[front]=0
 assert np.array_equal(np.where(front[:,:,None],f,b),a)
 Image.fromarray(f).save(r/'parts'/f'shelter-front-{d}x.png');Image.fromarray(b).save(r/'parts'/f'shelter-back-{d}x.png')
 rows.append(dict(density=d,source=str(p.relative_to(r.parent.parent.parent)),sourceSha256=sha(p),frontSha256=sha(r/'parts'/f'shelter-front-{d}x.png'),backSha256=sha(r/'parts'/f'shelter-back-{d}x.png'),frontCore=int((f[:,:,3]>=128).sum()),backCore=int((b[:,:,3]>=128).sum())))
(r/'source-manifest.json').write_text(json.dumps(dict(scope='only two useful depth layers from actual single-state original; no redraw or new L2 count',rows=rows,sourcePolygons4x=[roof,left,right]),indent=2)+'\n')
