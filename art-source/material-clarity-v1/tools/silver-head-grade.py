"""Material-only candidate: existing pale silver fur and lunar head ornaments.
Alpha and every original rig/clip remain unchanged. No new geometry or glow."""
from pathlib import Path
import json,hashlib
from PIL import Image
import numpy as np
root=Path('art-source/creatures')
for id in ['wolf_king','moon_water_demon']:
 d=root/id
 original=d/'parts.png';j=json.loads((d/'creature.json').read_text())
 a=np.array(Image.open(original).convert('RGBA'));b=a.copy();records=[]
 for name,part in j['parts'].items():
  group=name.split('_',1)[-1]
  if id=='wolf_king':
   # Silver mane and head only, not paws, body or shadow.
   strength={'head':.155,'ruff':.105,'maneL':.105,'maneR':.105,'maneCrest':.115,'maneChest':.105}.get(group)
  else:
   # Moonsilver on hood fringe, diadem and collar, not translucent tail.
   strength={'head':.145,'crown':.18,'collar':.095}.get(group)
  if strength is None:continue
  x,y,w,h=[part[k] for k in ['x','y','width','height']]
  roi=b[y:y+h,x:x+w];rgb=roi[:,:,:3].astype(np.float32)/255;v=rgb.max(axis=2);alpha=roi[:,:,3];mask=alpha>0
  # Keep dark folds and borders. Lift face/mane fibers and original silver highlights,
  # with very slight warm-neutral reflected light against the blue night palette.
  t=np.clip((v-.26)/.48,0,1);t=t*t*(3-2*t)
  gain=strength*t*(.80+.20*np.clip((1-v)/.35,0,1))
  v2=np.minimum(.985,v+gain)
  v2=np.maximum(v,v2)
  scaled=rgb*(v2/np.maximum(v,1e-6))[:,:,None]
  amount=(.10 if id=='wolf_king' else .21)*t
  neutral=scaled.copy();neutral[:,:,0]=np.minimum(v2,scaled[:,:,0]+.12*t);neutral[:,:,1]=np.minimum(v2,scaled[:,:,1]+.065*t)
  graded=scaled*(1-amount[:,:,None])+neutral*amount[:,:,None]
  new=np.clip(np.round(graded*255),0,255).astype(np.uint8)
  roi[:,:,:3][mask]=new[mask]
  opaque=alpha>180
  records.append({'part':name,'rect':[x,y,w,h],'changed':int(np.count_nonzero(np.any(roi!=a[y:y+h,x:x+w],axis=2))), 'originalVMedian':float(np.median(v[opaque])),'newVMedian':float(np.median(new.max(2)[opaque])/255)})
 assert np.array_equal(a[:,:,3],b[:,:,3]);allow=np.zeros(a.shape[:2],dtype=bool)
 for r in records:
  x,y,w,h=r['rect'];allow[y:y+h,x:x+w]=True
 assert np.array_equal(a[~allow],b[~allow])
 output=d/'source/parts-silver-head-clarity-v1.png'
 Image.fromarray(b).save(output,optimize=True)
 p=d/'source/silver-head-clarity-v1.json'
 h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
 p.write_text(json.dumps({'scope':'material only candidate, unchanged alpha, all rig/clip/geometry unchanged','source':str(original),'sourceSha256':h(original),'output':str(output),'outputSha256':h(output),'rigSha256':h(d/'creature.json'),'parts':records},indent=2)+'\n')
 print(id,len(records),sum(r['changed'] for r in records),records[0])
