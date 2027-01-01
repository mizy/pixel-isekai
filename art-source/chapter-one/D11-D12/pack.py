from pathlib import Path
from PIL import Image
from hashlib import sha256
import json
p=Path(__file__).resolve().parent;s=p/'source';repo=p.parents[2]
original=s/'tom-pip-diagonals.png';im=Image.open(original).convert('RGBA');w,h=im.size
meta=json.loads((p/'props-receipt.json').read_text())
for name,rect,size,piv in [
 ('tom-se',(0,0,w//2,h//2),(47,34),(.49,.96)),
 ('tom-ne',(w//2,0,w,h//2),(43,33),(.52,.96)),
 ('pip-se',(0,h//2,w//2,h),(52,34),(.49,.96)),
 ('pip-ne',(w//2,h//2,w,h),(47,33),(.51,.96))]:
 c=im.crop(rect);b=c.getchannel('A').point(lambda x:255 if x>=32 else 0).getbbox();assert b
 out=Image.new('RGBA',(size[0]+4,size[1]+4));out.paste(c.crop(b).resize(size,Image.Resampling.BOX),(2,2));out.save(s/(name+'.png'))
 meta[name]={'source':original.name,'sha256':sha256(original.read_bytes()).hexdigest(),'sourceBounds':rect,'subBounds':b,'size':out.size,'pivot':[2+size[0]*piv[0],2+size[1]*piv[1]]}
(p/'parts-receipt.json').write_text(json.dumps(meta,indent=2)+'\n')
