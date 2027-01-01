from PIL import Image,ImageChops
from pathlib import Path
from io import BytesIO
import json,base64,os
p=Path(__file__).resolve().parent;data=json.loads((p/'.frames.json').read_text());only=os.environ.get('SKILL_ONLY');out=json.loads((p/'.review-data.json').read_text()) if only else {}
for skill,dirs in data.items():
 if only and skill!=only: continue
 out[skill]={}
 for d,clips in dirs.items():
  out[skill][d]={}
  for name,v in clips.items():
   rows=(len(v['frames'])+3)//4;im=Image.new('RGBA',(420*4,420*rows))
   for i,f in enumerate(v['frames']):
    a=Image.open(BytesIO(base64.b64decode(f))).convert('RGBA');assert a.size==(420,420);im.paste(a,((i%4)*420,(i//4)*420))
   s=BytesIO();im.save(s,format='WEBP',lossless=True,exact=True,method=1);a=Image.open(BytesIO(s.getvalue())).convert('RGBA')
   assert a.getchannel('A').tobytes()==im.getchannel('A').tobytes()
   bg=Image.new('RGBA',im.size,(35,50,68,255));assert Image.alpha_composite(bg,a).tobytes()==Image.alpha_composite(bg,im).tobytes()
   out[skill][d][name]={'sheet':base64.b64encode(s.getvalue()).decode(),'count':len(v['frames']),'duration':v['duration'],'fps':v['fps']}
(p/'.review-data.json').write_text(json.dumps(out,separators=(',',':')))
print('lossless sheets',sum(len(c) for s in out.values() for c in s.values()))
