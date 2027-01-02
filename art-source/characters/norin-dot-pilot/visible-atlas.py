"""Original only, no AI hidden-region pixels. Five views with visible crops."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np,json
r=Path(__file__).parent;man=json.loads((r/'assembly.json').read_text());dirs=list(man);ids=['hat','hair','face','torso','pouch','arm-far-upper','arm-far-lower','hand-far','arm-near-upper','arm-near-lower','hand-near','leg-far-upper','leg-far-lower','boot-far','leg-near-upper','leg-near-lower','boot-near'];cw=200;ch=165
b=Image.new('RGBA',(cw*5,90+ch*len(ids)),(24,36,49,255));g=ImageDraw.Draw(b);font=ImageFont.truetype('/System/Library/Fonts/STHeiti Medium.ttc',19);g.text((10,8),'只拆原画：可见像素原样保留 / 遮挡部分此图不补绘',font=font,fill='#e8f1f4')
for i,d in enumerate(['正面','右前','右侧','右后','背面']):g.text((i*cw+72,50),d,font=font,fill='#8ed5bb')
for j,k in enumerate(ids):
 arr=[];y=90+j*ch;g.text((8,y+2),k,font=font,fill='#b9e1d1')
 for d in dirs:
  p=r/'mask'/f'{d}-{k}-visible.png';src=np.array(Image.open(r/'preview'/f'{d}-source.png').convert('RGBA'))
  if not p.exists():arr.append(None);continue
  m=np.array(Image.open(p))>0;a=np.where(m[:,:,None],src,0);im=Image.fromarray(a.astype(np.uint8));bb=im.getbbox();arr.append(im.crop(bb) if bb else None)
 mx=max([a.width for a in arr if a] or [1]);my=max([a.height for a in arr if a] or [1]);scale=min(1,(cw-12)/mx,(ch-32)/my)
 for i,a in enumerate(arr):
  if not a:continue
  a=a.resize((max(1,round(a.width*scale)),max(1,round(a.height*scale))),Image.Resampling.LANCZOS);b.alpha_composite(a,(i*cw+(cw-a.width)//2,y+26+(ch-26-a.height)//2))
b.convert('RGB').save(r/'preview'/'original-only-atoms.png')
