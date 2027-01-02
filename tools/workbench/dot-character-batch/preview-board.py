from PIL import Image,ImageDraw
from pathlib import Path
import json
import sys
d=Path(sys.argv[1]).resolve();m=json.loads((d/'assembly-completed.json').read_text());names=['face','hair','hat','neck','coat','sleeve0','sleeve1','hand0','hand1','skirt','leg0','leg1','boot0','boot1'];views=['down','se','right','ne','up']
w=300;h=180;o=Image.new('RGBA',(1500,50+len(names)*h),'#213548');g=ImageDraw.Draw(o)
for i,v in enumerate(views):g.text((i*w+10,15),v,fill='white')
for j,k in enumerate(names):
 for i,v in enumerate(views):
  p=d/'parts'/v/(k+'.png')
  if not p.exists():continue
  im=Image.open(p).convert('RGBA');im.thumbnail((w-22,h-25));o.alpha_composite(im,(i*w+(w-im.width)//2,50+j*h+15));g.text((i*w+5,50+j*h),k,fill='white')
o.save(d/'preview/completed-parts.png')
a=Image.open(d/'standing/concept.png').convert('RGB');b=Image.open(d/'standing/semantic.png').convert('RGB');c=Image.open(d/'preview/reassembled.png').convert('RGB');w,h=a.size;c=c.crop((0,h,w,2*h))
w,h=a.size;o=Image.new('RGB',(w,3*(h+44)),'#182c3e');g=ImageDraw.Draw(o)
for i,(im,title) in enumerate([(a,'01 Original / five true views'),(b,'02 Semantic zoning template'),(c,'03 Reassembled completed independent parts')]):
 y=i*(h+44);g.text((20,y+15),title,fill='white');o.paste(im,(0,y+44))
o.save(d/'preview/original-zone-reassembled.png')
