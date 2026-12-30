"""Refine only the head assembly's silhouette after the material-only V1.
Maintain vertical geometry, joints, feet, true contact, animation and shadow.
Repack inside existing transparent cell via horizontal resampling; do not alter adjacent slots."""
from pathlib import Path
import hashlib,json
import numpy as np
from PIL import Image
root=Path('art-source/creatures');recipes=[]
for id,name,focus in [('wolf_king','银鬃狼王','second_attack'),('moon_water_demon','月影水妖','attack')]:
 d=root/id;original=d/'source/parts-silver-head-clarity-v1.png';rig=d/'creature.json'
 j=json.loads(rig.read_text());a=Image.open(original).convert('RGBA');out=a.copy();records=[]
 allowed=np.zeros((a.height,a.width),bool)
 for key,p in j['parts'].items():
  part=key.split('_',1)[-1]
  if part in (['head','maneCrest'] if id=='wolf_king' else ['head','crown']):factor=1.17 if part in ['crown','maneCrest'] else 1.15
  else:continue
  x,y,w,h=[p[k] for k in ['x','y','width','height']]
  nw=round(w*factor);assert nw<=64 and x+nw<=out.width
  assert not np.any(np.array(a)[y:y+h,x+w:x+nw,3]),key
  source=a.crop((x,y,x+w,y+h))
  new=source.resize((nw,h),Image.Resampling.BICUBIC)
  # Preserve one pixel of transparent gutter, avoid new edge alpha outside cell.
  assert np.array(new)[:,0,3].max()==0 and np.array(new)[:,-1,3].max()==0,key
  out.paste(new,(x,y));allowed[y:y+h,x:x+nw]=True
  oldPivot=p['pivotX'];p['width']=nw;p['pivotX']=round(oldPivot*nw/w,2)
  records.append({'part':key,'beforeWidth':w,'afterWidth':nw,'height':h,'pivotXBefore':oldPivot,'pivotXAfter':p['pivotX']})
 assert records and np.array_equal(np.array(a)[~allowed],np.array(out)[~allowed])
 orig=json.loads(rig.read_text());assert all(orig[k]==j[k] for k in orig if k!='parts')
 for key,p in orig['parts'].items():
  if key not in {r['part'] for r in records}:assert p==j['parts'][key]
 project=d/'source/creature-silver-head-clarity-v2.json';image=d/'source/parts-silver-head-clarity-v2.png'
 project.write_text(json.dumps(j,ensure_ascii=False,indent=2)+'\n');out.save(image,optimize=True)
 h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
 (d/'source/silver-head-clarity-v2.json').write_text(json.dumps({'scope':'V1 color grade plus bounded horizontal head assembly expansion; no other part or rig state changes','input':str(original),'inputSha256':h(original),'output':str(image),'outputSha256':h(image),'project':str(project),'projectSha256':h(project),'parts':records},indent=2)+'\n')
 recipes.append({'id':id,'name':name,'type':'creature','kind':id,'project':str(project),'image':str(image),'focus':focus});print(id,records)
Path('scripts/art-factory/recipes/dot-263-266-silver-head-material-v2.json').write_text(json.dumps({'version':1,'items':recipes},ensure_ascii=False,indent=2)+'\n')
