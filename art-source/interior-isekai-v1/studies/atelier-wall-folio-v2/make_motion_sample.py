"""Four original live screenshots, fixed global GIF palette, no interpolation.
The zoomed strips are nearest-neighbor crops; this is not continuous capture."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import argparse
a=argparse.ArgumentParser()
a.add_argument('source',type=Path)
a.add_argument('out',type=Path)
args=a.parse_args()
W,H=848,370
font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',14)
frames=[]
for i in range(4):
 im=Image.open(args.source/f'568-foyer-wall-motion-{i}.png').convert('RGB')
 assert im.size==(568,320)
 f=Image.new('RGB',(W,H),'#151a27');d=ImageDraw.Draw(f)
 d.text((12,8),'REAL GAME • 4 sampled frames • 650 ms apart • 4× detail',font=font,fill='#d8e2e7')
 f.paste(im,(8,35))
 for box,at,label in [((189,77,249,111),(592,61),'Paper corner'),((382,77,421,112),(592,220),'Glass reflection')]:
  crop=im.crop(box);d.text((at[0],at[1]-19),label,font=font,fill='#d8e2e7')
  f.paste(crop.resize((crop.width*4,crop.height*4),Image.Resampling.NEAREST),at)
 d.text((12,340),f'sample {i+1}/4  |  original screenshot on left; nearest-pixel enlargement on right',font=font,fill='#d8e2e7')
 frames.append(f)
stack=Image.new('RGB',(W,H*4))
for i,f in enumerate(frames):stack.paste(f,(0,i*H))
palette=stack.quantize(colors=256,dither=Image.Dither.NONE)
q=[f.quantize(palette=palette,dither=Image.Dither.NONE) for f in frames]
q[0].save(args.out,save_all=True,append_images=q[1:],duration=650,loop=0,disposal=1,optimize=False)
r=Image.open(args.out);assert r.n_frames==4
for i in range(r.n_frames):
 r.seek(i);assert r.info['duration']==650 and r.size==(W,H)
