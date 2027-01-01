"""Lossless browser sprite sheets. All pixels are from the native shared skin painter."""
from pathlib import Path
from PIL import Image,ImageChops
from io import BytesIO
import base64,json
p=Path(__file__).resolve().parent
d=json.loads((p/".frames.json").read_text())
W,H=d["size"];dirs=["down","se","right","ne","up","nw","left","sw"]
def sheet(rows):
 out=Image.new("RGBA",(W*8,H*len(rows)))
 for i,row in enumerate(rows):
  for j,v in enumerate(row):
   im=Image.open(BytesIO(base64.b64decode(v))).convert("RGBA")
   assert im.size==(W,H)
   out.paste(im,(j*W,i*H))
 b=BytesIO();out.save(b,format="WEBP",lossless=True,method=2,exact=True)
 decoded=Image.open(BytesIO(b.getvalue())).convert("RGBA")
 assert decoded.getchannel("A").tobytes()==out.getchannel("A").tobytes()
 bg=Image.new("RGBA",out.size,(28,38,50,255))
 assert Image.alpha_composite(bg,out).tobytes()==Image.alpha_composite(bg,decoded).tobytes()
 return base64.b64encode(b.getvalue()).decode()
review={"size":[W,H],"icons":d["icons"],"keyframes":{},"timeline":{},"durations":d["durations"]}
for mode,actions in d["frames"].items():
 review["keyframes"][mode]={}
 for action,v in actions.items():
  rowcount=len(v[dirs[0]])
  times=[o["t"] for o in v[dirs[0]]]
  rows=[[v[x][i]["png"] for x in dirs] for i in range(rowcount)]
  review["keyframes"][mode][action]={"sheet":sheet(rows),"times":times}
for mode,actions in d["timeline"].items():
 review["timeline"][mode]={}
 for action,v in actions.items():
  review["timeline"][mode][action]={"sheet":sheet(v["sequence"]),"duration":v["duration"],"fps":v["fps"],"count":len(v["sequence"])}
(p/".review-data.json").write_text(json.dumps(review,separators=(",",":")))
print("packed",len(review["keyframes"]),"outfit mixes; native 25 FPS timeline old/new; bytes",(p/".review-data.json").stat().st_size)
