from PIL import Image
from pathlib import Path
from io import BytesIO
import json,base64
p=Path(__file__).resolve().parent;index=json.loads((p/'.frame-index.json').read_text());out={};bases={}
for scene,v in index.items():
 out[scene]={'width':v['width'],'height':v['height'],'clips':{}}
 for clip,c in v['clips'].items():
  files=[p/c['dir']/f for f in c['frames']];boxes=[]
  for f in files:
   with Image.open(f) as im:
    assert im.size==(v['width'],v['height'])
    b=im.getbbox()
    if b:boxes.append(b)
  box=(min(b[0] for b in boxes),min(b[1] for b in boxes),max(b[2] for b in boxes),max(b[3] for b in boxes)) if boxes else (0,0,2,2)
  w,h=box[2]-box[0],box[3]-box[1];cols=4;atlas=Image.new('RGBA',(w*cols,h*((len(files)+cols-1)//cols)))
  for i,f in enumerate(files):
   with Image.open(f) as im: atlas.paste(im.convert('RGBA').crop(box),(i%cols*w,i//cols*h))
  buf=BytesIO();atlas.save(buf,format='WEBP',lossless=True,exact=True,method=1);check=Image.open(BytesIO(buf.getvalue())).convert('RGBA')
  assert atlas.getchannel('A').tobytes()==check.getchannel('A').tobytes(),clip
  bg=Image.new('RGBA',atlas.size,(28,44,60,255));assert Image.alpha_composite(bg,atlas).tobytes()==Image.alpha_composite(bg,check).tobytes(),clip
  out[scene]['clips'][clip]={'base':c['base'],'sheet':base64.b64encode(buf.getvalue()).decode(),'crop':box,'cols':cols,'count':len(files),'fps':c['fps'],'duration':c['duration'],'loop':c['loop']}
  if c['base'] not in bases:bases[c['base']]=base64.b64encode((p/c['base']).read_bytes()).decode()
  print(scene,clip,len(files),box,len(buf.getvalue()))
(p/'.review-data.json').write_text(json.dumps({'scenes':out,'bases':bases},separators=(',',':')))
