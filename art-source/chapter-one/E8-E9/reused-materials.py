from PIL import Image
import numpy as np,json,hashlib
from pathlib import Path
p=Path(__file__).resolve().parent
im=Image.open(p/'native-world-ruins.png').convert('RGBA');box=(244,350,299,420);a=np.array(im.crop(box));mask=(a[:,:,1]>a[:,:,0]*1.55)&(a[:,:,2]>a[:,:,0]*1.6)&(a[:,:,1]>90)&(a[:,:,2]>110);assert mask.sum()>10
a[:,:,3]=np.where(mask,255,0);a[:,:,0]=np.where(mask,np.minimum(255,a[:,:,0].astype(int)+75),0);a[:,:,1]=np.where(mask,np.minimum(255,a[:,:,1].astype(int)+20),0);a[:,:,2]=np.where(mask,np.minimum(255,a[:,:,2].astype(int)+20),0)
Image.fromarray(a).save(p/'source/stele-original-glint.png')
for i in range(6):
 src=p.parent/'E7'/'source'/'parts'/f'flame{i}.png';(p/'source'/f'flame{i}.png').write_bytes(src.read_bytes())
r={'cyanSource':'native-world-ruins.png exact original cyan pixel mask','cyanBox':list(box),'cyanPixels':int(mask.sum()),'flames':[]}
ev=json.loads((p.parent/'E7'/'parts-receipt.json').read_text())
for v in ev['parts']:
 if v['id'].startswith('flame'):
  f=p/'source'/(v['id']+'.png');z=dict(v,sha256=hashlib.sha256(f.read_bytes()).hexdigest(),source='E7/source/parts/'+f.name);r['flames'].append(z)
(p/'source'/'reused-materials.json').write_text(json.dumps(r,indent=2)+'\n')
