from pathlib import Path
from PIL import Image
from io import BytesIO
import base64,json
p=Path(__file__).resolve().parent;r=json.loads((p/'.frames.json').read_text());out={}
for d,v in r.items():
 ims=[Image.open(BytesIO(base64.b64decode(b))).convert('RGBA') for b in v['frames']];w,h=ims[0].size;sheet=Image.new('RGBA',(w*6,h*((len(ims)+5)//6)))
 for i,im in enumerate(ims):sheet.paste(im,((i%6)*w,(i//6)*h))
 q=BytesIO();sheet.save(q,'WEBP',lossless=True,method=2,exact=True);test=Image.open(BytesIO(q.getvalue())).convert('RGBA')
 assert test.getchannel('A').tobytes()==sheet.getchannel('A').tobytes()
 bg=Image.new('RGBA',sheet.size,(34,50,47,255));assert Image.alpha_composite(bg,test).tobytes()==Image.alpha_composite(bg,sheet).tobytes()
 out[d]={'sheet':base64.b64encode(q.getvalue()).decode(),'reference':v['reference'],'refDir':v['refDir'],'count':v['count'],'fps':v['fps'],'w':w,'h':h,'cols':6}
(p/'.review-data.json').write_text(json.dumps(out,separators=(',',':')))
