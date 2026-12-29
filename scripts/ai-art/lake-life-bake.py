"""Bake distinct fishing cottages and low shore work details from original PNG."""
import hashlib,json,math,sys
from pathlib import Path
from PIL import Image,ImageChops,ImageStat
root=Path(sys.argv[1]);dest=Path(sys.argv[2]);dest.mkdir(parents=True,exist_ok=True)
(root/'baked').mkdir(exist_ok=True)
source=root/'original-atlas.png';im=Image.open(source).convert('RGBA');assert im.size==(1312,1199)
cfg=(('patched-fisher-cottage',134,'building'),('cedar-fisher-cottage',122,'building'),('teal-fisher-cottage',122,'building'),
 ('flat-fishing-net',26,'ground'),('rope-and-floats',20,'ground'),('fish-drying-tray',22,'ground'),
 ('covered-fish-basket',19,'ground'),('plank-repair',15,'ground'),('water-foam',18,'ground'))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
assets=[]
for i,(id,w,kind) in enumerate(cfg):
 r,c=divmod(i,3)
 xs=[0,437,875,1312];ys=[0,525,885,1199] # measured transparent row gaps
 x0,y0,x1,y1=xs[c],ys[r],xs[c+1],ys[r+1]
 cell=im.crop((x0,y0,x1,y1));a=cell.getchannel('A').point(lambda x:0 if x<16 else x);cell.putalpha(a);b=a.getbbox();assert b
 crop=cell.crop(b);h=round(crop.height/crop.width*w)
 sprite=crop.resize((w*3,h*3),Image.Resampling.LANCZOS);sprite.putalpha(sprite.getchannel('A').point(lambda x:0 if x<5 else x))
 padded=Image.new('RGBA',((w+4)*3,(h+4)*3));padded.paste(sprite,(6,6))
 png=root/'baked'/f'{id}.png';webp=dest/f'{id}.webp'
 padded.save(png,optimize=True);padded.save(webp,'WEBP',lossless=kind!='building',quality=94 if kind=='building' else 100,method=6,exact=True)
 actual=Image.open(webp).convert('RGBA');assert ImageChops.difference(padded.getchannel('A'),actual.getchannel('A')).getbbox() is None
 bg=Image.new('RGBA',padded.size,(55,83,39,255));aa=Image.alpha_composite(bg,padded).convert('RGB');bb=Image.alpha_composite(bg,actual).convert('RGB')
 mse=sum(x*x for x in ImageStat.Stat(ImageChops.difference(aa,bb)).rms)/3;psnr=None if mse==0 else round(10*math.log10(255*255/mse),2)
 assert (kind=='building' and (psnr is None or psnr>34)) or (kind=='ground' and mse==0)
 assets.append(dict(id=id,kind=kind,sourceBBox=[x0+b[0],y0+b[1],b[2]-b[0],b[3]-b[1]],artWidth=w,artHeight=h,logicalWidth=w+4,logicalHeight=h+4,ox=-(w+4)/2,oy=-(h+2) if kind=='building' else -(h+4)/2,sourceSha256=sha(png),runtimeSha256=sha(webp),alphaExact=True,compositePSNR=psnr,bytes=webp.stat().st_size))
(root/'baked'/'manifest.json').write_text(json.dumps(dict(schema='pixel-isekai.lake-life.v1',hdScale=3,originalSha256=sha(source),assets=assets),indent=2)+'\n')
print('9 assets',sum(a['bytes'] for a in assets),'runtime bytes',[(a['id'],a['logicalWidth'],a['logicalHeight']) for a in assets])
