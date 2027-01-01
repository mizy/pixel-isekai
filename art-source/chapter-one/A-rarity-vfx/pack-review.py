from pathlib import Path
from PIL import Image
import base64,json,math,io
p=Path(__file__).resolve().parent
raw=json.load(open(p/'.wearable-frames.json')); out=p/'review-frames';out.mkdir(exist_ok=True)
manifest={}
for id,combos in raw.items():
 manifest[id]={}
 for gear,data in combos.items():
  frames=data['frames']; w,h=220,240; cols=8
  sheet=Image.new('RGBA',(w*cols,h*math.ceil(len(frames)/cols)))
  for i,b in enumerate(frames):
   im=Image.open(io.BytesIO(base64.b64decode(b))).convert('RGBA')
   assert im.size==(w,h);sheet.paste(im,(i%cols*w,i//cols*h))
  f=out/f'{id}-{gear}.webp';sheet.save(f,'WEBP',lossless=True,method=2,exact=True)
  restored=Image.open(f).convert('RGBA')
  assert restored.tobytes()==sheet.tobytes()
  manifest[id][gear]={'file':'review-frames/'+f.name,'count':len(frames),'duration':data['duration'],'fps':25,'cell':[w,h],'columns':cols,'unique':data['unique']}
(p/'review-manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('packed',sum(len(x) for x in manifest.values()),'lossless actual animated contact sheets')
