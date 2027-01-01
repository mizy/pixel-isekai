from PIL import Image,ImageDraw
from pathlib import Path
from io import BytesIO
import base64,json
p=Path(__file__).resolve().parent;data=json.loads((p/'.frame-index.json').read_text());W,H=132,112;output={}
for who,dirs in data.items():
 output[who]={}
 for direction,clips in dirs.items():
  output[who][direction]={}
  for name,v in clips.items():
   count=len(v["files"]);cols=8;sheet=Image.new("RGBA",(W*cols,H*((count+cols-1)//cols)))
   for i,f in enumerate(v["files"]):
    im=Image.open(p/v["dir"]/f).convert('RGBA');assert im.size==(W,H);sheet.paste(im,((i%cols)*W,(i//cols)*H))
   b=BytesIO();sheet.save(b,format='WEBP',lossless=True,method=2,exact=True);d=Image.open(BytesIO(b.getvalue())).convert('RGBA');assert d.getchannel('A').tobytes()==sheet.getchannel('A').tobytes()
   bg=Image.new('RGBA',sheet.size,(25,35,48,255));assert Image.alpha_composite(bg,d).tobytes()==Image.alpha_composite(bg,sheet).tobytes()
   output[who][direction][name]={'sheet':base64.b64encode(b.getvalue()).decode(),'count':count,'fps':v['fps'],'duration':v['duration']}
 print(who,'native lossless 8 directions',sum(len(a) for a in output[who].values()))
(p/'.review-data.json').write_text(json.dumps(output,separators=(',',':')))
# 3 body shapes and 10 shared motions, actual representative frames, transparent appearance on neutral floor.
names=list(data['tom']['down']);directions=['down','se','ne'];cw,ch=132,126
for who,dirs in data.items():
 im=Image.new('RGB',(cw*len(names),ch*len(directions)),(36,47,58));d=ImageDraw.Draw(im)
 for j,dir in enumerate(directions):
  for i,n in enumerate(names):
   v=dirs[dir][n];f=p/v['dir']/v['files'][len(v['files'])//2];a=Image.open(f).convert('RGBA');im.paste(a,(i*cw,j*ch+14),a);d.text((i*cw+2,j*ch+2),n+' '+dir,fill='white')
 im.save(p/(who+'-contact.png'))
