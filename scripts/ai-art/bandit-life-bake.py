"""Reproducible transparent sprites from the original camp and wolf forest atlas."""
import hashlib,json,math,sys
from pathlib import Path
from PIL import Image,ImageChops,ImageStat
root=Path(sys.argv[1]);dest=Path(sys.argv[2]);dest.mkdir(parents=True,exist_ok=True)
(root/'baked').mkdir(exist_ok=True)
source=root/'original-atlas.png';im=Image.open(source).convert('RGBA')
assert im.size==(1254,1254)
# Each generated sprite is separated by transparent gutters; use whole sprite
# bounds, never arbitrarily crop a roof or flatten the tent geometry.
cfg=(
 ('river-bivouac',(0,0,425,470),24,'tent'),
 ('creek-bivouac',(425,0,850,470),24,'tent'),
 ('bandit-bivouac',(850,0,1254,470),24,'tent'),
 ('collapsed-tent',(0,500,425,840),26,'ground'),
 ('dark-hearth',(425,500,850,840),14,'ground'),
 ('broken-twigs',(850,500,1254,840),16,'ground'),
 ('wagon-ruts',(0,860,425,1254),18,'ground'),
 ('sparse-leaves',(425,860,850,1254),13,'ground'),
 ('root-shadows',(850,860,1254,1254),18,'ground')
)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
out=[]
for id,b,w,kind in cfg:
 x0,y0,_,_=b
 cell=im.crop(b);a=cell.getchannel('A').point(lambda x:0 if x<16 else x)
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
 out.append(dict(id=id,kind=kind,sourceBBox=[x0+box[0],y0+box[1],box[2]-box[0],box[3]-box[1]],artWidth=w,artHeight=h,logicalWidth=w+4,logicalHeight=h+4,ox=-(w+4)/2,oy=-(h+2) if kind in ('building','tent') else -(h+4)/2,sourceSha256=sha(png),runtimeSha256=sha(webp),alphaExact=True,compositePSNR=psnr,bytes=webp.stat().st_size))
(root/'baked'/'manifest.json').write_text(json.dumps(dict(schema='pixel-isekai.bandit-life.v1',hdScale=3,originalSha256=sha(source),assets=out),indent=2)+'\n')
print('9 assets',sum(a['bytes'] for a in out),'runtime bytes',[(a['id'],a['logicalWidth'],a['logicalHeight'],a['compositePSNR']) for a in out])
