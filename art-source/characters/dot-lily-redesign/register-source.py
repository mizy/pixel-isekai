"""Minor source-level registration to the actual F0 head height.
Preserve true jaw/body, apply identical transform to each semantic/source
sheet, retain all pre-registration assets."""
from pathlib import Path
from PIL import Image
D=Path(__file__).resolve().parent/'standing'
for p in (D/'unregistered').glob('*.png'):
    im=Image.open(p).convert('RGB');out=im.copy()
    nearest='semantic' in p.stem;resample=Image.Resampling.NEAREST if nearest else Image.Resampling.LANCZOS
    bg=(0,0,0) if nearest else (255,255,255)
    for l,r,extra in [(0,365,12),(365,710,14),(710,1050,9),(1050,1390,11),(1390,1774,14)]:
        y0,y1=52,305
        a=im.crop((l,y0,r,y1)).resize((r-l,y1-y0+extra),resample);out.paste(bg,(l,y0-extra,r,y1));out.paste(a,(l,y0-extra))
    out.save(D/p.name)
