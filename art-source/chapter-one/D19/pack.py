from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np
from hashlib import sha256
import json
root=Path(__file__).resolve().parent;s=root/'source';src=s/'hunter-sheet-original.png';a=np.array(Image.open(src).convert('RGBA'));labels,n=ndimage.label(a[:,:,3]>=130);by={}
for i,sl in enumerate(ndimage.find_objects(labels),1):
 if sl is None:continue
 sz=(labels[sl]==i).sum()
 if sz>5000:by[i]=(sl,int(sz))
assert len(by)==8
names=[('head-down',2,(43,35)),('head-se',4,(45,35)),('head-right',3,(43,35)),('head-ne',15,(43,36)),('head-up',16,(43,36)),('torso-down',17,(29,28)),('torso-right',23,(22,28)),('torso-up',24,(28,28))]
meta={};original={}
for name,i,size in names:
 sl,pixels=by[i];mask=ndimage.binary_dilation(labels==i,iterations=2);rgba=a.copy();rgba[:,:,3]=np.where(mask,rgba[:,:,3],0)
 r,g,b=rgba[:,:,:3].transpose(2,0,1).astype(int);rgba[(r>180)&(g<36)&(b<45),3]=0;rgba[rgba[:,:,3]==0,:3]=0
 yy,xx=np.where(mask);box=(int(xx.min()),int(yy.min()),int(xx.max()+1),int(yy.max()+1));im=Image.fromarray(rgba).crop(box);original[name]=im
 if name.startswith('torso'):
  if name=='torso-right':im=im.crop((0,0,int(im.width*.96),im.height))
  else:im=im.crop((int(im.width*.06),0,int(im.width*.95),im.height))
 pivot=(.5,.90 if name.startswith('head') else .87)
 cv=Image.new('RGBA',(size[0]+4,size[1]+4));cv.alpha_composite(im.resize(size,Image.Resampling.BOX),(2,2));cv.save(s/('hunter-'+name+'.png'))
 meta['hunter-'+name]={'source':src.name,'sourceSha256':sha256(src.read_bytes()).hexdigest(),'originalComponentBounds':box,'opaqueArea':pixels,'size':cv.size,'pivot':[2+size[0]*pivot[0],2+size[1]*pivot[1]]}
# Original actual existing forest trail footprint art, not a newly invented clue.
repo=root.parents[2];f=repo/'public/assets/ai/env/forest-life/mud-footprints.webp';im=Image.open(f).convert('RGBA');v=im.resize((24,26),Image.Resampling.BOX);cv=Image.new('RGBA',(28,30));cv.alpha_composite(v,(2,2));cv.save(s/'hunter-footprints.png')
# Root position is the center of a real visible footprint (source x30,y37).
pivot=[2+30*24/48,2+37*26/51];assert cv.getpixel((round(pivot[0]),round(pivot[1])))[3]>30
meta['hunter-footprints']={'source':str(f.relative_to(repo)),'sourceSha256':sha256(f.read_bytes()).hexdigest(),'size':cv.size,'pivot':pivot,'sourceContact':[30,37]}
head=original['head-down'];torso=original['torso-down'];head.thumbnail((345,300),Image.Resampling.LANCZOS);torso.thumbnail((305,240),Image.Resampling.LANCZOS);portrait=Image.new('RGBA',(512,512));portrait.alpha_composite(torso,((512-torso.width)//2,260));portrait.alpha_composite(head,((512-head.width)//2,12));portrait.save(s/'hunter-portrait.png')
(root/'parts-receipt.json').write_text(json.dumps(meta,indent=2)+'\n');print('eight original body parts + original forest footprint and portrait')
