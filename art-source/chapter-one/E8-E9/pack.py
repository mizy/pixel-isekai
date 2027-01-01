from PIL import Image
import numpy as np,hashlib,json
from pathlib import Path
p=Path(__file__).resolve().parent/'source';src=p/'ruin-dungeon-dust-original.png';im=Image.open(src).convert('RGBA')
r={'original':{'size':list(im.size),'sha256':hashlib.sha256(src.read_bytes()).hexdigest()}}
for row,name in enumerate(['dust','violet']):
 for col in range(3):
  id=f'{name}_{col+1}';box=(col*512,row*512,(col+1)*512,(row+1)*512)
  a=np.array(im.crop(box));a[a[:,:,3]<10]=0;img=Image.fromarray(a);bbox=img.getbbox();assert bbox
  img=img.crop(bbox);img.thumbnail((144,144),Image.Resampling.LANCZOS);f=p/(id+'.png');img.save(f);r[id]={'crop':list(box),'size':list(img.size),'pivot':[img.width/2,img.height/2],'sha256':hashlib.sha256(f.read_bytes()).hexdigest()}
(p/'receipt.json').write_text(json.dumps(r,indent=2)+'\n');print({k:x['size'] for k,x in r.items()})
# Optional original entrance visual refinement. Same logical extent, anchor and
# exact 336x324 source size as the production sprite. Align opaque silhouette
# to old opaque extent; keep central threshold/bottom and original world marker.
arch_src=p/'dungeon-arch-original.png';old_path=Path('public/assets/ai/env/buildings/dungeon.png')
if arch_src.exists():
 im=Image.open(arch_src).convert('RGBA');a=np.array(im);a[a[:,:,3]<10]=0;img=Image.fromarray(a);box=img.getbbox();assert box
 cropped=img.crop(box).resize((294,272),Image.Resampling.LANCZOS);out=Image.new('RGBA',(336,324));out.paste(cropped,(21,48))
 out_path=p/'dungeon-arch-refined.png';out.save(out_path)
 r={'source':{'sha256':hashlib.sha256(arch_src.read_bytes()).hexdigest(),'crop':list(box)},'original':{'sha256':hashlib.sha256(old_path.read_bytes()).hexdigest(),'size':list(Image.open(old_path).size)},'output':{'sha256':hashlib.sha256(out_path.read_bytes()).hexdigest(),'size':list(out.size),'opaqueExtent':[21,48,315,320]}}
 (p/'dungeon-arch-receipt.json').write_text(json.dumps(r,indent=2)+'\n')
 print('arch',r)
