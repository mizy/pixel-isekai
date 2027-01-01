"""Measured source features in the factory's documented 200×200 face coordinates."""
from pathlib import Path
from PIL import Image
import json,numpy as np
R=Path(__file__).resolve().parent;repo=R.parents[2]
# mx,my,left eye,right eye,ey,eye radius x/y,mouth radius
points={'tavern_singer':[102,160,61,140,109,21,15,15],
        'tower_scribe':[101,159,59,140,100,20,14,14],
        'market_perfumer':[100,161,61,137,109,21,16,19],
        'forest_scout':[99,161,58,140,109,23,16,19],
        'portal_keeper':[101,161,59,141,102,20,12,17]}
parts={}
for who,coords in points.items():
 im=Image.open(R/'working'/f'{who}-face-down.png').convert('RGBA').resize((200,200),Image.Resampling.BILINEAR)
 a=np.array(im);region=a[87:96,91:109,:3];rgb=np.median(region.reshape(-1,3),axis=0).astype('int')
 key='face:zip-'+who.replace('_','-')+'-face'
 parts[key]=[*coords,'#'+''.join(f'{c:02x}' for c in rgb)]
(R/'face-expression-parts.json').write_text(json.dumps({'coordinateSystem':'native 200x200 texture-local calibrated against actual supplied face crop','parts':parts},ensure_ascii=False,indent=2)+'\n')
p=repo/'src/assets/atlases/face-expressions.json';data=json.loads(p.read_text())
for key,value in parts.items():
 if key in data['parts']:assert data['parts'][key]==value
 data['parts'][key]=value
p.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
print(parts)
