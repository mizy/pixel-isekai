from pathlib import Path
from PIL import Image
import json,base64,io,math
r=Path(__file__).parent;raw=json.loads((r/'.frames.json').read_text());out=r/'review-frames';out.mkdir(exist_ok=True);manifest={};cols=6
for id,data in raw.items():
 frames=data['frames'];w=h=data['size'];sheet=Image.new('RGBA',(w*cols,h*math.ceil(len(frames)/cols)))
 for i,b in enumerate(frames):
  im=Image.open(io.BytesIO(base64.b64decode(b))).convert('RGBA');assert im.size==(w,h);sheet.paste(im,(i%cols*w,i//cols*h))
 f=out/(id+'.webp');sheet.save(f,lossless=True,method=2,exact=True);assert Image.open(f).convert('RGBA').tobytes()==sheet.tobytes()
 static=out/(id+'-static.png');static.write_bytes(base64.b64decode(data['static']))
 manifest[id]={'file':'review-frames/'+f.name,'static':'review-frames/'+static.name,'count':len(frames),'cell':[w,h],'columns':cols,'fps':data['fps'],'duration':data['duration'],'bounds':data['bounds']}
(r/'review-manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
