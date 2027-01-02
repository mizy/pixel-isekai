"""Optional shared candidate atlas: exact integer crops, no resampling."""
from pathlib import Path
import json,hashlib,math
from PIL import Image
import numpy as np
r=Path(__file__).parent
names=['body-back','body-front','wheel','ore','wood','crystal','shadow-cast','shadow-contact']
rows=[]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
for d in (1,4):
 files=[]
 for name in names:
  p=r/'parts'/f'{name}-{d}x.png';im=Image.open(p).convert('RGBA');a=im.getchannel('A');x,y,xx,yy=a.getbbox();tile=im.crop((x,y,xx,yy));files.append((name,p,im,tile,[x,y,xx,yy]))
 # Fixed atlas width and shelf order by actual tallest sprites, independent gutters.
 width=128*d;gutter=2*d;posx=posy=height=0;placed=[]
 for name,p,im,t,bbox in sorted(files,key=lambda x:(-x[3].height,-x[3].width,x[0])):
  w,h=t.size;assert w+2*gutter<=width
  if posx+w+2*gutter>width:posy+=height;posx=0;height=0
  placed.append((name,p,im,t,bbox,[posx+gutter,posy+gutter,w,h]));posx+=w+2*gutter;height=max(height,h+2*gutter)
 H=2**math.ceil(math.log2(posy+height));atlas=Image.new('RGBA',(width,H));maps=[]
 for name,p,im,t,bbox,(x,y,w,h) in placed:
  atlas.paste(t,(x,y));maps.append(dict(id=name,rect=[x,y,w,h],sourceOffset=bbox[:2],sourceSize=list(im.size),sourceSha256=sha(p)))
 path=r/'preview'/f'atlas-{d}x.png';atlas.save(path)
 for m in maps:
  x,y,w,h=m['rect'];a=Image.new('RGBA',tuple(m['sourceSize']));a.paste(atlas.crop((x,y,x+w,y+h)),tuple(m['sourceOffset']))
  old=np.array(Image.open(r/'parts'/f"{m['id']}-{d}x.png").convert('RGBA'));new=np.array(a)
  # Fully transparent RGB metadata is not sampled by renderer; alpha and all
  # pixels with nonzero coverage are exactly preserved.
  assert np.array_equal(old[:,:,3],new[:,:,3]);assert np.array_equal(old[old[:,:,3]>0],new[new[:,:,3]>0])
 untrimmed=sum(im.width*im.height*4 for _,_,im,_,_ in files)
 cropped=sum(t.width*t.height*4 for _,_,_,t,_ in files)
 rows.append(dict(density=d,atlasSize=[width,H],rgba8Bytes=width*H*4,untrimmedSeparateRgba8Bytes=untrimmed,tightUnpaddedRgba8Bytes=cropped,uniqueTextures=len(files),atlasSha256=sha(path),paddingPx=gutter,allCoverageAndVisibleBytesExact=True,maps=maps))
(r/'preview/atlas-budget.json').write_text(json.dumps(dict(scope='shared candidate atlas exact trim; theoretical uncompressed GPU base level, no mipmaps/driver overhead/runtime performance claim',rows=rows),indent=2)+'\n');print([(x['density'],x['atlasSize'],x['rgba8Bytes'],x['untrimmedSeparateRgba8Bytes']) for x in rows])
