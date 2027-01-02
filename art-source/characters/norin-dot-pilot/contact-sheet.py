from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import json,numpy as np
r=Path(__file__).parent;dirs=['down','se','right','ne','up'];names=['正面','右前','右侧','右后','背面'];f='/System/Library/Fonts/STHeiti Medium.ttc';font=lambda n:ImageFont.truetype(f,n)
C=292;W=C*5+64;H=2620;im=Image.new('RGBA',(W,H),(24,36,49,255));draw=ImageDraw.Draw(im)
def text(x,y,m,size,color=(232,239,242,255)):draw.text((x,y),m,font=font(size),fill=color)
text(32,24,'诺林 · 制图师  |  五向原画 → 原子拆件 → 原生拼装',35)
text(32,76,'真实原画像素为主体；AI 只补被遮挡区域 · 静态候选，尚未登记到正式游戏',22,(163,189,197,255))
for i,d in enumerate(dirs):text(32+i*C+90,122,names[i],22)
rows=[('01  五向原画','source'),('02  实际部件独立渲染','native'),('03  按真实可见像素分件','owner'),('04  卸帽补全（实际分件）','hatless')]
y=162
for label,k in rows:
 text(32,y,label,24,(118,223,181,255));y+=34
 for i,d in enumerate(dirs):
  if k=='owner':
   # Generate actual part ownership from saved masks, not a synthetic recolor.
   a=np.zeros((800,320,4),np.uint8);parts=json.loads((r/'assembly.json').read_text())[d]
   for p in parts:
    pix=np.array(Image.open(r/'mask'/f'{d}-{p["id"]}-visible.png'))>0
    from hashlib import sha256
    h=sha256(p['id'].encode()).digest();col=[80+h[j]%150 for j in range(3)]
    a[pix,:3]=col;a[pix,3]=255
   src=Image.fromarray(a)
  else:src=Image.open(r/'preview'/f'{d}-{k}.png').convert('RGBA')
  src=src.resize((216,540),Image.Resampling.LANCZOS);im.alpha_composite(src,(32+i*C+(C-216)//2,y))
 y+=540+12
text(32,y,'静态 Benchmark：轮廓 IoU 99.94%–100.00% · 原画可见 RGB 保留 100%',24,(118,223,181,255));text(32,y+34,'原生拼装仍有少量 alpha 混合变化；独立头皮、完整侧远肢及动态接缝待复核。',20,(185,202,210,255))
im=im.crop((0,0,W,min(H,y+74)));im.convert('RGB').save(r/'preview'/'norin-native-comparison.png')
