"""Build interchangeable illustrated 2D sprite layers, preserving painted RGB.
Coordinates are only atlas pixels for render alignment, not a physical design."""
from pathlib import Path
from PIL import Image
import numpy as np,json,math,hashlib
from scipy import ndimage
r=Path(__file__).parent
spec={
 'verdant-oath':{'split':[735,768],'tip':[872,26],'base':[875,741],'grip':[325,1109],'hiltScale':.035},
 'celestial-ruin':{'split':[686,735],'tip':[991,21],'base':[876,700],'grip':[325,1050],'hiltScale':.035},
}
def isolated(img):
 a=np.array(img);l,_=ndimage.label(a[:,:,3]>130);counts=np.bincount(l.ravel());counts[0]=0
 mask=ndimage.binary_dilation(l==counts.argmax(),iterations=3);a[:,:,3]=np.where(mask,a[:,:,3],0);a[a[:,:,3]<25]=0;a[a[:,:,3]==0,:3]=0;return Image.fromarray(a)
def full_cell(im,box):
 p=Image.new('RGBA',im.size);p.paste(isolated(im.crop(box)),(box[0],box[1]));return p
report={};ids=list(spec)
for id,s in spec.items():
 src=r/'source'/f'{id}.png';im=Image.open(src).convert('RGBA');W,H=im.size;assert (np.array(im)[:,:,3]==0).mean()>.65
 left,right=s['split'];blade=full_cell(im,(W//2,0,W,right));hilt=full_cell(im,(0,left,W//2,H));charm=isolated(im.crop((W//2,right,W,H)));charm=charm.crop(charm.getbbox())
 p=r/id;p.mkdir(exist_ok=True);charm.save(p/'charm.png')
 for d in [1,4]:
  tx,ty=s['tip'];bx,by=s['base'];ang=math.atan2(tx-bx,by-ty);scale=math.hypot(tx-bx,by-ty)/(24*d);c=math.cos(ang)*scale;q=math.sin(ang)*scale
  # Base at (32,34), tip (32,10). 2D cosmetic alignment only.
  ox,oy=32*d,34*d
  b=blade.transform((64*d,64*d),Image.Transform.AFFINE,(c,-q,bx-c*ox+q*oy,q,c,by-q*ox-c*oy),Image.Resampling.BICUBIC)
  gx,gy=s['grip'];z=1/(s['hiltScale']*d);hx,hy=32*d,38*d
  h=hilt.transform((64*d,64*d),Image.Transform.AFFINE,(z,0,gx-z*hx,0,z,gy-z*hy),Image.Resampling.BICUBIC)
  assert np.array(h)[hy,hx,3]>90,(id,'grip')
  assert np.array(b)[10*d:12*d,31*d:34*d,3].max()>60,(id,'tip')
  for key,layer in [('blade',b),('hilt',h)]:
   box=layer.getbbox();assert box and min(box[0],box[1],64*d-box[2],64*d-box[3])>0,(id,key,d,box)
   layer.save(p/f'{key}-{d}x.png')
  out=b.copy();out.alpha_composite(h);out.save(p/f'assembled-{d}x.png')
  config={'x':0,'y':0,'width':64*d,'height':64*d,'pivotX':32*d,'pivotY':38*d,'tipLength':28*d,'density':d}
  (p/f'assembled-{d}x.json').write_text(json.dumps(config,indent=2)+'\n')
  if d==4:
   icon=out.crop(out.getbbox()).rotate(-35,Image.Resampling.BICUBIC,expand=True);icon.thumbnail((60,60),Image.Resampling.LANCZOS);c=Image.new('RGBA',(64,64));c.alpha_composite(icon,((64-icon.width)//2,(64-icon.height)//2));c.save(p/'icon.png')
 report[id]={'sourceSha256':hashlib.sha256(src.read_bytes()).hexdigest(),'sourcePixelAnchors':s}
for d in [1,4]:
 c=Image.new('RGBA',(128*d,128*d))
 for row,b in enumerate(ids):
  for col,h in enumerate(ids):
   blade=Image.open(r/b/f'blade-{d}x.png');hilt=Image.open(r/h/f'hilt-{d}x.png');overlap=((np.array(blade)[:,:,3]>50)&(np.array(hilt)[:,:,3]>50)).sum();assert overlap>0,(b,h,d,'visual seam')
   blade.alpha_composite(hilt);c.alpha_composite(blade,(col*64*d,row*64*d))
 c.save(r/f'combinations-{d}x.png')
(r/'pack-report.json').write_text(json.dumps(report,indent=2)+'\n');print('two blades, two hilts, two accents; four distinct mixes')
