from pathlib import Path
from PIL import Image
import numpy as np
from scipy import ndimage
import json,hashlib
root=Path(__file__).resolve().parent
src=root/'source/original-wheat.webp'
a=np.array(Image.open(src).convert('RGB'))
assert a.shape==(192,576,3)
parts=root/'source/parts';parts.mkdir(exist_ok=True)
allparts=[];base=a.copy()
for i in range(4):
 row=a[i*48:(i+1)*48];r,g,b=row.transpose(2,0,1).astype(float)
 # Color mask follows actual golden/green wheat texels instead of moving soil.
 mask=(g>r*.7)&(g>b*1.1)&(g>48)
 lab,n=ndimage.label(mask);clusters=[]
 for k,sl in enumerate(ndimage.find_objects(lab),1):
  if sl is None:continue
  c=lab==k
  if c.sum()>28:clusters.append(c)
 clusters.sort(key=lambda c:np.where(c)[1].mean())
 assert len(clusters)==11,(i,len(clusters))
 masks=[]
 for j,c in enumerate(clusters):
  m=ndimage.binary_dilation(ndimage.binary_fill_holes(c),iterations=1)
  assert not any((m&q).any() for q in masks),(i,j,'overlap')
  masks.append(m)
  yy,xx=np.where(m);x0,x1,y0,y1=xx.min(),xx.max()+1,yy.min(),yy.max()+1
  # Root stays at the visible rosette center, not the cropped image edge.
  px=(x0+x1)/2;py=(y0+y1)/2+1
  rgba=np.concatenate([row, (m.astype(np.uint8)*255)[:,:,None]],axis=2)
  rgba[~m,:3]=0
  id=f'wheat_{i}_{j}'
  Image.fromarray(rgba[y0:y1,x0:x1]).save(parts/(id+'.png'))
  allparts.append({'id':id,'row':i,'column':j,'root':[float(px),float(py+i*48)],'pivot':[float(px-x0),float(py-y0)],'box':[int(x0),int(y0+i*48),int(x1-x0),int(y1-y0)],'pixels':int(m.sum())})
 union=np.logical_or.reduce(masks)
 # Use only the original row's actual soil pixels nearest to the crop mask.
 # This is invisible in the static reconstruction and exposed only near motion edges.
 _,indices=ndimage.distance_transform_edt(union,return_indices=True)
 base[i*48:(i+1)*48][union]=row[indices[0][union],indices[1][union]]
Image.fromarray(base).save(parts/'soil.png')
# Exact static full compositing proves no soil or crop recoloring.
recon=Image.fromarray(base).convert('RGBA')
for v in allparts:
 x,y,*_=v['box'];recon.alpha_composite(Image.open(parts/(v['id']+'.png')),(x,y))
assert np.array_equal(np.array(recon)[:,:,:3],a),'static reconstruction drift'
recon.save(root/'source/reconstructed-still.png')
(root/'parts-receipt.json').write_text(json.dumps({'sourceSha256':hashlib.sha256(src.read_bytes()).hexdigest(),'sourceSize':[576,192],'exactStaticRGB':True,'parts':allparts},indent=2)+'\n')
print('4 rows, 44 actual plant parts, static reconstruct identical')
