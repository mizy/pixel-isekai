"""Independent original decorative fantasy focus sprites and exact shared game texture anchors."""
from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np,json,hashlib,math
r=Path(__file__).parent;source=r/'source/sheet.png';a=Image.open(source).convert('RGBA');spec=json.loads((r/'source/selection.json').read_text())
items=[];sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
for s in spec:
 rect=s['rect'];cell=a.crop(rect);raw=np.array(cell);alpha=raw[:,:,3].astype(float)
 # Real delivered atlas alpha has a weak white/grey matte. Keep high-alpha connected art and remove backdrop.
 labs,_=ndimage.label(alpha>=237,np.ones((3,3)));cnt=np.bincount(labs.ravel());cnt[0]=0
 core=cnt[labs]>=max(12,cnt.max()*.0018);support=ndimage.binary_dilation(core,iterations=2)
 cleaned=np.where(support,np.clip((alpha-215)/27,0,1)*255,0).astype(np.uint8);cleaned[core&(alpha>=242)]=255
 raw[:,:,3]=cleaned;raw[cleaned<8]=0;clean=Image.fromarray(raw);box=clean.getbbox();assert box
 id=s['id'];p=r/'parts'/id;p.mkdir(exist_ok=True);original=clean.crop(box);original.save(p/'raw.png')
 # Two-point similarity alignment from visually measured features on the original cell, not physical dimensions.
 P=np.array(s['p0'],float)-np.array(rect[:2]);Q=np.array(s['p1'],float)-np.array(rect[:2])
 isTop=s['role']=='crown';A=np.array([32,10] if isTop else [32,22],float);B=np.array([32,22] if isTop else [32,40],float)
 pv=Q-P;av=B-A;scale=np.linalg.norm(pv)/np.linalg.norm(av);ang=math.atan2(pv[1],pv[0])-math.atan2(av[1],av[0]);rot=np.array([[math.cos(ang),-math.sin(ang)],[math.sin(ang),math.cos(ang)]])*scale
 # AAC: normalize directly from source at true 16x density, then resample smaller
 # source-derived layers with area-aware Lanczos; never enlarge lower-density pixels.
 assert scale>=16,(id,scale,'source insufficient for true 16x')
 M=rot/16;offset=P-M@(A*16)
 master=clean.transform((1024,1024),Image.Transform.AFFINE,(M[0,0],M[0,1],offset[0],M[1,0],M[1,1],offset[1]),Image.Resampling.BICUBIC)
 for d in (1,4,8,16):
  out=master if d==16 else master.resize((64*d,64*d),Image.Resampling.LANCZOS)
  bb=out.getchannel('A').point(lambda x:255 if x>12 else 0).getbbox();assert bb and min(bb[0],bb[1],64*d-bb[2],64*d-bb[3])>d,(id,bb)
  out.save(p/f'art-{d}x.png')
 items.append(dict(id=id,name=s['name'],role=s['role'],source='source/sheet.png',sourceSha256=sha(source),sourceRect=rect,sourceCrop=list(box),sourceSize=list(original.size),sourceVisualPoints=[s['p0'],s['p1']],sourcePixelsPerLogicalPixel=scale,logicalCanvas=[64,64],visualSocket=[32,22],gripAnchor=[32,40],density=[1,4,8,16],raw=str((p/'raw.png').relative_to(r)),art={str(d):str((p/f'art-{d}x.png').relative_to(r)) for d in (1,4,8,16)}))
crowns=[x for x in items if x['role']=='crown'];shafts=[x for x in items if x['role']=='shaft'];combinations=[];assembly=[]
for d in (1,4,8,16):
 n=64*d;atlas=Image.new('RGBA',(2*n,2*n))
 for y,top in enumerate(crowns):
  for x,bottom in enumerate(shafts):
   c=Image.open(r/top['art'][str(d)]).convert('RGBA');s=Image.open(r/bottom['art'][str(d)]).convert('RGBA')
   overlap=int(((np.array(c)[:,:,3]>35)&(np.array(s)[:,:,3]>35)).sum());assert overlap>0,(top['id'],bottom['id'],d,'gap')
   s.alpha_composite(c);atlas.alpha_composite(s,(x*n,y*n))
   combinations.append(dict(crown=top['id'],shaft=bottom['id'],density=d,overlap=overlap,sha=hashlib.sha256(s.tobytes()).hexdigest()))
   if d==4:
    key=f'c{y}-s{x}';image=r/'factory-art'/f'{key}.png';s.save(image);cfg=r/'factory-art'/f'{key}.json';cfg.write_text(json.dumps(dict(rect=[0,0,256,256,128,160],density=4,tipLength=120),indent=2)+'\n')
    assembly.append(dict(id=key,crown=top['id'],shaft=bottom['id'],image=str(image.relative_to(r)),config=str(cfg.relative_to(r))))
 assert len({q['sha'] for q in combinations if q['density']==d})==4
 atlas.save(r/f'combinations-{d}x.png')
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='4 independent original decorative fantasy focus sprites; not runtime registration',items=items,combinations=combinations,assembly=assembly,logicalCanvas=[64,64],gripAnchor=[32,40],visualSocket=[32,22],visualTipLength=30),ensure_ascii=False,indent=2)+'\n')
print('4 decorative assets, 4 different visual combinations at each actual source density')
