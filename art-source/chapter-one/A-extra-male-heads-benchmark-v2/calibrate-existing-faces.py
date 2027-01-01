"""Add semantic landmarks on existing actual face atom textures, not recreated reference art."""
import json
from pathlib import Path
from PIL import Image
import numpy as np
HERE=Path(__file__).resolve().parent;REPO=HERE.parents[2];source=HERE.parent
marks={
 'geln':[101,154,70,132,103,23,13,9],
 'balo':[100,160,69,132,109,23,15,9],
 'pip':[100,148,70,133,104,21,13,9],
 'rosa':[100,167,61,143,120,26,18,22],
 'vera':[100,166,61,142,120,25,18,21],
 'aila':[101,165,60,142,120,25,17,23],
 'tiya':[100,166,61,142,121,25,12,23],
 'dawn':[101,169,69,130,130,20,15,18],
}
def image(who):
 if who=='dawn':
  c=json.loads((REPO/'public/assets/actors/catalog.json').read_text());p=c['views']['down']['face']['dawn']['head'];x,y,w,h=p['uv']
  return Image.open(REPO/'public/assets/actors/parts'/f"{p['page']}.webp").crop((x,y,x+w,y+h))
 folder='A-npc-adult-head-atoms' if who in ['geln','balo','pip'] else 'A-npc-female-head-atoms'
 return Image.open(source/folder/'atoms'/f'{who}-down-face-raw.png')
def color(a,x,y):
 v=np.median(a[y-2:y+3,x-2:x+3,:3].reshape(-1,3),axis=0).astype(int);return '#'+''.join(f'{n:02x}' for n in v)
out={}
for who,m in marks.items():
 a=np.array(image(who).convert('RGBA').resize((200,200),Image.Resampling.BILINEAR))
 key='face:dawn' if who=='dawn' else f'face:dot-{who}-face';out[key]=m+[color(a,100,132),color(a,45,130)]
p=REPO/'art-source/actor-parts/expressions/parts.json';d=json.loads(p.read_text());d.update(out)
p.write_text('{\n'+',\n'.join('  '+json.dumps(k)+': '+json.dumps(v,ensure_ascii=False,separators=(',',':')) for k,v in d.items())+'\n}\n')
(HERE/'existing-face-landmarks.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print('8 actual existing face atom landmarks')
