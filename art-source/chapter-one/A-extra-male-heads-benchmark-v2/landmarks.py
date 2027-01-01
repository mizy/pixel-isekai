"""Calibrated normalized landmarks on the independently drawn actual front-face cuts."""
import json
from pathlib import Path
import numpy as np
from PIL import Image
HERE=Path(__file__).resolve().parent;REPO=HERE.parents[2]
# mouth x/y, L/R pupil center, eye y, eye rx/ry, mouth halfwidth;
# source observations recorded at 200px normalized face coordinate.
marks={
 'farmer':[100,153,65,135,106,21,13,31],
 'forest_hunter':[99,158,65,137,109,22,10,24],
 'ranger':[100,165,65,135,118,22,14,21],
 'tom':[100,162,65,136,120,22,15,23],
 'bain':[101,163,67,135,118,21,13,23]
}
def color(a,x,y):
    v=np.median(a[y-2:y+3,x-2:x+3,:3].reshape(-1,3),axis=0).astype(int);return '#'+''.join(f'{n:02x}' for n in v)
out={}
for who,m in marks.items():
    im=Image.open(HERE/'atoms'/f'{who}-down-face-raw.png').convert('RGBA').resize((200,200),Image.Resampling.BILINEAR)
    a=np.array(im);out[f'face:dot-{who}-face']=m+[color(a,100,137),color(a,45,130)]
p=REPO/'art-source/actor-parts/expressions/parts.json';base=json.loads(p.read_text());base.update(out);p.write_text('{\n'+',\n'.join('  '+json.dumps(k)+': '+json.dumps(v,ensure_ascii=False,separators=(',',':')) for k,v in base.items())+'\n}\n')
(HERE/'landmarks.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
contract=REPO/'.agents/skills/pixel-benchmark/scripts/atom-semantic-contracts.json'
d=json.loads(contract.read_text());d['pairedFront']=[r for r in d['pairedFront'] if r['actor'] not in marks]
hair=json.loads((REPO/'art-source/actor-parts/hair/dot-extra-male-npc-heads.json').read_text())
for who,m in marks.items():
    x,y,w,h=next(a for a in hair if a['id']==f'dot-{who}-hair')['views']['down']['head']['box']
    mx,my,l,r,ey,rx,ry,mw=m
    d['pairedFront'].append({'target':f'hair/dot-{who}-hair','actor':who,'face':f'dot-{who}-face','omitSlots':['hat'] if who=='tom' else [],
      'regions':{'leftEye':[l/200,ey/200,rx/200,ry/200],'rightEye':[r/200,ey/200,rx/200,ry/200],'mouth':[mx/200,my/200,mw/200,0.035]},
      'visibilityMaxOccludedPercent':10,'rule':'Normal clear-eyed original candidate hair, explicit front face ROI; no deliberate eye遮挡. Tom hat omitted in pure head pairing; original cast unchanged.',
      'negative':{'hairBox':[x+w*.14,y+75,w*.72,h*.92]}})
contract.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
print('5 explicit expression landmark sets and 5 native paired semantic contracts')
