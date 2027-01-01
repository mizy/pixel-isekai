from pathlib import Path
from PIL import Image
import json,hashlib
p=Path(__file__).resolve().parent; s=p/'source';repo=p.parents[2]
im=Image.open(s/'lily-rosa-service-original.png').convert('RGBA')
defs={'lily-se':((0,0,512,512),(48,35),(.52,.94)),'lily-ne':((512,0,1024,512),(44,35),(.5,.94)),'bundle':((1024,0,1536,512),(25,20),(.5,.67)),'rosa-se':((0,512,512,1024),(43,37),(.52,.89)),'rosa-ne':((512,512,1024,1024),(41,36),(.5,.94)),'wipe-cloth':((1024,512,1536,1024),(14,11),(.5,.55))}
r={}
for k,(rect,size,pivot) in defs.items():
    crop=im.crop(rect);b=crop.getchannel('A').point(lambda a:255 if a>=32 else 0).getbbox();assert b
    out=Image.new('RGBA',(size[0]+4,size[1]+4));out.paste(crop.crop(b).resize(size,Image.Resampling.BOX),(2,2));out.save(s/(k+'.png'))
    r[k]={'sourceBounds':rect,'subBounds':b,'size':out.size,'pivot':[2+size[0]*pivot[0],2+size[1]*pivot[1]]}
for k,f in [('stall','public/assets/ai/env/props/stall_2.png'),('round-table','public/assets/ai/interiors/moon-deer/round_table.webp'),('tray','public/assets/ai/interiors/moon-deer/tavern_serving_tray.webp'),('steam','public/assets/ai/interiors/moon-deer/tavern_steam_texture.webp')]:
    file=repo/f;old=Image.open(file).convert('RGBA');old.save(s/(k+'.png'));r[k]={'source':f,'size':old.size,'sha256':hashlib.sha256(file.read_bytes()).hexdigest()}
    if k=='stall':
        b=(0,54,144,108);counter=old.crop(b);counter.save(s/'stall-counter.png');r['stall-counter']={'source':f,'sourceBounds':b,'size':counter.size,'pivot':[72,12]}
r['round-table']['pivot']=[66,33];r['tray']['pivot']=[43.5,30];r['steam']['pivot']=[r['steam']['size'][0]/2,r['steam']['size'][1]*.8]
(p/'parts-receipt.json').write_text(json.dumps(r,indent=2)+'\n')
