"""Validate actual continuous native-rendered tuples, no hidden image synthesis."""
from PIL import Image
import numpy as np,json,base64,io
from pathlib import Path
r=Path(__file__).parent;d=json.loads((r/'.native-frames.json').read_text());proof={}
for a,views in d['clips'].items():
 proof[a]={}
 for view,seq in views.items():
  unique=len(set(seq));bounds=[]
  for blob in seq:
   im=Image.open(io.BytesIO(base64.b64decode(blob))).convert('RGBA');A=np.array(im)[:,:,3];y,x=np.where(A>24);bounds.append([int(x.min()),int(y.min()),int(x.max()),int(y.max())])
  assert min(b[0] for b in bounds)>0 and min(b[1] for b in bounds)>0 and max(b[2] for b in bounds)<d['size'][0]-1 and max(b[3] for b in bounds)<d['size'][1]-1,(a,view,bounds)
  assert unique>=3,(a,view,unique)
  proof[a][view]=dict(frames=len(seq),unique=unique,bounds=bounds)
(r/'preview/continuous-report.json').write_text(json.dumps(proof,indent=2)+'\n')
print('native20 samples',sum(x['frames'] for v in proof.values() for x in v.values()),'unique',sum(x['unique'] for v in proof.values() for x in v.values()))
