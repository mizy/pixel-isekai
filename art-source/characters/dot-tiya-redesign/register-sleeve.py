"""Register actual cape-hidden jacket and sleeve material by source seams."""
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np
D=Path(__file__).resolve().parent/'standing'
im=Image.open(D/'completion-sleeves-raw.png').convert('RGB')
m=Image.new('RGB',im.size);d=ImageDraw.Draw(m)
polys=[
[(67,196),(79,197),(84,220),(78,248),(66,277),(55,310),(52,335),(19,335),(22,305),(28,278),(40,234),(49,210)],
[(146,196),(157,204),(167,222),(176,248),(186,279),(194,303),(200,316),(191,337),(161,335),(148,298),(141,268),(134,231),(135,210)],
[(271,195),(284,197),(290,216),(286,238),(276,268),(268,291),(261,334),(227,335),(228,310),(239,269),(247,228),(255,207)],
[(338,198),(350,206),(361,228),(368,252),(375,282),(384,308),(387,322),(375,338),(350,330),(337,291),(331,262),(326,232)],
[(480,192),(494,197),(505,218),(508,243),(504,269),(500,292),(495,335),(463,333),(466,302),(465,268),(468,230)],
[(648,197),(662,195),(675,213),(671,237),(660,268),(649,298),(643,334),(609,333),(610,307),(624,268),(632,229)],
[(707,194),(724,200),(739,216),(750,248),(760,279),(771,312),(774,331),(747,338),(731,311),(719,278),(707,242),(700,216)],
[(856,195),(869,199),(874,219),(866,244),(855,273),(845,307),(837,335),(805,334),(809,311),(824,269),(832,229),(842,208)],
[(925,195),(940,202),(951,225),(963,262),(977,304),(982,323),(968,338),(948,334),(934,303),(924,273),(915,237),(916,214)]
]
for pts in polys:d.polygon([(round(x*im.width/1000),round(y*im.width/1000))for x,y in pts],fill=(0,255,0))
# The hidden source had extended sleeves; register y176..334 to the actual
# original collar/cuff range y171..276 without touching the visible original.
y0=round(176*im.width/1000);y1=round(335*im.width/1000)
t0=round(171*im.width/1000);t1=round(277*im.width/1000)
out=Image.new('RGB',im.size,'white');out.paste(im.crop((0,y0,im.width,y1)).resize((im.width,t1-t0),Image.Resampling.LANCZOS),(0,t0))
mask=Image.new('RGB',im.size);mask.paste(m.crop((0,y0,im.width,y1)).resize((im.width,t1-t0),Image.Resampling.NEAREST),(0,t0))
out.save(D/'completion-sleeves.png');mask.save(D/'completion-sleeves-semantic.png')
