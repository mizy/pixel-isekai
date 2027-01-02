"""Two new headwear atoms with five source views, neither covers the face."""
from pathlib import Path
from PIL import Image,ImageDraw
from scipy import ndimage
import numpy as np,json,hashlib
r=Path(__file__).resolve().parent;repo=r.parents[2];src=r/'source/guild-hats.png';im=Image.open(src).convert('RGBA');a=np.array(im)
l,n=ndimage.label(a[:,:,3]>=128,structure=np.ones((3,3)));cnt=np.bincount(l.ravel());cnt[0]=0
objects=[]
for j in np.argsort(cnt)[-10:]:
 assert cnt[j]>10000
 y,x=np.where(l==j);objects.append((int(x.min()),int(y.min()),int(x.max()+1),int(y.max()+1),int(j)))
objects.sort(key=lambda v:(v[1]+v[3])/2)
rows=[sorted(objects[:5],key=lambda v:(v[0]+v[2])/2),sorted(objects[5:],key=lambda v:(v[0]+v[2])/2)]
dirs=['down','se','right','ne','up'];centers=[0,-8,-12,8,0]
styles=[('dot-moss-ranger-cap','苔绿羽饰巡林帽'),('dot-moon-apothecary-cap','月纹亚麻药师帽')]
fit=json.loads((r/'fit.json').read_text()) if (r/'fit.json').exists() else {}
items=[];records=[];sheet=Image.new('RGBA',(2200,880))
for ri,(id,name) in enumerate(styles):
 atom={'slot':'hat','id':id,'name':name,'views':{}}
 for di,d in enumerate(dirs):
  x,y,X,Y,j=rows[ri][di];x=max(0,x-4);y=max(0,y-4);X=min(im.width,X+4);Y=min(im.height,Y+4)
  cut=a[y:Y,x:X].copy();keep=ndimage.binary_dilation(l[y:Y,x:X]==j,iterations=2)
  cut[:,:,3]=np.where(keep,cut[:,:,3],0);cut[cut[:,:,3]<8]=0
  raw=Image.fromarray(cut);bb=raw.getbbox();raw=raw.crop(bb);stem=id+'-'+d;raw.save(r/'atoms'/f'{stem}-raw.png')
  logical=min(80,max(raw.size)//4);lw,lh=[int(n*logical/max(raw.size)) for n in raw.size];assert 4*lw<=raw.width and 4*lh<=raw.height
  for den in [1,4]:raw.resize((den*lw,den*lh),Image.Resampling.LANCZOS).save(r/'atoms'/f'{stem}-{den}x.png')
  w=375 if ri==0 else 370;h=w*raw.height/raw.width;bottom=-185
  box=fit.get(id,{}).get(d,[round(centers[di]-w/2,4),round(bottom-h,4),w,round(h,4)])
  xx=di*440+4;yy=ri*440+4;assert raw.width<=432 and raw.height<=432;sheet.alpha_composite(raw,(xx,yy))
  atom['views'][d]={'head':{'box':box,'mode':'over','uv':[xx,yy,raw.width,raw.height]}}
  records.append({'id':id,'direction':d,'sourceRect':[x+bb[0],y+bb[1],x+bb[2],y+bb[3]],'sourceSize':list(raw.size),'logicalSize':[lw,lh],'raw':f'atoms/{stem}-raw.png','box':box})
 items.append(atom)
out=repo/'art-source/actor-parts/hats';sheet.save(out/'dot-guild-hats-throughput-v2.png',optimize=True);(out/'dot-guild-hats-throughput-v2.json').write_text(json.dumps(items,ensure_ascii=False,indent=2)+'\n')
(r/'source-provenance.json').write_text(json.dumps({'source':'source/guild-hats.png','sourceSHA256':hashlib.sha256(src.read_bytes()).hexdigest(),'sourceSize':list(im.size),'records':records},ensure_ascii=False,indent=2)+'\n')
print('2 hats, 10 genuinely different directional source cuts')
