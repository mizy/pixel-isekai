from pathlib import Path
from PIL import Image
import json,base64,io,math
r=Path(__file__).parent;raw=json.loads((r/'.native-frames.json').read_text());out=r/'review-frames';out.mkdir(exist_ok=True);manifest={}
for id,data in raw.items():
 frames=data['frames'];w=h=200;cols=6;c=Image.new('RGBA',(w*cols,h*math.ceil(len(frames)/cols)))
 for i,b in enumerate(frames):
  im=Image.open(io.BytesIO(base64.b64decode(b))).convert('RGBA');assert im.size==(w,h);c.paste(im,(i%cols*w,i//cols*h))
 f=out/f'{id}.webp';c.save(f,lossless=True,method=2,exact=True);assert Image.open(f).convert('RGBA').tobytes()==c.tobytes()
 manifest[id]={'file':f'review-frames/{id}.webp','count':len(frames),'cell':[w,h],'columns':cols,'fps':25}
(r/'review-manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
