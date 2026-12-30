"""Derived, new 3x guild rug material candidates (not an ImageGen original).

The weave comes from the existing original farm cloth material; trim and
embroidery come from the original guild banner. No added geometric symbols,
external assets, game state, floor footprint or gameplay change.
"""
from pathlib import Path
from PIL import Image,ImageOps
import numpy as np
import hashlib,json
import argparse
p=argparse.ArgumentParser();p.add_argument('--root',type=Path,default=Path('.'));p.add_argument('--out',type=Path,required=True);a=p.parse_args()
a.out.mkdir(parents=True,exist_ok=True)
root=a.root
cloth_path=root/'public/assets/ai/env/farm-road-life/sage-drying-cloth.webp'
banner_path=root/'public/assets/ai/interiors/morningstar-guild/guild_compass_banner.webp'
layout_path=root/'src/world/interiors/morningstar-guild-layout.json'
cloth=Image.open(cloth_path).convert('RGBA');banner=Image.open(banner_path).convert('RGBA')
layout=json.loads(layout_path.read_text())
def sha(x):return hashlib.sha256(x.read_bytes()).hexdigest()
# Only opaque inside weave; no loose cloth silhouette, printed stain, plant
# decoration or floor sample. Reflect source pixels to avoid texture seams.
tex=cloth.crop((22,14,60,28))
assert np.array(tex.getchannel('A')).min()>245
lum=np.array(tex.convert('L'),dtype=np.float32);lum-=np.median(lum)
def tile_lum(t,w,h,xphase=0,yphase=0):
    hh,ww=t.shape
    xs=(np.arange(w)+xphase)%(2*ww);xs=np.minimum(xs,2*ww-1-xs)
    ys=(np.arange(h)+yphase)%(2*hh);ys=np.minimum(ys,2*hh-1-ys)
    return t[ys[:,None],xs[None,:]]
# These are physically existing thread samples from the guild badge graphic.
rawtrim=banner.crop((20,19,25,59)).convert('RGB')
trimarr=np.asarray(rawtrim,dtype=np.float32)
trimL=trimarr@np.array([.2126,.7152,.0722])
# Pick the inner four columns of the original gold edge, including shade.
thread=np.array(banner.crop((21,20,24,57)).convert('RGB'))
# Gold-only emblem mask retains the actual antialias and texture, suppresses
# the original surrounding blue cloth rather than inserting a rectangular stamp.
def emblem(box):
    pix=np.array(banner.crop(box),dtype=np.float32)
    r,g,b,alpha=[pix[:,:,i] for i in range(4)]
    warmth=np.clip((r-b-11)/74,0,1)*np.clip((g-b-4)/49,0,1)
    pix[:,:,3]=alpha*warmth
    return Image.fromarray(np.clip(pix,0,255).astype(np.uint8),'RGBA')
compass=emblem((24,24,57,58));flower=emblem((33,61,48,72))
def tint(rgb,target):
    x=rgb.astype(np.float32)
    l=x@np.array([.2126,.7152,.0722])
    centered=l-np.median(l)
    return np.clip(np.array(target)[None,None,:]+centered[:,:,None]*.62+(x-l[:,:,None])*.20,0,255).astype(np.uint8)
def repeat_trim(length,flip=False):
    strip=np.flipud(thread) if flip else thread
    ys=np.arange(length)%(2*len(strip));ys=np.minimum(ys,2*len(strip)-1-ys)
    return strip[ys]
def place_border(im,target,distance):
    w,h=im.size;ww=w-2*distance;hh=h-2*distance
    if min(ww,hh)<12:return
    left=Image.fromarray(tint(repeat_trim(hh),target))
    right=ImageOps.mirror(left)
    top=Image.fromarray(tint(np.rot90(repeat_trim(ww),1),target))
    bottom=ImageOps.flip(top)
    im.paste(left,(distance,distance));im.paste(right,(w-distance-3,distance))
    im.paste(top,(distance,distance));im.paste(bottom,(distance,h-distance-3))
def place_motif(im,imotif,x,y,size,opacity,grade):
    s=imotif.resize(size,Image.Resampling.LANCZOS)
    data=np.array(s);rgb=tint(data[:,:,:3],grade)
    rgba=np.dstack((rgb,(data[:,:,3].astype(float)*opacity).astype(np.uint8)))
    im.alpha_composite(Image.fromarray(rgba,'RGBA'),(x-size[0]//2,y-size[1]//2))
# Three genuinely different rug arrangements using the same guild visual language.
specs=[
 ('guild_rug_compass_v1',(57,88,136),(178,143,77),'center'),
 ('guild_rug_map_v1',(97,111,143),(182,151,95),'corners'),
 ('guild_rug_waiting_v1',(65,102,126),(160,137,95),'petals'),
]
records=[]
for i,(name,base,trim,style) in enumerate(specs):
    rect=layout['rugs'][i]['rect'];w,h=rect[2]*3,rect[3]*3
    # A printed pattern should not overpower characters. Dampen weave variation;
    # the main pattern is from the actual original guild badge.
    var=tile_lum(lum,w,h,xphase=13*i,yphase=7*i)*.55
    rgb=np.clip(np.array(base)[None,None,:]+var[:,:,None],0,255).astype(np.uint8)
    im=Image.fromarray(rgb,'RGB').convert('RGBA')
    # Embed two small woven edge passes sampled from original trim, not flat lines.
    place_border(im,trim,5)
    place_border(im,tuple(int(v*.82+12) for v in trim),12)
    if style=='center':
       size=round(min(w,h)*.46);place_motif(im,compass,w//2,h//2,(size,size),.88,(206,173,106))
    elif style=='corners':
       for x in (23,w-23):
          for y in (23,h-23):
             place_motif(im,flower,x,y,(24,18),.75,(193,162,108))
    else:
       for x in (w//4,w//2,3*w//4):
          place_motif(im,flower,x,h//2,(27,20),.67,(186,157,111))
    filename=name+'.png';im.save(a.out/filename,optimize=True)
    # runtime is unregistered, printable PNG retained; logical rect unchanged.
    records.append({'id':name,'file':filename,'rect':rect,'logicalWidth':rect[2],'logicalHeight':rect[3],'pixels':[w,h],'sourceSha':sha(a.out/filename),'arrangement':style})
rec={'scope':'derived artwork candidate; not runtime registered; no ImageGen original claimed','sources':{str(cloth_path.relative_to(root)):sha(cloth_path),str(banner_path.relative_to(root)):sha(banner_path)},'layoutSha':sha(layout_path),'assets':records}
(a.out/'provenance.json').write_text(json.dumps(rec,indent=2)+'\n')
(a.out/'interior-art.json').write_text(json.dumps({'hdScale':3,'scope':'optional-decor-only','assets':[{'id':r['id'],'file':r['file'],'logicalWidth':r['logicalWidth'],'logicalHeight':r['logicalHeight'],'artWidth':r['logicalWidth'],'artHeight':r['logicalHeight'],'pad':0,'anchor':{'x':0,'y':0},'kind':'decorative-rug'} for r in records]},indent=2)+'\n')
print(json.dumps(rec,indent=2))
