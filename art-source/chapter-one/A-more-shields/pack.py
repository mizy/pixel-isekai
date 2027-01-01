"""Pack five-view rigid shield parts from transparent hand-painted source sheets.
Preserve source ratios and the authored grip position. 1x/4x share logical coordinates."""
from pathlib import Path
import json,hashlib
from PIL import Image
import numpy as np
from scipy import ndimage
root=Path(__file__).resolve().parent
views=['face','reverse','side','frontAngle','backAngle','ornament']
# Grip coordinates per generated source cell, reviewed against actual visible rear strap/profile.
# Front-view grip is the projected rear grip; no gameplay dimensions are changed.
specs={
 'iron-buckler':(34,[(255,241),(254,241),(193,242),(278,245),(267,247)]),
 'oath-kite':(44,[(287,216),(256,217),(222,218),(280,216),(249,218)]),
 'prism-ward':(40,[(288,246),(256,247),(201,246),(283,244),(254,247)]),
 'sun-pavise':(44,[(284,233),(258,235),(283,232),(279,232),(249,235)])
}
receipt={}
for name,(height,grips) in specs.items():
 source=Image.open(root/'source'/f'{name}.png').convert('RGBA')
 assert source.size==(1536,1024)
 folder=root/name;folder.mkdir(exist_ok=True)
 cells=[];rep={}
 for i,v in enumerate(views):
  x,y=i%3,i//3;a=np.array(source.crop((x*512,y*512,x*512+512,y*512+512)))
  opaque=a[:,:,3]>=125;label,count=ndimage.label(opaque);sizes=np.bincount(label.ravel());sizes[0]=0
  keep=sizes[label]>=max(sizes.max()*.012,16)
  support=ndimage.binary_dilation(keep,iterations=2);a[:,:,3]=np.where(support,a[:,:,3],0)
  a[a[:,:,3]<24]=0;a[a[:,:,3]==0,:3]=0
  im=Image.fromarray(a);box=im.getchannel('A').point(lambda n:255 if n>=70 else 0).getbbox();assert box and box[0]>0 and box[1]>0 and box[2]<512 and box[3]<512,(name,v,box)
  if i==5:
   crop=im.crop(box);f=folder/'ornament.png';crop.save(f);rep[v]={'size':crop.size,'sourceCell':i,'standalone':True,'note':'optional standalone accent/inventory variant; do not claim baked face emblem can be removed'}
   continue
  grip=grips[i]
  # Sun side source faces opposite the original game's right-view projection.
  if name=='sun-pavise' and v=='side':
   im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT);box=(512-box[2],box[1],512-box[0],box[3]);grip=(512-grip[0],grip[1])
  assert box[0]<=grip[0]<=box[2] and box[1]<=grip[1]<=box[3],(name,v,box,grip)
  crop=im.crop(box);w,h=crop.size;s=height/h
  logical=(w*s,height)
  cells.append((v,crop,grip,box,s,logical))
  rep[v]={'sourceCell':i,'crop':box,'sourceGrip':grip,'logicalSize':[round(logical[0],2),height],'logicalPivot':[32,32],'flipSource':name=='sun-pavise' and v=='side'}
 for density in (1,4):
  atlas=Image.new('RGBA',(64*density*5,64*density));config={}
  for i,(v,crop,grip,box,s,logical) in enumerate(cells):
   w=max(1,round(logical[0]*density));h=height*density;fitted=crop.resize((w,h),Image.Resampling.LANCZOS)
   px=round((grip[0]-box[0])*s*density);py=round((grip[1]-box[1])*s*density)
   offset=(32*density-px,32*density-py)
   assert offset[0]>0 and offset[1]>0 and offset[0]+w<64*density and offset[1]+h<64*density,(name,v,density,offset,w,h)
   atlas.paste(fitted,(i*64*density+offset[0],offset[1]))
   config[v]={'x':i*64*density,'y':0,'width':64*density,'height':64*density,'pivotX':32*density,'pivotY':32*density,'density':density}
  f=folder/f'shield-{density}x.png';atlas.save(f)
  (folder/f'shield-{density}x.json').write_text(json.dumps(config,indent=2)+'\n')
  if density==4:
   face=atlas.crop((0,0,64*density,64*density));icon=face.getbbox();pic=face.crop(icon);pic.thumbnail((58,58),Image.Resampling.LANCZOS)
   out=Image.new('RGBA',(64,64));out.paste(pic,((64-pic.width)//2,(64-pic.height)//2));out.save(folder/'icon.png')
 receipt[name]={'sourceSha256':hashlib.sha256((root/'source'/f'{name}.png').read_bytes()).hexdigest(),'views':rep,'logicalHeight':height,'density':[1,4]}
(root/'pack-report.json').write_text(json.dumps(receipt,indent=2)+'\n')
print('Packed',len(receipt),'distinct shields with five views each, 1x and 4x, plus four optional ornament parts')
