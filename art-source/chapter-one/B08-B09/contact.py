from PIL import Image, ImageDraw
from pathlib import Path
from io import BytesIO
import json,base64
p=Path(__file__).resolve().parent
D=json.loads((p/'.frames.json').read_text())
for skill,dirs in D.items():
 for direction in ['right','se','up']:
  spec=[(k,([1,3,7,10,14,25] if skill=='gust' else [0,2,5,8,12,24])) for k in (['hit','miss','cancel'] if skill=='gust' else ['evade','clear','blocked'])]
  out=Image.new('RGB',(6*240,3*250),(27,42,58));d=ImageDraw.Draw(out)
  for row,(r,frames) in enumerate(spec):
   vals=dirs[direction][skill+'_'+r]['frames']
   for col,n in enumerate(frames):
    n=min(n,len(vals)-1);im=Image.open(BytesIO(base64.b64decode(vals[n]))).convert('RGBA')
    crop=im.crop((90,70,330,310));x,y=col*240,row*250
    out.paste(crop,(x,y),crop)
    d.text((x+6,y+232),f'{r} {round(n*1000/60)}ms',fill='#e9f4fa')
  out.save(p/f'{skill}-{direction}-native-contact.png')
