"""Bake original generated 3x3 town asset sheet to 3x logical scale.
Requires Pillow and cwebp; preserves unmodified original source atlas.
"""
import hashlib, json, subprocess
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[2]
SOURCE=ROOT/'art-source/town-life-v1'
DEST=ROOT/'public/assets/ai/env/town-life'
ATLAS=SOURCE/'original-atlas.png'
# Logical widths are intentionally comparable to the existing decorative
# footprints. Ground anchor = bottom center of opaque silhouette, 2px gutter.
ASSETS=(('bakery-cart',51),('alchemist-stall',55),('florist-stall',55),
        ('tiered-planters',29),('guild-sign',23),('reading-bench',35),
        ('apple-crate',24),('bread-barrel',40),('herb-trough',30))
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
im=Image.open(ATLAS).convert('RGBA')
assert im.size==(1254,1254)
DEST.mkdir(parents=True,exist_ok=True)
(SOURCE/'baked').mkdir(exist_ok=True)
receipt=[]
for i,(id,w) in enumerate(ASSETS):
    row,col=divmod(i,3)
    cell=im.crop((col*418,row*418,(col+1)*418,(row+1)*418))
    # Generator leaves extremely faint nonzero alpha across transparent
    # padding. Remove only <16 alpha; keep the actual antialias/alpha.
    alpha=cell.getchannel('A').point(lambda a:0 if a<16 else a)
    cell.putalpha(alpha)
    bbox=alpha.getbbox(); assert bbox and bbox[3]-bbox[1]>200
    sprite=cell.crop(bbox)
    h=round(sprite.height/sprite.width*w)
    sprite=sprite.resize((w*3,h*3),Image.Resampling.LANCZOS)
    # LANCZOS may create tiny alpha fringes; preserve visible edges.
    sprite.putalpha(sprite.getchannel('A').point(lambda a:0 if a<5 else a))
    pad=2
    image=Image.new('RGBA',((w+2*pad)*3,(h+2*pad)*3))
    image.paste(sprite,(pad*3,pad*3))
    png=SOURCE/'baked'/f'{id}.png'; webp=DEST/f'{id}.webp'
    image.save(png,optimize=True)
    subprocess.run(['cwebp','-quiet','-lossless','-exact','-z','6',str(png),'-o',str(webp)],check=True)
    ox=-(w+2*pad)/2; oy=-(h+pad)
    receipt.append({'id':id,'cell':[row,col],'bbox':list(bbox),'logicalWidth':w+2*pad,'logicalHeight':h+2*pad,'ox':ox,'oy':oy,'artWidth':w,'artHeight':h,'sourceSha256':sha(png),'runtimeSha256':sha(webp),'bytes':webp.stat().st_size})
(SOURCE/'baked'/'manifest.json').write_text(json.dumps({'schema':'pixel-isekai.town-life.v1','hdScale':3,'originalSha256':sha(ATLAS),'assets':receipt},indent=2)+'\n')
print(len(receipt),'assets,',sum(a['bytes'] for a in receipt),'runtime bytes')
