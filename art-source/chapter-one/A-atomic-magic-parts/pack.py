"""Independent magical sprite ornaments and shafts at common cosmetic game anchor.
Raw transparent crop preserved. 1/4/8x produced directly from original, no upscaling."""
from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np,json,hashlib
r=Path(__file__).parent
names={'crowns':['pearl-shell','floating-tome','frost-bloom','ember-onyx'],'shafts':['tide-driftwood','brass-burgundy','glacier-handle','nightwood-vines']}
# To be visually verified against the generated original painted grips.
grip={'tide-driftwood':.62,'brass-burgundy':.62,'glacier-handle':.60,'nightwood-vines':.60}
out=[];lookup={}
def extract(c):
 a=np.array(c); lab,_=ndimage.label(a[:,:,3]>130);sz=np.bincount(lab.ravel());sz[0]=0;keep=ndimage.binary_dilation(sz[lab]>=max(8,sz.max()*.007),iterations=2)
 a[:,:,3]=np.where(keep,a[:,:,3],0);a[a[:,:,3]<24]=0;a[a[:,:,3]==0,:3]=0;i=Image.fromarray(a);bb=i.getbbox();assert bb and min(bb[0],bb[1],c.width-bb[2],c.height-bb[3])>0,bb
 return i.crop(bb),bb
for sheet,ids in names.items():
 p=r/'source'/f'{sheet}.png';im=Image.open(p).convert('RGBA');W,H=im.size;assert (np.array(im)[:,:,3]==0).mean()>.15
 for i,id in enumerate(ids):
  x,y=i%2,i//2;split=590 if sheet=='crowns' else H//2;c=im.crop((x*W//2,split if y else 0,(x+1)*W//2,H if y else split));crop,bb=extract(c)
  folder=r/id;folder.mkdir(exist_ok=True);crop.save(folder/'raw.png');lookup[id]={}
  isCrown=sheet=='crowns';role='crown' if isCrown else 'shaft'
  for d in (1,4,8):
   if isCrown:h=round(13*d)
   else:h=round(19*d/grip[id])
   w=max(1,round(crop.width*h/crop.height));assert w<=crop.width and h<=crop.height,(id,d,'fake upscale',crop.size,w,h)
   pimg=crop.resize((w,h),Image.Resampling.LANCZOS);a=np.array(pimg)[:,:,3];near=a[-max(1,round(2*d)):] if isCrown else a[:max(1,round(2*d))]
   xs=np.where(near>=70)[1];assert len(xs)>0,(id,d)
   pivot=round(float(np.median(xs)));offset=(32*d-pivot,(23*d-h) if isCrown else 21*d)
   canvas=Image.new('RGBA',(64*d,64*d));assert offset[0]>=0 and offset[1]>=0 and offset[0]+w<canvas.width and offset[1]+h<canvas.height,(id,offset,w,h)
   canvas.alpha_composite(pimg,offset);filename=folder/f'{role}-{d}x.png';canvas.save(filename);lookup[id][d]=canvas
  out.append({'id':id,'role':role,'source':str(p.relative_to(r)),'sourceCell':i,'sourceCrop':bb,'sourceSize':list(crop.size),'sourceSha256':hashlib.sha256(p.read_bytes()).hexdigest(),'raw':id+'/raw.png','density':[1,4,8],'socket':[32,22],'handPivot':[32,40],'logicalTipLength':30,'renderCanvas':[64,64],'files':{f'{d}x':id+f'/{role}-{d}x.png' for d in (1,4,8)}})
# Full 4×4 brand-new cross combinations, actual independent sprites.
for d in (1,4,8):
 size=64*d;atlas=Image.new('RGBA',(size*4,size*4))
 for y,crown in enumerate(names['crowns']):
  for x,shaft in enumerate(names['shafts']):
   a=lookup[crown][d];b=lookup[shaft][d].copy()
   overlap=((np.array(a)[:,:,3]>60)&(np.array(b)[:,:,3]>60)).sum();assert overlap>0,(crown,shaft,d,'visual gap')
   b.alpha_composite(a);atlas.alpha_composite(b,(x*size,y*size))
 atlas.save(r/f'combinations-{d}x.png')
(r/'asset-manifest.json').write_text(json.dumps({'scope':'8 independent artwork atoms; 16 combinations not counted separately','basis':'Existing A-more-magic-foci shared 64x64 cosmetic slot and nearHand starStaff bone','items':out,'runtimeIntegrated':False},indent=2)+'\n')
# Prove compatibility with previous independently authored crowns and shafts
# using the exact same shared normalized canvas/pivots.
old=r.parent/'A-more-magic-foci';old_ids=['bloom-scepter','moon-focus','solar-lantern','amethyst-spiral']
crowns=names['crowns']+old_ids;shafts=names['shafts']+old_ids
cross={}
for d in (1,4):
 n=64*d;atlas=Image.new('RGBA',(n*8,n*8));valid=[]
 def layer(id,role):
  return Image.open((r if id in lookup else old)/id/f'{role}-{d}x.png').convert('RGBA')
 for y,c in enumerate(crowns):
  for x,s in enumerate(shafts):
   a=layer(c,'crown');b=layer(s,'shaft');overlap=((np.array(a)[:,:,3]>60)&(np.array(b)[:,:,3]>60)).sum()
   assert overlap>0,(c,s,d,'cross visual gap');b.alpha_composite(a);atlas.alpha_composite(b,(x*n,y*n));valid.append({'crown':c,'shaft':s,'overlapPixels':int(overlap)})
 atlas.save(r/f'cross-combinations-{d}x.png');cross[str(d)]=valid
(r/'cross-report.json').write_text(json.dumps({'crowns':crowns,'shafts':shafts,'density':cross},indent=2)+'\n')
