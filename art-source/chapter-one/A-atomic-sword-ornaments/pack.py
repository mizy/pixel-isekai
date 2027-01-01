"""Visual-only fantasy sprite compositing; all anchor values are shared game texture pixels,
not physical dimensions or real-world engineering."""
from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np,json,math,hashlib
r=Path(__file__).parent;old=r.parent/'A-more-modular-swords'
im=Image.open(r/'source/sheet.png').convert('RGBA');W,H=im.size
assert np.mean(np.array(im)[:,:,3]==0)>.16
# The actual source-cell rectangles and optical locations are measured after generation.
# Layout values are normalized texture coordinates, not physical device measurements.
spec=json.loads((r/'source/selection.json').read_text())
items=[]
for s in spec:
 rect=s['rect'];cell=im.crop(rect);a=np.array(cell);lab,_=ndimage.label(a[:,:,3]>125);counts=np.bincount(lab.ravel());counts[0]=0
 support=ndimage.binary_dilation(counts[lab]>=max(20,counts.max()*.004),iterations=3)
 a[:,:,3]=np.where(support,a[:,:,3],0);a[a[:,:,3]<12]=0;a[a[:,:,3]==0,:3]=0
 clean=Image.fromarray(a);box=clean.getbbox();assert box and min(box[0],box[1],cell.width-box[2],cell.height-box[3])>=0
 raw=clean.crop(box);id=s['id'];p=r/'parts'/id;p.mkdir(exist_ok=True);raw.save(p/'raw.png')
 # use source coordinate anchor pairs in the original cell, not crop-relative guess.
 role=s['role'];P=np.array(s['p0'],float)-np.array(rect[:2]);Q=np.array(s['p1'],float)-np.array(rect[:2])
 if role=='blade':A=np.array([32,10],float);B=np.array([32,34],float)
 else:A=np.array([32,34],float);B=np.array([32,38],float)
 # Two-point similarity transformation for correct orientation, same shared visual position
 # without stretching or reconstructing detail.
 pv=Q-P;av=B-A;scale=np.linalg.norm(pv)/np.linalg.norm(av);ang=math.atan2(pv[1],pv[0])-math.atan2(av[1],av[0]);c=math.cos(ang);u=math.sin(ang)
 R=np.array([[c,-u],[u,c]])*scale
 for d in [1,4,8,16]:
  # All densities directly resample the same source pixels; no enlargement from lower density.
  assert scale>=d,(id,scale,d,'source insufficient for genuine density')
  M=R/d;offset=P-M@(A*d)
  out=clean.transform((64*d,64*d),Image.Transform.AFFINE,(M[0,0],M[0,1],offset[0],M[1,0],M[1,1],offset[1]),Image.Resampling.BICUBIC)
  alpha=np.array(out)[:,:,3];bb=out.getbbox();assert bb and min(bb[0],bb[1],64*d-bb[2],64*d-bb[3])>1*d,(id,bb)
  if role=='blade':assert alpha[9*d:13*d,30*d:34*d].max()>65 and alpha[32*d:35*d,30*d:34*d].max()>65,(id,'tip or seam')
  else:assert alpha[37*d:40*d,31*d:34*d].max()>75 and alpha[32*d:35*d,30*d:34*d].max()>75,(id,'grip or seam')
  out.save(p/f'art-{d}x.png')
 items.append(dict(id=id,name=s['name'],role=role,source='source/sheet.png',sourceSha256=hashlib.sha256((r/'source/sheet.png').read_bytes()).hexdigest(),sourceRect=rect,sourceCrop=list(box),sourceSize=list(raw.size),sourceVisualPoints=[s['p0'],s['p1']],sourcePixelsPerLogicalPixel=scale,logicalCanvas=[64,64],visualSocket=[32,34],gripAnchor=[32,38],density=[1,4,8,16],raw=str((p/'raw.png').relative_to(r)),art={str(d):str((p/f'art-{d}x.png').relative_to(r))for d in [1,4,8,16]}))
nb=[x['id'] for x in items if x['role']=='blade'];nh=[x['id'] for x in items if x['role']=='hilt'];assert len(nb)==len(nh)==2
legacy=['verdant-oath','celestial-ruin'];blades=nb+legacy;hilts=nh+legacy
def part(id,role,d):
 if id in legacy:
  assert d in (1,4)
  return Image.open(old/id/f'{role}-{d}x.png').convert('RGBA')
 return Image.open(r/'parts'/id/f'art-{d}x.png').convert('RGBA')
combinations=[];studio=[];labels={x['id']:x['name']for x in items}|{'verdant-oath':'叶晶（旧）','celestial-ruin':'月星（旧）'}
for d in [1,4,8,16]:
 bs,hs=(blades,hilts) if d<8 else (nb,nh);size=64*d;atlas=Image.new('RGBA',(len(hs)*size,len(bs)*size))
 hashes=set()
 for bi,b in enumerate(bs):
  for hi,h in enumerate(hs):
   blade=part(b,'blade',d);hilt=part(h,'hilt',d);ba=np.array(blade)[:,:,3];ha=np.array(hilt)[:,:,3];overlap=int(((ba>35)&(ha>35)).sum())
   assert overlap>0,(d,b,h,'gap')
   blade.alpha_composite(hilt);atlas.alpha_composite(blade,(hi*size,bi*size));hsh=hashlib.sha256(blade.tobytes()).hexdigest();hashes.add(hsh)
   combinations.append(dict(blade=b,hilt=h,density=d,overlap=overlap,sha=hsh,bodyBounds=list(blade.getchannel('A').point(lambda x:255 if x>32 else 0).getbbox())))
   if d==4 and (bi<2 and hi<2):
    key=f'b{bi}-h{hi}';image=r/'factory-art'/f'{key}.png';blade.save(image)
    cfg=r/'factory-art'/f'{key}.json';cfg.write_text(json.dumps(dict(rect=[0,0,256,256,128,152],density=4,tipLength=112),indent=2)+'\n')
    studio.append(dict(factory='weapon',target='dot-'+b,base='iron_sword',kind='weapon',version=key,name=labels[b]+' × '+labels[h]+' · 可复用视觉组合',image=str(image.relative_to(r)),file=str(cfg.relative_to(r))))
 assert len(hashes)==len(bs)*len(hs)
 atlas.save(r/f'combinations-{d}x.png')
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='4 independent fantasy 2D sprite atoms; no gameplay, real-world design or skill effects',items=items,blades=blades,hilts=hilts,labels=labels,combinations=combinations,logicalCanvas=[64,64],gripAnchor=[32,38],visualSocket=[32,34],visualTipLength=28),ensure_ascii=False,indent=2)+'\n')
(r/'studio.json').write_text(json.dumps(studio,ensure_ascii=False,indent=2)+'\n')
print('4 unique new atoms; 16 compatible artwork combinations, 4×/8×/16× direct source resampling')
