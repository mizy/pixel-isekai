"""Bake 6 residential town facades from the original transparent 3x2 atlas."""
import hashlib,json,subprocess,sys,math
from pathlib import Path
from PIL import Image,ImageChops,ImageStat
src=Path(sys.argv[1])
dest=Path(sys.argv[2])
dest.mkdir(parents=True,exist_ok=True)
(src/'baked').mkdir(exist_ok=True)
image=Image.open(src/'original-atlas.png').convert('RGBA')
assert image.size==(1536,1024)
# Fixed original town house anchors; only the illustration changes.
# Door X taken from the hand-authored source's closed door relative to each cell.
cfg=(('plum-dormer',132,139,7,7,142,302),
     ('green-herb-home',172,133,7,7,142,145),
     ('indigo-balcony',162,133,7,6,142,255),
     ('terracotta-rainbarrel',130,166,7,7,142,251),
     ('violet-bay-window',130,175,7,7,142,216),
     ('slate-river-cottage',180,171,6,6,130,252))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
receipt=[]
for i,(id,tx,tz,tw,th,cap,doorX) in enumerate(cfg):
 r,c=divmod(i,3); cell=image.crop((c*512,r*512,(c+1)*512,(r+1)*512))
 alpha=cell.getchannel('A').point(lambda a:0 if a<16 else a)
 cell.putalpha(alpha); bbox=alpha.getbbox(); crop=cell.crop(bbox)
 # Preserve proportions and stay inside old facade's ~150px height.
 w=min(cap,round(146*crop.width/crop.height))
 h=round(crop.height/crop.width*w)
 assert w<=cap and h<=146
 crop=crop.resize((w*3,h*3),Image.Resampling.LANCZOS)
 crop.putalpha(crop.getchannel('A').point(lambda a:0 if a<5 else a))
 pad=2; out=Image.new('RGBA',((w+4)*3,(h+4)*3));out.paste(crop,(6,6))
 png=src/'baked'/f'{id}.png';webp=dest/f'{id}.webp'
 out.save(png,optimize=True)
 subprocess.run(['cwebp','-quiet','-q','94','-alpha_q','100','-m','6','-sharp_yuv',str(png),'-o',str(webp)],check=True)
 encoded=Image.open(webp).convert('RGBA')
 assert ImageChops.difference(out.getchannel('A'),encoded.getchannel('A')).getbbox() is None
 bg=Image.new('RGBA',out.size,(55,83,39,255))
 aa=Image.alpha_composite(bg,out).convert('RGB')
 bb=Image.alpha_composite(bg,encoded).convert('RGB')
 mse=sum(v*v for v in ImageStat.Stat(ImageChops.difference(aa,bb)).rms)/3
 psnr=round(10*math.log10(255*255/mse),2)
 assert psnr>38
 # Existing facade ground position is the house footprint center and south edge.
 # Door offset only affects paving's visual apron, never gameplay or solid cells.
 doorOffset=round(((doorX-bbox[0])/ (bbox[2]-bbox[0])-.5)*w,2)
 receipt.append(dict(id=id,footprint=[tx,tz,tw,th],cell=[r,c],bbox=list(bbox),logicalWidth=w+4,logicalHeight=h+4,ox=-(w+4)/2,oy=-(h+2),visualDoorOffset=doorOffset,sourceSha256=sha(png),runtimeSha256=sha(webp),bytes=webp.stat().st_size,alphaExact=True,compositePSNR=psnr))
(src/'baked'/'manifest.json').write_text(json.dumps(dict(schema='pixel-isekai.town-residences.v1',hdScale=3,originalSha256=sha(src/'original-atlas.png'),assets=receipt),indent=2)+'\n')
print(len(receipt),'original house sprites',sum(a['bytes'] for a in receipt),'bytes')
