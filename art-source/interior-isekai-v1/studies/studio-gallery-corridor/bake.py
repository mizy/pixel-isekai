"""Bake the new 3x paper-world hallway asset atlas without changing any existing source."""
import hashlib,json,sys
from pathlib import Path
from PIL import Image
root=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parent
dest=root/'baked';dest.mkdir(exist_ok=True)
source=root/'original-atlas.png';im=Image.open(source).convert('RGBA');assert im.size==(1536,1024)
spec=[('gallery_hook_strip',0,0,42,'wall-decor'),('gallery_rail_end',1,0,26,'low-prop'),('gallery_sealed_basket',2,0,28,'prop'),('gallery_puppet_plinth',0,1,34,'furniture'),('gallery_velvet_stand',1,1,44,'furniture'),('gallery_torn_sheet',2,1,34,'wall-decor')]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
assets=[]
for name,c,r,w,kind in spec:
 bounds=(c*512,r*512,(c+1)*512,(r+1)*512)
 cell=im.crop(bounds);alpha=cell.getchannel('A').point(lambda v:0 if v<16 else v);cell.putalpha(alpha)
 bb=alpha.getbbox();assert bb and all(v>12 for v in bb[:2]) and bb[2]<500 and bb[3]<500
 crop=cell.crop(bb);h=round(w*crop.height/crop.width)
 sprite=crop.resize((w*3,h*3),Image.Resampling.LANCZOS);sprite.putalpha(sprite.getchannel('A').point(lambda v:0 if v<5 else v))
 out=Image.new('RGBA',((w+4)*3,(h+4)*3));out.paste(sprite,(6,6));alpha=out.getchannel('A')
 for r0 in [(0,0,out.width,6),(0,out.height-6,out.width,out.height),(0,0,6,out.height),(out.width-6,0,out.width,out.height)]:assert alpha.crop(r0).getbbox() is None
 file=name+'.png';out.save(dest/file,optimize=True)
 assets.append({'id':name,'kind':kind,'sourceBBox':[bounds[0]+bb[0],bounds[1]+bb[1],bb[2]-bb[0],bb[3]-bb[1]],'logicalWidth':w+4,'logicalHeight':h+4,'artWidth':w,'artHeight':h,'pad':2,'anchor':{'x':w//2+2,'y':h+2},'file':file,'hdScale':3,'collision':'not-defined','sourceSha256':sha(dest/file)})
manifest={'schema':'pixel-isekai.studio-gallery-corridor-art.v1','scope':'offline-art-study-only','originalSha256':sha(source),'assets':assets}
(dest/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print([(a['id'],a['logicalWidth'],a['logicalHeight']) for a in assets])
