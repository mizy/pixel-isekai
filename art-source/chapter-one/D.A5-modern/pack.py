from PIL import Image
import numpy as np,hashlib,json
from pathlib import Path
root=Path(__file__).resolve().parent;repo=root.parents[2]
src=root/'source';raw=Image.open(src/'touch-original.png').convert('RGBA')
w,h=raw.size
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
records=[]
for n,name in enumerate(['relax','extend','touch','recoil']):
    cell=raw.crop((n%2*w//2,n//2*h//2,(n%2+1)*w//2,(n//2+1)*h//2))
    a=np.array(cell);a[a[:,:,3]<18]=0
    image=Image.fromarray(a);bbox=image.getbbox();image=image.crop(bbox)
    ratio=222/max(image.width,image.height);image=image.resize((round(image.width*ratio),round(image.height*ratio)),Image.Resampling.LANCZOS)
    image.save(src/f'{name}.png')
    records.append({'id':name,'size':image.size,'sourceCell':bbox,'pivot':image.size,'sha256':sha(src/f'{name}.png')})
    assert image.getextrema()[3][0]==0
# only a lossless authoring raster of the exact native runtime key art at workbench resolution
base=repo/'public/assets/web/keyart.webp'
bg=Image.open(base).convert('RGBA').resize((960,540),Image.Resampling.LANCZOS);border=Image.new('RGBA',(964,544)); border.paste(bg,(2,2)); border.save(src/'base.png')
(src/'receipt.json').write_text(json.dumps({'source':str(base.relative_to(repo)),'sha256':sha(base),'sheetSha256':sha(src/'touch-original.png'),'cells':records,'baseSha256':sha(src/'base.png')},indent=2)+'\n')
