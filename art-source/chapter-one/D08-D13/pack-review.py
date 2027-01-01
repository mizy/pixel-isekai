"""Pack actual MZ Animate frames losslessly, fixed per-direction camera for all outcomes."""
from pathlib import Path
from PIL import Image
from io import BytesIO
import base64,json
p=Path(__file__).resolve().parent/__import__("sys").argv[1]
data=json.loads((p/'.frames.json').read_text())
D=104;output={"size":D,"directions":{}}
for direction,clips in data.items():
    bounds=None
    for v in clips.values():
        for frame in v['frames']:
            im=Image.open(BytesIO(base64.b64decode(frame))).convert('RGBA')
            b=im.getchannel('A').point(lambda x:255 if x>8 else 0).getbbox()
            bounds=b if bounds is None else (min(bounds[0],b[0]),min(bounds[1],b[1]),max(bounds[2],b[2]),max(bounds[3],b[3]))
    cx=(bounds[0]+bounds[2])//2;cy=(bounds[1]+bounds[3])//2
    x=max(0,min(384-D,cx-D//2));y=max(0,min(384-D,cy-D//2))
    assert x<=bounds[0] and y<=bounds[1] and x+D>=bounds[2] and y+D>=bounds[3]
    row={"crop":[x,y,D,D],"clips":{}}
    for name,v in clips.items():
        count=len(v["frames"]);sheet=Image.new("RGBA",(D*8,D*((count+7)//8)))
        for i,frame in enumerate(v["frames"]):
            im=Image.open(BytesIO(base64.b64decode(frame))).convert('RGBA').crop((x,y,x+D,y+D))
            sheet.paste(im,((i%8)*D,(i//8)*D))
        out=BytesIO();sheet.save(out,format='WEBP',lossless=True,method=2,exact=True)
        decoded=Image.open(BytesIO(out.getvalue())).convert('RGBA')
        assert decoded.getchannel('A').tobytes()==sheet.getchannel('A').tobytes()
        bg=Image.new('RGBA',sheet.size,(25,35,48,255))
        assert Image.alpha_composite(bg,sheet).tobytes()==Image.alpha_composite(bg,decoded).tobytes()
        row['clips'][name]={'sheet':base64.b64encode(out.getvalue()).decode(),'count':count,'fps':v['fps'],'duration':v['duration']}
    output['directions'][direction]=row
(p/'.review-data.json').write_text(json.dumps(output,separators=(',',':')))
print("lossless fixed camera",len(output['directions']),(p/'.review-data.json').stat().st_size)
