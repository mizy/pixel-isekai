from pathlib import Path
from PIL import Image,ImageDraw
from scipy import ndimage
import numpy as np,hashlib,json
r=Path(__file__).parent;raw=r/'source/chest-parts.png';sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();a=np.array(Image.open(raw).convert('RGBA'))
l,_=ndimage.label(a[:,:,3]>=128);cnt=np.bincount(l.ravel());cnt[0]=0;comp=[]
for label in cnt.argsort()[-3:]:
 ys,xs=np.where(l==label);comp.append((float(xs.mean()),int(label)))
comp.sort()
# Mutually exclusive lid views, sharing one true fixed body.
# Hinge is the rear mouth axis y=80; closed lid overhangs the front lip.
defs=[('body',(200,152),(28,80)),('lid-closed',(206,90),(25,56)),('lid-open',(200,72),(28,11))]
rows={}
for (_,label),(name,size,origin) in zip(comp,defs):
 b=a.copy();m=ndimage.binary_dilation(l==label,iterations=2);b[~m]=0;b[:,:,3][b[:,:,3]>=246]=255;b[b[:,:,3]<8]=0
 if name=='lid-closed':
  # Source generated a duplicate green catch on the closed lid. Retain its
  # authentic metal/gold clasp only; the identical lower green lock belongs
  # to fixed body and remains visible through this physically necessary seam.
  yy,xx=np.mgrid[:a.shape[0],:a.shape[1]]
  cut=(xx>=1032)&(xx<=1140)&(yy>=492)&~((xx>=1069)&(xx<=1102)&(yy<=531))
  b[cut]=0
 z=Image.fromarray(b);box=z.getbbox();crop=z.crop(box);im=Image.new('RGBA',(256,256));im.alpha_composite(crop.resize(size,Image.Resampling.LANCZOS),origin)
 if name=='lid-closed':
  # Align the existing gold clasp into the body's visible lower jade notch.
  # The exact original gold strip is restyled by position/scale only, not an
  # additional semantic lock or a program-painted substitute.
  gold=Image.fromarray(a).crop((1071,470,1101,530));gold=gold.resize((11,22),Image.Resampling.LANCZOS);im.alpha_composite(gold,(122,137))
 im.save(r/'parts'/f'{name}-4x.png');im.resize((64,64),Image.Resampling.BOX).save(r/'parts'/f'{name}-1x.png')
 rows[name]=dict(sourceCrop=box,size4x=size,origin4x=origin,sha4x=sha(r/'parts'/f'{name}-4x.png'),sha1x=sha(r/'parts'/f'{name}-1x.png'))
for d in (1,4):
 body=Image.open(r/'parts'/f'body-{d}x.png');lids={s:Image.open(r/'parts'/f'lid-{s}-{d}x.png') for s in ['open','closed']}
 for s in lids:
  c=Image.new('RGBA',body.size);c.alpha_composite(lids[s] if s=='open' else body);c.alpha_composite(body if s=='open' else lids[s]);c.save(r/'preview'/f'{s}-{d}x.png')
(r/'source-manifest.json').write_text(json.dumps(dict(source=str(raw.relative_to(r.parent.parent.parent)),sourceSha256=sha(raw),scope='actual source three isolated art islands; duplicate closed-lid jade catch masked, actual original gold clasp repositioned, original fixed body lock preserved in both states',rows=rows,hingeLogical=[32,20],originalHistorical='dot-dungeon-fixtures-v2/jade-chest-4x.png'),indent=2)+'\n')
