from pathlib import Path
from PIL import Image
from io import BytesIO
import base64,json,sys
base=Path(__file__).resolve().parent.parent
for folder in sys.argv[1:] or ['F.B4-goblin-king','F.B4-knight','F.B4-stone-guardian']:
 p=base/folder;raw=json.loads((p/'.frames.json').read_text());rows={}
 for d,clips in raw.items():
  rows[d]={}
  for k,v in clips.items():
   images=[Image.open(BytesIO(base64.b64decode(b))).convert('RGBA') for b in v['frames']]
   w,h=images[0].size;atlas=Image.new('RGBA',(w*8,h*((len(images)+7)//8)))
   for i,im in enumerate(images):atlas.paste(im,((i%8)*w,(i//8)*h))
   out=BytesIO();atlas.save(out,format='WEBP',lossless=True,method=2,exact=True);check=Image.open(BytesIO(out.getvalue())).convert('RGBA')
   assert atlas.getchannel('A').tobytes()==check.getchannel('A').tobytes()
   bg=Image.new('RGBA',atlas.size,(32,51,68,255));assert Image.alpha_composite(bg,atlas).tobytes()==Image.alpha_composite(bg,check).tobytes()
   rows[d][k]={'sheet':base64.b64encode(out.getvalue()).decode(),'count':v['count'],'fps':v['fps']}
 (p/'.review-data.json').write_text(json.dumps(rows,separators=(',',':')));print(folder,'lossless',sum(len(v) for v in rows.values()))
