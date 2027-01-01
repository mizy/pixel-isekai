from pathlib import Path
from PIL import Image,ImageOps
from hashlib import sha256
import json,sys
p=Path(__file__).resolve().parent;s=p/'source';repo=p.parents[2]
meta=json.loads((p/'parts-receipt.json').read_text()) if (p/'parts-receipt.json').exists() else {}
actor=sys.argv[1]
f=s/('farmer-alpha.png' if actor=='farmer' else 'child-original.png')
im=Image.open(f).convert('RGBA');w,h=im.size
assert im.getchannel('A').getextrema()[0]==0,'original needs true transparency'
cells=[('head-down',0,0),('head-right',1,0),('head-up',2,0),('head-se',0,1),('head-ne',1,1),('torso-down',2,1),('torso-right',0,2),('torso-up',1,2),('hoe' if actor=='farmer' else 'ball',2,2)]
for name,i,j in cells:
 rect=(w*i//3,h*j//3,w*(i+1)//3,h*(j+1)//3)
 c=im.crop(rect);b=c.getchannel('A').point(lambda a:255 if a>=32 else 0).getbbox();assert b
 c=c.crop(b);source_size=c.size
 if name.startswith('head'):
  if actor=='child' and name=='head-se':c=ImageOps.mirror(c) # left-forward original perspective becomes southeast
  size=({'head-down':(57,38),'head-right':(53,38),'head-up':(54,36),'head-se':(56,38),'head-ne':(54,37)} if actor=='farmer' else {'head-down':(41,34),'head-right':(38,34),'head-up':(40,33),'head-se':(41,34),'head-ne':(39,33)})[name]
  pivot=(.50,.96)
 elif name.startswith('torso'):
  # retain the actual generated garment center, not its sleeve extensions: the sleeves move as the native skeleton arm parts
  a=.20 if name=='torso-right' else .19
  left=round(c.width*a);right=round(c.width*(1-a))
  c=c.crop((left,0,right,c.height))
  size=({'torso-down':(27,26),'torso-right':(21,26),'torso-up':(27,26)} if actor=='farmer' else {'torso-down':(22,19),'torso-right':(17,19),'torso-up':(22,19)})[name]
  pivot=(.50,.91)
 elif name=='ball':
  size=(13,13);pivot=(.50,.50)
 else:
  # Align original diagonally drawn hoe shaft vertically for native rotation/anchoring.
  # Shaft from bottom-left to upper-right; PIL positive counterclockwise rotates upper-right toward the top.
  ang=35
  c=c.rotate(ang,resample=Image.Resampling.BICUBIC,expand=True)
  q=c.getchannel('A').point(lambda a:255 if a>=32 else 0).getbbox();c=c.crop(q)
  size=(round(c.width*58/c.height),58);pivot=(2.6/(size[0]),30.0/(size[1]))
 img=Image.new('RGBA',(size[0]+4,size[1]+4));img.paste(c.resize(size,Image.Resampling.BOX),(2,2));img.save(s/(actor+'-'+name+'.png'))
 meta[actor+'-'+name]={'source':f.name,'sha256':sha256(f.read_bytes()).hexdigest(),'sourceBounds':rect,'subBounds':b,'sourceSize':source_size,'size':img.size,'pivot':[2+size[0]*pivot[0],2+size[1]*pivot[1]]}
# Source actual existing crop tile from a registered original mature vegetable strip.
raw=repo/'public/assets/ai/env/farm-vegetable-rows/mature-v1.webp';c=Image.open(raw).convert('RGBA').crop((0,0,48,48));b=c.getchannel('A').point(lambda a:255 if a>=24 else 0).getbbox();c=c.crop(b)
crop=c.resize((18,18),Image.Resampling.BOX);crop.save(s/'mature-crop.png')
meta['mature-crop']={'source':str(raw.relative_to(repo)),'sha256':sha256(raw.read_bytes()).hexdigest(),'sourceBounds':[0,0,48,48],'subBounds':b,'size':crop.size,'pivot':[9,10]}
(p/'parts-receipt.json').write_text(json.dumps(meta,indent=2)+'\n')
# Reuse the full original front image and garment for a 512×512 alpha portrait.
head=im.crop((0,0,w//3,h//3));b=head.getchannel('A').point(lambda a:255 if a>=32 else 0).getbbox();head=head.crop(b)
torso=im.crop((w*2//3,h//3,w,h*2//3));b=torso.getchannel('A').point(lambda a:255 if a>=32 else 0).getbbox();torso=torso.crop(b)
head.thumbnail((390,310),Image.Resampling.LANCZOS);torso.thumbnail((275,235),Image.Resampling.LANCZOS)
portrait=Image.new('RGBA',(512,512));portrait.alpha_composite(torso,((512-torso.width)//2,277));portrait.alpha_composite(head,((512-head.width)//2,17));portrait.save(s/(actor+'-portrait.png'))
# Original actual HERB_SOIL tile #14 of the 8-column HD tileset.
tile=repo/'public/assets/ai/env/tileset.png';t=Image.open(tile).convert('RGBA')
n=t.width//8;rect=(6*n,n,7*n,2*n);patch=t.crop(rect).resize((24,24),Image.Resampling.BOX);soil=Image.new('RGBA',(28,28));soil.paste(patch,(2,2));soil.save(s/'soil-patch.png')
meta['soil-patch']={'source':str(tile.relative_to(repo)),'sha256':sha256(tile.read_bytes()).hexdigest(),'sourceBounds':rect,'size':soil.size,'pivot':[14,14]}
(p/'parts-receipt.json').write_text(json.dumps(meta,indent=2)+'\n')
