from pathlib import Path
from PIL import Image
import json,hashlib
p=Path(__file__).resolve().parent;s=p/'source';repo=p.parents[2];im=Image.open(s/'balo-bain-angles.png').convert('RGBA');w,h=im.size
defs={'balo-se':((0,0,w//2,h//2),(49,35),(.52,.96)),'balo-ne':((w//2,0,w,h//2),(45,34),(.52,.96)),'bain-se':((0,h//2,w//2,h),(45,35),(.52,.96)),'bain-ne':((w//2,h//2,w,h),(43,33),(.53,.96))}
r={}
for k,(rect,size,pivot) in defs.items():
 c=im.crop(rect);b=c.getchannel('A').point(lambda a:255 if a>=32 else 0).getbbox();assert b
 out=Image.new('RGBA',(size[0]+4,size[1]+4));out.paste(c.crop(b).resize(size,Image.Resampling.BOX),(2,2));out.save(s/(k+'.png'));r[k]={'sourceBounds':rect,'subBounds':b,'size':out.size,'pivot':[2+size[0]*pivot[0],2+size[1]*pivot[1]]}
for k,f in [('crate','public/assets/ai/env/props/crate.png'),('stall','public/assets/ai/env/props/stall_1.png'),('apple-crate','public/assets/ai/env/town-life/apple-crate.webp')]:
 src=repo/f;a=Image.open(src).convert('RGBA');a.save(s/(k+'.png'));r[k]={'source':f,'size':a.size,'sha256':hashlib.sha256(src.read_bytes()).hexdigest()}
r['crate']['pivot']=[24,31];r['apple-crate']['pivot']=[42,40]
(p/'parts-receipt.json').write_text(json.dumps(r,indent=2)+'\n')
