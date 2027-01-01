"""Crop original AI-authored Aila three-quarter portraits and separate effects; preserve RGBA."""
from pathlib import Path
from PIL import Image
import json,hashlib
p=Path(__file__).resolve().parent;s=p/'source';repo=p.parents[2]
src=s/'aila-brush-effect-original.png';im=Image.open(src).convert('RGBA')
defs={
 'head-se':((0,0,512,512),(50,35),(.52,.96),32),
 'head-ne':((512,0,1024,512),(47,33),(.51,.96),32),
 'brush':((1024,0,1536,512),(34,6),(.37,.54),32),
 'stroke':((0,512,512,1024),(74,44),(.18,.72),12),
 'shards':((512,512,1024,1024),(64,56),(.50,.50),12),
 'incoming':((615,568,747,706),(17,18),(.50,.50),12),
 'barrier':((1024,512,1536,1024),(100,56),(.50,.90),12),
}
receipt={}
for k,(rect,size,pivot,threshold) in defs.items():
 c=im.crop(rect); box=c.getchannel('A').point(lambda a:255 if a>=threshold else 0).getbbox()
 assert box
 out=Image.new('RGBA',(size[0]+4,size[1]+4));out.paste(c.crop(box).resize(size,Image.Resampling.BOX),(2,2))
 out.save(s/(k+'.png'))
 receipt[k]={'source':src.name,'sourceHash':hashlib.sha256(src.read_bytes()).hexdigest(),'sourceBounds':rect,'subBounds':box,'size':out.size,'pivot':[2+round(size[0]*pivot[0],2),2+round(size[1]*pivot[1],2)]}
for k,f in [('inscription','public/assets/ai/env/ruin-life/inscription-shard.webp')]:
 raw=repo/f;c=Image.open(raw).convert('RGBA');c.save(s/(k+'.png'));receipt[k]={'source':f,'sha256':hashlib.sha256(raw.read_bytes()).hexdigest(),'size':c.size,'pivot':[c.width/2,c.height/2]}
(p/'parts-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
