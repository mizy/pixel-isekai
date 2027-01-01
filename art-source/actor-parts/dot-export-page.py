"""Repack verified independent NPC bindings into current atom-packs source page format.
Does not change cast or public assets. Run from independent branch.
"""
from pathlib import Path
import json,hashlib
from PIL import Image
root=Path(__file__).parent;home=root.parent/'chapter-one'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
names={'geln':'格伦铁匠','balo':'巴洛行商','pip':'老皮酒客','ranger':'芬暮叶巡林','forest_hunter':'洛奎苔纹猎装','farmer':'赫克丰土工装','south_keeper':'诺伊守驿','portal_bookbinder':'佑岚装帧','creek_bridgekeeper':'榆川修桥'}
slots={'coat':'上衣','skirt':'腰衣','socks':'裤装','shoes':'鞋靴'}
for batch,page in [('A-npc-occupational-gear','dot-npc-occupational'),('A-npc-outdoor-wardrobe','dot-npc-outdoor'),('A-npc-service-wardrobe','dot-npc-service')]:
 src=home/batch;d=json.loads((src/'bindings.json').read_text());im=Image.new('RGBA',(4096,4096));x=y=4;rh=0;seen={};groups={}
 for p in d['bindings']:
  file=src/p['texture'];assert sha(file)==p['sha256'];img=Image.open(file).convert('RGBA')
  u,v,w,h=p['localUv'];img=img.crop((u,v,u+w,v+h));key=hashlib.sha256(img.tobytes()+str(img.size).encode()).hexdigest()
  if key not in seen:
   if x+img.width+4>4096:x=4;y+=rh+4;rh=0
   assert y+img.height+4<=4096,batch
   im.paste(img,(x,y));seen[key]=[x,y,img.width,img.height];x+=img.width+4;rh=max(rh,img.height)
  slot,id=p['slot'],p['id'];entry=groups.setdefault((slot,id),dict(slot=slot,id=id,name=names[p['actor']]+slots[slot],views={}))
  b=entry['views'].setdefault(p['direction'],{});b[p['bone']]=dict(uv=seen[key],box=p['box'],mode=p['mode'],**{k:p[k]for k in ['hideBelow','shoulderX','hideHair']if k in p})
 im=im.crop((0,0,4096,y+rh+4));im.save(root/(page+'.png'));(root/(page+'.json')).write_text(json.dumps(list(groups.values()),ensure_ascii=False,indent=2)+'\n')
 print(page,im.size,len(groups),len(seen))
