"""Reproducible transparent sprites from the original ruins and dungeon forecourt atlas."""
import hashlib,json,math,sys
from pathlib import Path
from PIL import Image,ImageChops,ImageStat
root=Path(sys.argv[1]);dest=Path(sys.argv[2]);dest.mkdir(parents=True,exist_ok=True)
(root/'baked').mkdir(exist_ok=True)
source=root/'original-atlas.png';im=Image.open(source).convert('RGBA')
assert im.size==(1536,1024)
# Each generated sprite is separated by transparent gutters; use whole sprite
# bounds, never arbitrarily crop a roof or flatten the stone geometry.
cfg=(
 ('broken-step',(0,0,500,350),22,'ground'),
 ('fractured-mosaic',(510,0,1040,350),24,'ground'),
 ('inscription-shard',(1080,0,1536,350),12,'ground'),
 ('slate-chips',(0,380,430,700),14,'ground'),
 ('paving-transition',(450,380,1040,700),22,'ground'),
 ('arch-foot-shadow',(1060,380,1536,700),22,'ground'),
 ('torch-foot',(0,725,480,1024),11,'ground'),
 ('short-curb',(510,725,1010,1024),18,'ground'),
 ('stone-moss',(1080,725,1536,1024),15,'ground')
)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
out=[]
for id,b,w,kind in cfg:
 x0,y0,_,_=b
 cell=im.crop(b);a=cell.getchannel('A').point(lambda x:0 if x<32 else x)
 cell.putalpha(a);box=a.getbbox();assert box and box[0]>0 and box[1]>0 and box[2]<cell.width and box[3]<cell.height,(id,box,cell.size)
 crop=cell.crop(box);h=round(crop.height/crop.width*w)
 sprite=crop.resize((w*3,h*3),Image.Resampling.LANCZOS);sprite.putalpha(sprite.getchannel('A').point(lambda x:0 if x<5 else x))
 padded=Image.new('RGBA',((w+4)*3,(h+4)*3));padded.paste(sprite,(6,6))
 png=root/'baked'/f'{id}.png';webp=dest/f'{id}.webp';padded.save(png,optimize=True)
 padded.save(webp,'WEBP',lossless=kind!='building',quality=94 if kind=='building' else 100,method=6,exact=True)
 encoded=Image.open(webp).convert('RGBA');assert ImageChops.difference(padded.getchannel('A'),encoded.getchannel('A')).getbbox() is None
 bg=Image.new('RGBA',padded.size,(55,83,39,255));pa=Image.alpha_composite(bg,padded).convert('RGB');pb=Image.alpha_composite(bg,encoded).convert('RGB')
 error=sum(x*x for x in ImageStat.Stat(ImageChops.difference(pa,pb)).rms)/3
 psnr=None if error==0 else round(10*math.log10(255*255/error),2)
 if kind=='building':assert psnr is None or psnr>34
 else:assert error==0
 out.append(dict(id=id,kind=kind,sourceBBox=[x0+box[0],y0+box[1],box[2]-box[0],box[3]-box[1]],artWidth=w,artHeight=h,logicalWidth=w+4,logicalHeight=h+4,ox=-(w+4)/2,oy=-(h+2) if kind=='building' else -(h+4)/2,sourceSha256=sha(png),runtimeSha256=sha(webp),alphaExact=True,compositePSNR=psnr,bytes=webp.stat().st_size))
(root/'baked'/'manifest.json').write_text(json.dumps(dict(schema='pixel-isekai.ruin-life.v1',hdScale=3,originalSha256=sha(source),assets=out),indent=2)+'\n')
print('9 assets',sum(a['bytes'] for a in out),'runtime bytes',[(a['id'],a['logicalWidth'],a['logicalHeight'],a['compositePSNR']) for a in out])
