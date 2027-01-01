"""Crop the original authored effect and Luna diagonal source sheets to independent parts."""
from pathlib import Path
from PIL import Image
import json
r=Path(__file__).resolve().parent
s=r/'source'
effect=Image.open(s/'fire-effect-source.png').convert('RGBA')
pieces={
 'charge':((55,105,385,450),(56,56),(.5,.5)),
 'projectile':((390,65,1040,470),(100,64),(.77,.5)),
 'tail':((1045,140,1515,420),(68,34),(.87,.5)),
 'impact':((30,520,525,975),(116,98),(.70,.50)),
 'embers':((585,580,920,925),(90,80),(.50,.5)),
 'smoke':((965,520,1535,980),(100,74),(.5,.5))
}
meta={}
for id,(bounds,size,pivot) in pieces.items():
 img=effect.crop(bounds)
 b=img.getchannel('A').point(lambda a:255 if a>=12 else 0).getbbox()
 assert b and b[2]-b[0]>size[0] and b[3]-b[1]>size[1]
 cut=img.crop(b).resize(size,Image.Resampling.BOX)
 canvas=Image.new('RGBA',(size[0]+4,size[1]+4));canvas.paste(cut,(2,2));canvas.save(s/(id+'.png'))
 meta[id]={'pivot':[2+round(size[0]*pivot[0],2),2+round(size[1]*pivot[1],2)],'sourceBounds':bounds,'subBounds':b,'size':canvas.size}
head=Image.open(s/'luna-diagonal-head-source.png').convert('RGBA')
for i,id in enumerate(['se','ne']):
 cell=head.crop((head.width*i//2,0,head.width*(i+1)//2,head.height))
 b=cell.getchannel('A').point(lambda a:255 if a>=32 else 0).getbbox();size=(53,34)
 assert b
 cut=cell.crop(b).resize(size,Image.Resampling.BOX)
 img=Image.new('RGBA',(56,36));img.paste(cut,(1,1));img.save(s/('head-'+id+'.png'))
(r/'parts-receipt.json').write_text(json.dumps(meta,indent=2)+'\n')
