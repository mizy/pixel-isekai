"""Exact candidate atlas for the existing 48 whole V2 prop textures.
No source modification and no flattening of new modular / animated parts."""
import hashlib,json,math
from pathlib import Path
from PIL import Image
import numpy as np
r=Path(__file__).resolve().parent
items=[]
for batch in sorted(r.parent.glob('dot-*-v2')):
 p=batch/'asset-manifest.json'
 if not p.is_file():continue
 m=json.loads(p.read_text())
 for a in m['items']:items.append((batch,a))
assert len(items)==48 and len(set(a['id'] for _,a in items))==48
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
sets=[]
for density in [1,4]:
 tiles=[]
 for batch,a in items:
  p=batch/a['art'+str(density)+'x'];im=Image.open(p).convert('RGBA')
  tiles.append((batch,a,p,im))
 pad=2;cols=math.ceil(math.sqrt(len(tiles)));rows=math.ceil(len(tiles)/cols)
 cw=max(im.width for _,_,_,im in tiles)+2*pad;ch=max(im.height for _,_,_,im in tiles)+2*pad
 atlas=Image.new('RGBA',(cols*cw,rows*ch));mapping=[]
 for i,(batch,item,source,im) in enumerate(tiles):
  x=i%cols*cw+pad;y=i//cols*ch+pad;w,h=im.size
  # Same edge extrusion contract as the actual benchmark. Integer copy only.
  native=np.array(im);border=np.pad(native,((pad,pad),(pad,pad),(0,0)),mode='edge')
  atlas.paste(Image.fromarray(border),(x-pad,y-pad))
  mapping.append(dict(id=item['id'],source=str(source.relative_to(r.parent.parent.parent)),sourceSha256=sha(source),frame=[x,y,w,h],logicalAnchor=item.get('anchor'),logicalSize=item.get('logicalCanvas',[64,64]),material=item.get('material')))
 p=r/f'props-{density}x.png';atlas.save(p)
 reopened=np.array(Image.open(p).convert('RGBA'))
 for (_,_,_,im),m in zip(tiles,mapping):
  x,y,w,h=m['frame'];assert np.array_equal(reopened[y:y+h,x:x+w],np.array(im))
 sets.append(dict(density=density,atlas=p.name,atlasSha256=sha(p),size=list(atlas.size),paddingPx=pad,rgba8Bytes=4*atlas.width*atlas.height,originalRgba8Bytes=sum(im.width*im.height*4 for _,_,_,im in tiles),count=len(mapping),nativeRgbaBytesExact=True,frames=mapping))
(r/'manifest.json').write_text(json.dumps(dict(schema='scene-shared-static-atlas-v1',scope='legacy static L2 texture candidate only; all 48 prior source bytes preserved; no formal runtime registration, dynamic L1 separate',sets=sets),ensure_ascii=False,indent=2)+'\n')
print([(m['density'],m['size'],m['rgba8Bytes'],m['originalRgba8Bytes']) for m in sets])
