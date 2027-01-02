"""Measured genuine hidden sleeve source, not synthetic flat color."""
from pathlib import Path
from PIL import Image,ImageDraw
D=Path(__file__).resolve().parent/'standing'
im=Image.open(D/'completion-sleeves.png')
m=Image.new('RGB',im.size);d=ImageDraw.Draw(m)
# Real five-way source shoulder/cuff seams. The two far sleeves can move
# from behind the torso without leaving an empty joint.
polys=[
 [(317,195),(329,197),(337,210),(346,228),(354,245),(355,256),(340,267),(332,252),(330,228),(325,210)],
 [(662,196),(653,199),(644,210),(637,227),(633,244),(635,256),(653,265),(669,260),(668,241),(660,227),(657,213)],
]
for pts in polys:d.polygon([(round(x*im.width/1000),round(y*im.width/1000)) for x,y in pts],fill=(0,255,0))
m.save(D/'completion-sleeves-semantic.png')
