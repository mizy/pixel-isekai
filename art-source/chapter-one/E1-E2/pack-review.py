from pathlib import Path
from PIL import Image
from io import BytesIO
import base64,json,hashlib
p=Path(__file__).resolve().parent;out={}
for actor,file in [('hall','.frames.json'),('fountain','.fountain-frames.json')]:
 raw=json.loads((p/file).read_text());out[actor]={}
 for name,clip in raw.items():
  atlas=[];idx=[];seen={}
  for b in clip['frames']:
   z=base64.b64decode(b);key=hashlib.sha256(z).hexdigest()
   if key not in seen:seen[key]=len(atlas);atlas.append(Image.open(BytesIO(z)).convert('RGBA'))
   idx.append(seen[key])
  w,h=atlas[0].size;cols=min(8,len(atlas));sheet=Image.new('RGBA',(cols*w,((len(atlas)+cols-1)//cols)*h))
  for i,a in enumerate(atlas):sheet.paste(a,((i%cols)*w,(i//cols)*h))
  b=BytesIO();sheet.save(b,'WEBP',lossless=True,method=2,exact=True);test=Image.open(BytesIO(b.getvalue())).convert('RGBA');assert test.getchannel('A').tobytes()==sheet.getchannel('A').tobytes()
  bg=Image.new('RGBA',sheet.size,(35,49,65,255));assert Image.alpha_composite(bg,test).tobytes()==Image.alpha_composite(bg,sheet).tobytes()
  out[actor][name]=dict(w=w,h=h,cols=cols,frames=idx,sheet=base64.b64encode(b.getvalue()).decode(),duration=clip['duration'])
(p/'.review-data.json').write_text(json.dumps(out,separators=(',',':')))
print('actual native frame atlas lossless',[(a,k,len(c['frames']),len(set(c['frames']))) for a,cs in out.items() for k,c in cs.items()])
