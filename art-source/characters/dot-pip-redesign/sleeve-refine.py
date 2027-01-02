"""Select actual new cream sleeve material for the occluded SE far shoulder."""
from pathlib import Path
from PIL import Image,ImageDraw
D=Path(__file__).resolve().parent/'standing'
im=Image.open(D/'completion-sleeves.png')
m=Image.new('RGB',im.size);d=ImageDraw.Draw(m)
# Exact visual source coordinates in the 1000-wide inspection sheet:
# separate sleeve seam incl. far shoulder under the original red vest.
pts=[(321,184),(334,192),(343,205),(351,220),(364,239),(376,260),(377,278),(351,289),(339,273),(337,247),(334,225),(330,210),(324,196)]
d.polygon([(round(x*im.width/1000),round(y*im.width/1000)) for x,y in pts],fill=(0,255,0))
m.save(D/'completion-sleeves-semantic.png')
