from pathlib import Path
from PIL import Image
import json
p=Path(__file__).resolve().parent;s=p/'source'
first=Image.open(s/'nico-and-moonlight-grass.png').convert('RGBA')
second=Image.open(s/'vera-diagonal-v2.png').convert('RGBA')
third=Image.open(s/'moonlight-grass-contrast-v2.png').convert('RGBA')
parts={
 'vera-se':(second,(0,0,1086,724),(46,38),(.55,.88)),
 'vera-ne':(second,(1086,0,2172,724),(44,38),(.51,.90)),
 'nico-se':(first,(0,512,512,1024),(52,34),(.52,.91)),
 'nico-ne':(first,(512,512,1024,1024),(51,34),(.52,.91)),
 'moonlight-grass':(third,(100,100,1220,910),(21,18),(.5,.96)),
 'root-bed':(third,(510,885,790,1080),(8,4),(.5,.56)),
}
r={}
for key,(sheet,rect,size,pivot) in parts.items():
 c=sheet.crop(rect);b=c.getchannel('A').point(lambda a:255 if a>=32 else 0).getbbox();assert b
 im=c.crop(b).resize(size,Image.Resampling.BOX);out=Image.new('RGBA',(size[0]+4,size[1]+4));out.paste(im,(2,2));out.save(s/(key+'.png'))
 r[key]={'sourceBounds':rect,'subBounds':b,'size':out.size,'pivot':[2+size[0]*pivot[0],2+size[1]*pivot[1]],'source':'vera-diagonal-v2.png' if key.startswith('vera') else 'moonlight-grass-contrast-v2.png' if key in ['moonlight-grass','root-bed'] else 'nico-and-moonlight-grass.png'}
(p/'parts-receipt.json').write_text(json.dumps(r,indent=2)+'\n')
