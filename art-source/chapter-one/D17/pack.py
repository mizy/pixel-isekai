from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np
from hashlib import sha256
import json,math
root=Path(__file__).resolve().parent;src=root/'source/tia-sheet-alpha.png';a=np.array(Image.open(src).convert('RGBA'))
assert a[:,:,3].min()==0
labels,n=ndimage.label(a[:,:,3]>=130);by={}
for i,sl in enumerate(ndimage.find_objects(labels),1):
 if sl is None:continue
 size=(labels[sl]==i).sum()
 if size>400:by[i]=(sl,int(size))
assert len(by)==10
names=[('head-down',3,(45,35)),('head-se',1,(44,35)),('head-right',2,(42,35)),('head-ne',12,(43,34)),('head-up',13,(43,34)),('torso-down',14,(26,28)),('torso-right',18,(20,28)),('torso-up',19,(26,28)),('rod',17,(10,72)),('float',20,(7,10))]
meta={};original={}
for name,i,size in names:
 sl,pixels=by[i];mask=ndimage.binary_dilation(labels==i,iterations=2);rgba=a.copy();rgba[:,:,3]=np.where(mask,rgba[:,:,3],0)
 r,g,b=rgba[:,:,:3].transpose(2,0,1).astype(int);rgba[(r>180)&(g<36)&(b<45),3]=0;rgba[rgba[:,:,3]==0,:3]=0
 yy,xx=np.where(mask);box=(int(xx.min()),int(yy.min()),int(xx.max()+1),int(yy.max()+1));im=Image.fromarray(rgba).crop(box)
 if name=='rod':
  z=np.array(im);R,G,B,A=z.transpose(2,0,1).astype(int);bad=(R>110)&(R>2*G)&(R>2*B)&(G<95)&(A>8);good=(A>60)&~bad
  if bad.any():
   _,ind=ndimage.distance_transform_edt(~good,return_indices=True);z[bad,:3]=z[ind[0][bad],ind[1][bad],:3];im=Image.fromarray(z)
 original[name]=im
 if name.startswith('torso'):
  if name=='torso-right':im=im.crop((int(im.width*.13),0,int(im.width*.92),im.height))
  else:im=im.crop((int(im.width*.13),0,int(im.width*.87),im.height))
 if name.startswith('head'):pivot=(.50,.94)
 elif name.startswith('torso'):pivot=(.50,.88)
 elif name=='float':pivot=(.50,.75)
 else:pivot=(0,0)
 if name=='rod':
  # measured actual narrow bamboo shaft grip and top eye point, not center of reel
  gy=1182;gx=float(np.median(np.where(labels[gy]==i)[0]));ymin=sl[0].start;ys,xs=np.where(labels==i);tipy=float(ymin);tipx=float(np.median(xs[ys<=ymin+4]));
  # fixed width/height crop exactly; rod remains tilted as source. Pivot and tip in packed pixels.
  gp=[2+(gx-box[0])*size[0]/(box[2]-box[0]),2+(gy-box[1])*size[1]/(box[3]-box[1])]
  tp=[2+(tipx-box[0])*size[0]/(box[2]-box[0]),2+(tipy-box[1])*size[1]/(box[3]-box[1])]
  extra={'sourceGrip':[gx,gy],'sourceTip':[tipx,tipy],'tipLocal':[tp[0]-gp[0],tp[1]-gp[1]],'reelLocal':[2+(1000-box[0])*size[0]/(box[2]-box[0])-gp[0],2+(1124-box[1])*size[1]/(box[3]-box[1])-gp[1]]}
 else:gp=[2+size[0]*pivot[0],2+size[1]*pivot[1]];extra={}
 cv=Image.new('RGBA',(size[0]+4,size[1]+4));cv.alpha_composite(im.resize(size,Image.Resampling.BOX),(2,2));cv.save(root/'source'/('tia-'+name+'.png'))
 meta['tia-'+name]={'source':src.name,'sourceSha256':sha256(src.read_bytes()).hexdigest(),'originalComponentBounds':box,'opaqueArea':pixels,'size':cv.size,'pivot':gp,**extra}
# The line uses a real light bamboo-fiber texel from the authored shaft.
rod=original['rod'];ra=np.array(rod);candidate=ra[(ra[:,:,3]>200)&(ra[:,:,0]>155)&(ra[:,:,1]>105)]
color=tuple(map(int,candidate[np.argmax(candidate[:,:3].sum(axis=1))]));fiber=Image.new('RGBA',(3,4));fiber.putpixel((1,1),color);fiber.putpixel((1,2),color);fiber.save(root/'source/tia-fiber.png')
meta['tia-fiber']={'source':'tia-rod actual highlight sampled from original rod','size':[3,4],'pivot':[1.5,1],'sourcePixelRGBA':color,'activeLength':2}
head=original['head-down'];torso=original['torso-down'];head.thumbnail((350,310),Image.Resampling.LANCZOS);torso.thumbnail((300,235),Image.Resampling.LANCZOS);portrait=Image.new('RGBA',(512,512));portrait.alpha_composite(torso,((512-torso.width)//2,269));portrait.alpha_composite(head,((512-head.width)//2,10));portrait.save(root/'source/tia-portrait.png')
(root/'parts-receipt.json').write_text(json.dumps(meta,indent=2)+'\n')
print('10 original components + real rod fiber and transparent portrait',meta['tia-rod'])
