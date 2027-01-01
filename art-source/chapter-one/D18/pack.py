from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np
from hashlib import sha256
import json
root=Path(__file__).resolve().parent;src=root/'source/vann-sheet-original.png';a=np.array(Image.open(src).convert('RGBA'))
labels,n=ndimage.label(a[:,:,3]>=130)
components=[]
for i,sl in enumerate(ndimage.find_objects(labels),1):
 if sl is None:continue
 size=(labels[sl]==i).sum()
 if size>5000:components.append((i,sl,int(size)))
assert len(components)==9
# original sheet component order explicitly mapped from actual canvas boxes.
names=[('head-down',1,(52,36)),('head-se',2,(52,36)),('head-right',3,(51,36)),('head-ne',5,(51,36)),('head-up',4,(49,35)),('torso-down',6,(27,29)),('torso-right',9,(27,29)),('torso-up',8,(31,29)),('map',10,(28,19))]
by={i:(sl,size) for i,sl,size in components}
meta={};original={}
for name,i,size in names:
 sl,pixels=by[i];mask=ndimage.binary_dilation(labels==i,iterations=2);rgba=a.copy();rgba[:,:,3]=np.where(mask,rgba[:,:,3],0)
 # Clean detached vivid red/green fringe from the generation, without changing authored object pixels.
 r,g,b=rgba[:,:,:3].transpose(2,0,1).astype(int)
 fringe=(r>180)&(g<32)&(b<40);rgba[fringe,3]=0;rgba[rgba[:,:,3]==0,:3]=0
 yy,xx=np.where(mask);box=(int(xx.min()),int(yy.min()),int(xx.max()+1),int(yy.max()+1))
 im=Image.fromarray(rgba).crop(box);original[name]=im
 if name=='torso-down':im=im.crop((int(im.width*.09),0,int(im.width*.91),im.height))
 if name=='torso-up':im=im.crop((int(im.width*.06),0,int(im.width*.94),im.height))
 if name=='torso-right':im=im.crop((0,0,int(im.width*.94),im.height))
 if name.startswith('head'):pivot=(.50,.96)
 elif name.startswith('torso'):pivot=(.50,.87)
 else:pivot=(.50,.50)
 cv=Image.new('RGBA',(size[0]+4,size[1]+4));cv.alpha_composite(im.resize(size,Image.Resampling.BOX),(2,2));cv.save(root/'source'/('vann-'+name+'.png'))
 meta['vann-'+name]={'source':src.name,'sourceSha256':sha256(src.read_bytes()).hexdigest(),'originalComponentBounds':box,'opaqueArea':pixels,'size':cv.size,'pivot':[2+size[0]*pivot[0],2+size[1]*pivot[1]]}
# A transparent portrait directly from the same authored head/torso, identical identity.
head=original['head-down'];torso=original['torso-down'];head.thumbnail((395,310),Image.Resampling.LANCZOS);torso.thumbnail((300,235),Image.Resampling.LANCZOS)
portrait=Image.new('RGBA',(512,512));portrait.alpha_composite(torso,((512-torso.width)//2,270));portrait.alpha_composite(head,((512-head.width)//2,12));portrait.save(root/'source/vann-portrait.png')
(root/'parts-receipt.json').write_text(json.dumps(meta,indent=2)+'\n')
print('9 original parts and transparent portrait')
