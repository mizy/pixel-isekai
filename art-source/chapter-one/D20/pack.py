from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np
from hashlib import sha256
import json
root=Path(__file__).resolve().parent;s=root/'source';src=s/'scholar-sheet-original.png';a=np.array(Image.open(src).convert('RGBA'));labels,n=ndimage.label(a[:,:,3]>=130);by={}
for i,sl in enumerate(ndimage.find_objects(labels),1):
 if sl is None:continue
 sz=(labels[sl]==i).sum()
 if sz>700:by[i]=(sl,int(sz))
assert len(by)==10
names=[('head-down',1,(43,35)),('head-se',3,(44,35)),('head-right',2,(43,35)),('head-ne',4,(43,35)),('head-up',5,(43,35)),('torso-down',6,(27,29)),('torso-right',7,(21,29)),('torso-up',8,(27,29)),('book',9,(28,20)),('quill',10,(10,18))]
meta={};original={}
for name,i,size in names:
 sl,pixels=by[i];mask=ndimage.binary_dilation(labels==i,iterations=2);rgba=a.copy();rgba[:,:,3]=np.where(mask,rgba[:,:,3],0)
 r,g,b=rgba[:,:,:3].transpose(2,0,1).astype(int);rgba[(r>180)&(g<36)&(b<45),3]=0;rgba[rgba[:,:,3]==0,:3]=0
 yy,xx=np.where(mask);box=(int(xx.min()),int(yy.min()),int(xx.max()+1),int(yy.max()+1));im=Image.fromarray(rgba).crop(box);original[name]=im
 if name.startswith('torso'):
  if name=='torso-right':im=im.crop((int(im.width*.05),0,int(im.width*.95),im.height))
  else:im=im.crop((int(im.width*.09),0,int(im.width*.91),im.height))
 pivot=(.5,.93 if name.startswith('head') else .87) if name.startswith(('head','torso')) else (.50,.50)
 gp=[2+size[0]*pivot[0],2+size[1]*pivot[1]];extra={}
 if name=='quill':
  gy=1037;gx=float(np.median(np.where(labels[gy]==i)[0]));ys,xs=np.where(labels==i);ty=float(ys.max());tx=float(np.median(xs[ys>=ty-3]));gp=[2+(gx-box[0])*size[0]/(box[2]-box[0]),2+(gy-box[1])*size[1]/(box[3]-box[1])]
  tip=[2+(tx-box[0])*size[0]/(box[2]-box[0]),2+(ty-box[1])*size[1]/(box[3]-box[1])]
  extra={'sourceGrip':[gx,gy],'sourceNib':[tx,ty],'tipLocal':[tip[0]-gp[0],tip[1]-gp[1]]}
 cv=Image.new('RGBA',(size[0]+4,size[1]+4));cv.alpha_composite(im.resize(size,Image.Resampling.BOX),(2,2));cv.save(s/('scholar-'+name+'.png'))
 meta['scholar-'+name]={'source':src.name,'sourceSha256':sha256(src.read_bytes()).hexdigest(),'originalComponentBounds':box,'opaqueArea':pixels,'size':cv.size,'pivot':gp,**extra}
repo=root.parents[2];f=repo/'public/assets/ai/env/ruin-life/inscription-shard.webp';im=Image.open(f).convert('RGBA');v=im.resize((24,15),Image.Resampling.BOX);cv=Image.new('RGBA',(28,19));cv.alpha_composite(v,(2,2));cv.save(s/'scholar-shard.png');pivot=[2+27*.5,2+15*.5];assert cv.getpixel((round(pivot[0]),round(pivot[1])))[3]>100
meta['scholar-shard']={'source':str(f.relative_to(repo)),'sourceSha256':sha256(f.read_bytes()).hexdigest(),'size':cv.size,'pivot':pivot,'sourceContact':[27,15]}
head=original['head-down'];torso=original['torso-down'];head.thumbnail((350,310),Image.Resampling.LANCZOS);torso.thumbnail((300,235),Image.Resampling.LANCZOS);portrait=Image.new('RGBA',(512,512));portrait.alpha_composite(torso,((512-torso.width)//2,265));portrait.alpha_composite(head,((512-head.width)//2,10));portrait.save(s/'scholar-portrait.png')
(root/'parts-receipt.json').write_text(json.dumps(meta,indent=2)+'\n');print('10 original parts + original inscription shard, nib',meta['scholar-quill'])
