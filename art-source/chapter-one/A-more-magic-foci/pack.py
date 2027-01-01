"""Pack truly independent crown and shaft into a shared 64px space.
Each piece uses one common socket (32,22), grip (32,40), tip y10.
Charm is independent additional ornament, not a claim about removing painted decoration."""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy import ndimage
import json,hashlib
root=Path(__file__).parent
ids=['bloom-scepter','moon-focus','solar-lantern','amethyst-spiral']
report={}
def isolate(im):
 a=np.array(im);mask=a[:,:,3]>=130;labels,n=ndimage.label(mask);sizes=np.bincount(labels.ravel());sizes[0]=0
 support=ndimage.binary_dilation(sizes[labels]>=max(sizes.max()*.006,8),iterations=2)
 a[:,:,3]=np.where(support,a[:,:,3],0);a[a[:,:,3]<24]=0;a[a[:,:,3]==0,:3]=0
 r=Image.fromarray(a);bbox=r.getchannel('A').point(lambda n:255 if n>=45 else 0).getbbox()
 assert bbox and bbox[0]>0 and bbox[1]>0 and bbox[2]<im.width and bbox[3]<im.height,bbox
 return r.crop(bbox),bbox
crownSockets={'bloom-scepter':(.50,.98),'moon-focus':(.43,.99),'solar-lantern':(.48,.835),'amethyst-spiral':(.49,.955)}
shaftGrips={'bloom-scepter':.77,'moon-focus':.75,'solar-lantern':.68,'amethyst-spiral':.59}
def fit(im,h,anchor_bottom,d,id):
 if anchor_bottom: h=13/crownSockets[id][1]
 else: h=19/shaftGrips[id]
 w=max(2,round(im.width/im.height*h*d));h=round(h*d)
 p=im.resize((w,h),Image.Resampling.LANCZOS)
 # Find actual socket at the bottom of crown or top of shaft, not whole silhouette center.
 alpha=np.array(p.getchannel('A'));rows=alpha[-max(1,round(2*d)):] if anchor_bottom else alpha[:max(1,round(2*d))]
 x=np.where(rows>=70)[1];assert len(x)>0
 socket=round(w*crownSockets[id][0]) if anchor_bottom else round(float(np.median(x)))
 c=Image.new('RGBA',(64*d,64*d));offset=(32*d-socket,10*d if anchor_bottom else 21*d)
 assert offset[0]>=0 and offset[0]+w<=c.width and offset[1]>=0 and offset[1]+h<=c.height
 c.alpha_composite(p,offset);return c,{'offset':offset,'size':[w,h],'pegX':socket}
for id in ids:
 p=root/'source'/f'{id}.png';im=Image.open(p).convert('RGBA')
 a=np.array(im)[:,:,3];assert (a==0).mean()>.55,(id,'background not truly transparent')
 W,H=im.size;cells={};meta={}
 for i,key in [(1,'crown'),(2,'shaft'),(3,'charm')]:
  x,y=i%2,i//2;split=round(H*.46) if id=='moon-focus' else H//2;cell=im.crop((x*W//2,split if y else 0,(x+1)*W//2,H if y else split))
  crop,box=isolate(cell);cells[key]=crop;meta[key]={'cell':i,'bbox':box,'sourceSize':crop.size}
 out=root/id;out.mkdir(exist_ok=True)
 cells['charm'].save(out/'charm.png')
 for d in (1,4):
  crown,cm=fit(cells['crown'],13,True,d,id);shaft,sm=fit(cells['shaft'],33,False,d,id)
  crown.save(out/f'crown-{d}x.png');shaft.save(out/f'shaft-{d}x.png')
  combined=shaft.copy();combined.alpha_composite(crown);combined.save(out/f'assembled-{d}x.png')
  config={'x':0,'y':0,'width':64*d,'height':64*d,'pivotX':32*d,'pivotY':40*d,'tipLength':30*d,'density':d,'socket':[32*d,22*d]}
  (out/f'assembled-{d}x.json').write_text(json.dumps(config,indent=2)+'\n')
  meta[str(d)]={'crown':cm,'shaft':sm,'config':config}
  if d==4:
   icon=combined.crop(combined.getbbox());icon.thumbnail((60,60),Image.Resampling.LANCZOS)
   c=Image.new('RGBA',(64,64));c.alpha_composite(icon,((64-icon.width)//2,(64-icon.height)//2));c.save(out/'icon.png')
 report[id]={'sourceSha256':hashlib.sha256(p.read_bytes()).hexdigest(),'parts':meta}
for d in (1,4):
 s=64*d;c=Image.new('RGBA',(s*4,s*4))
 for r,cr in enumerate(ids):
  for col,sh in enumerate(ids):
   shaft=Image.open(root/sh/f'shaft-{d}x.png');crown=Image.open(root/cr/f'crown-{d}x.png')
   assert ((np.array(shaft)[:,:,3]>60)&(np.array(crown)[:,:,3]>60)).any(),(cr,sh,d,'socket gap')
   shaft.alpha_composite(crown);c.alpha_composite(shaft,(col*s,r*s))
 c.save(root/f'combinations-{d}x.png')
(root/'pack-report.json').write_text(json.dumps(report,indent=2)+'\n')
print('4 independent crowns, 4 independent shafts, 4 charms; 16 combinations at both densities')
