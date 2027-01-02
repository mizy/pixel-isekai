"""Subtle vertical source registration to the approved F0 head/body guide.
All five original and completion sheets receive the same measured warp per
view before segmentation, preserving chin/neck and all body pixels. Retain
unregistered source, never add a painted pixel to a split result."""
from pathlib import Path
from PIL import Image
D=Path(__file__).resolve().parent/'standing'
for p in (D/'unregistered').glob('*.png'):
    if 'with-hair' in p.stem: continue
    im=Image.open(p).convert('RGB')
    out=im.copy()
    nearest='semantic' in p.stem
    resample=Image.Resampling.NEAREST if nearest else Image.Resampling.LANCZOS
    background=(0,0,0) if nearest else (255,255,255)
    for left,right,extra in [(0,365,12),(365,706,15),(1391,1774,14)]:
        y0,y1=52,302
        region=im.crop((left,y0,right,y1)).resize((right-left,y1-y0+extra),resample)
        out.paste(background,(left,y0-extra,right,y1));out.paste(region,(left,y0-extra))
    out.save(D/p.name)
