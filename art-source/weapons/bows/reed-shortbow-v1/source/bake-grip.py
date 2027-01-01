"""Authored 15×46 recurve grip cell for the existing weapon-family atlas.
Wood tone/variation sampled from an owned project material. Not registered
until the new catalog is integrated. Left/top highlight and right shadow,
fixed hand contact (7,24), string and compact limb profile."""
from pathlib import Path
from PIL import Image,ImageDraw
import json,hashlib
src=Path('public/assets/ai/interiors/morningstar-smithy/smithy_v2_workbench.webp')
p=Image.open(src).convert('RGBA')
wood=p.crop((35,16,180,45)).convert('RGB').resize((15,46),Image.Resampling.BILINEAR)
palette={'o':'#332535','d':'#80533e','b':'#b67b46','B':'#c49253','l':'#edbd76','L':'#ffe0a2','q':'#e1d6ac','t':'#244c55','T':'#3b8180','h':'#80bfad','a':'#ce9f5a'}
rows=[['.']*15 for _ in range(46)]
# short bow with reverse tips, slight asymmetry, no change to player grip.
center={4:3,5:3,6:4,7:5,8:7,9:8,10:9,11:10,12:10,13:10,14:10,15:10,16:9,17:9,18:8,19:8,20:7,21:7,22:7,23:7,24:7,25:7,26:7,27:7,28:7,29:8,30:8,31:9,32:9,33:10,34:10,35:10,36:9,37:9,38:8,39:7,40:5,41:4,42:3,43:3}
for y in range(5,43):rows[y][2]='q'
for y,cx in center.items():
 if y in (4,43):
  for x in range(2,5):rows[y][x]='o'
  rows[y][3]='a';continue
 for x in range(cx-2,cx+3):
  if x<0 or x>=15:continue
  if x in (cx-2,cx+2):key='o'
  elif x==cx-1:key='l' if (y%5)!=0 else 'L'
  elif x==cx:
   rgb=wood.getpixel((x,y));lum=sum(rgb)/3
   key='B' if lum>115 or y%6==0 else 'b'
  else:key='d'
  if 21<=y<=27:
   if x==cx-1:key='h'
   if x==cx:key='T' if y%3 else 'h'
   if x==cx+1:key='t'
  if y in (19,20,28,29) and x in (cx-1,cx,cx+1):key='a' if x==cx-1 else 'b' if x==cx else 'd'
  rows[y][x]=key
# connected grip at fixed hand and tips to string
assert rows[24][7]!='.' and len(rows)==46 and all(len(x)==15 for x in rows)
# Compact silhouette: resample only along its length about fixed hand anchor.
source_rows=rows
rows=[['.']*15 for _ in range(46)]
for y in range(7,41):
 oy=24+round((y-24)/.84)
 if 0<=oy<46:rows[y]=source_rows[oy].copy()
assert rows[24][7]!='.'
rows=[''.join(x) for x in rows];out=Path('.verify/dot-283-reed-bow-grip-1431');out.mkdir(exist_ok=True)
d={'rows':rows,'palette':palette,'tipLength':17}
(out/'bow-art.json').write_text(json.dumps(d,indent=2)+'\n')
im=Image.new('RGBA',(15,46))
for y,row in enumerate(rows):
 for x,ch in enumerate(row):
  if ch!='.':im.putpixel((x,y),tuple(bytes.fromhex(palette[ch][1:]))+(255,))
im.save(out/'reed_shortbow-grip.png');print('source',hashlib.sha256(src.read_bytes()).hexdigest())
(out/'provenance.json').write_text(json.dumps({'source':str(src),'sourceSha256':hashlib.sha256(src.read_bytes()).hexdigest(),'sourcePatch':[35,16,180,45],'cell':[15,46],'grip':[7,24],'tipLength':17,'scope':'authored pixel art cell, no gameplay range or damage change, unregistered'},indent=2)+'\n')
sheet=Image.new('RGB',(220,320),'#252d3b');b=im.resize((105,322),Image.Resampling.NEAREST);sheet.paste(b,(15,-2),b)
draw=ImageDraw.Draw(sheet);draw.line((122,24*7-2,150,24*7-2),fill='#f6d27f');draw.text((154,24*7-7),'grip',fill='white');sheet.save('/tmp/pixel-reed-shortbow-grip-1431.png')
