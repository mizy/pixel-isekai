"""Theme-specific rugs derived from owned project cloth and original room emblems.
No new geometric decal, floor footprint, service, or collision changes."""
from pathlib import Path
from PIL import Image,ImageOps
import numpy as np
import hashlib,json,argparse
args=argparse.ArgumentParser();args.add_argument('--root',type=Path,default=Path('.'));args.add_argument('--out',type=Path,required=True);a=args.parse_args()
root=a.root;out=a.out;out.mkdir(parents=True,exist_ok=True)
paths={k:root/p for k,p in {'cloth':'public/assets/ai/env/farm-road-life/sage-drying-cloth.webp','trim':'public/assets/ai/interiors/morningstar-guild/guild_compass_banner.webp','deer':'public/assets/ai/interiors/moon-deer/tavern_moon_deer_sign.webp','star':'public/assets/ai/interiors/star-tower/tower_celestial_relief.webp','seat':'public/assets/ai/interiors/moon-deer/chair_front.webp'}.items()}
images={k:Image.open(p).convert('RGBA') for k,p in paths.items()}
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
cloth=images['cloth'].crop((22,14,60,28));assert np.array(cloth.getchannel('A')).min()>245
lum=np.array(cloth.convert('L'),dtype=np.float32);lum-=np.median(lum)
thread=np.array(images['trim'].crop((21,20,24,57)).convert('RGB'))
def tile(w,h,phase):
 hh,ww=lum.shape;xs=(np.arange(w)+phase*13)%(2*ww);xs=np.minimum(xs,2*ww-1-xs);ys=(np.arange(h)+phase*7)%(2*hh);ys=np.minimum(ys,2*hh-1-ys);return lum[ys[:,None],xs[None,:]]
def tint(rgb,target):
 x=rgb.astype(np.float32);l=x@np.array([.2126,.7152,.0722]);return np.clip(np.array(target)+.65*(l-np.median(l))[:,:,None]+(x-l[:,:,None])*.15,0,255).astype(np.uint8)
def mask(src,box,color='warm'):
 p=np.array(images[src].crop(box),dtype=np.float32);r,g,b,alpha=p.transpose(2,0,1)
 if color=='warm':m=np.clip((r-b-10)/70,0,1)*np.clip((g-b-1)/48,0,1)
 else:m=np.clip((b-r-9)/40,0,1)*np.clip((b-g+9)/45,0,1)
 p[:,:,3]=alpha*m
 return Image.fromarray(np.clip(p,0,255).astype(np.uint8),'RGBA')
motifs={'deer':mask('deer',(29,43,75,80)), 'moon':mask('deer',(44,36,62,51)), 'lavender':mask('deer',(19,51,35,76),'violet'), 'star':mask('star',(35,40,65,72)), 'orb':mask('star',(59,37,72,50))}
def border(im,target,n):
 w,h=im.size;ww,hh=w-2*n,h-2*n
 if min(ww,hh)<12:return
 def strip(l):i=np.arange(l)%(2*len(thread));i=np.minimum(i,2*len(thread)-1-i);return thread[i]
 side=Image.fromarray(tint(strip(hh),target));top=Image.fromarray(tint(np.rot90(strip(ww),1),target))
 im.paste(side,(n,n));im.paste(ImageOps.mirror(side),(w-n-3,n));im.paste(top,(n,n));im.paste(ImageOps.flip(top),(n,h-n-3))
def motif(im,key,cx,cy,size,grade,opacity):
 p=np.array(motifs[key].resize(size,Image.Resampling.LANCZOS));rgb=tint(p[:,:,:3],grade);alpha=(p[:,:,3].astype(float)*opacity).astype('uint8');im.alpha_composite(Image.fromarray(np.dstack((rgb,alpha)),'RGBA'),(cx-size[0]//2,cy-size[1]//2))
specs={
 'moon-deer':('moon-deer-layout.json',[('tavern_rug_deer_v1',(62,113,113),(171,138,84),'deer'),('tavern_rug_moon_v1',(77,65,104),(164,129,82),'moon')]),
 'star-tower':('star-tower-layout.json',[('tower_rug_astral_v1',(103,88,139),(177,158,110),'star'),('tower_rug_study_v1',(83,117,141),(156,148,113),'study')])}
for room,(layoutf,rows) in specs.items():
 layout=root/'src/world/interiors'/layoutf;data=json.loads(layout.read_text());d=out/room;d.mkdir(exist_ok=True);records=[]
 for i,(id,bg,trim,style) in enumerate(rows):
  rect=data['rugs'][i]['rect'];w,h=rect[2]*3,rect[3]*3
  rgb=np.clip(np.array(bg)+tile(w,h,i)[:,:,None]*.58,0,255).astype(np.uint8);im=Image.fromarray(rgb,'RGB').convert('RGBA')
  border(im,trim,5);border(im,tuple(round(q*.78+14) for q in trim),12 if min(w,h)>80 else 10)
  if style=='deer':
   sz=(round(w*.42),round(w*.34));motif(im,'deer',w//2,h//2,sz,(193,159,101),.85)
   for x in [w//5,w-w//5]:
    for y in [h//6,h-h//6]:motif(im,'lavender',x,y,(18,30),(156,149,184),.68)
  elif style=='moon':
   motif(im,'moon',w//2,h//2,(27,24),(211,184,127),.87)
  elif style=='star':
   motif(im,'star',w//2,h//2,(round(w*.32),round(w*.32)),(218,185,125),.88)
   for x in [24,w-24]:
    for y in [24,h-24]:motif(im,'orb',x,y,(18,18),(195,173,137),.65)
  else:
   for x in [w//4,w//2,3*w//4]:motif(im,'star',x,h//2,(26,26),(180,168,142),.60)
   for x in [22,w-22]:
    for y in [22,h-22]:motif(im,'orb',x,y,(14,14),(180,165,126),.55)
  file=id+'.png';im.save(d/file,optimize=True);records.append({'id':id,'file':file,'rect':rect,'logicalWidth':rect[2],'logicalHeight':rect[3],'sourceSha':sha(d/file),'arrangement':style})
 (d/'provenance.json').write_text(json.dumps({'scope':'theme-specific derived artwork, not runtime registration','room':room,'sources':{str(x.relative_to(root)):sha(x) for x in paths.values()},'layoutSha':sha(layout),'assets':records},indent=2)+'\n')
 (d/'interior-art.json').write_text(json.dumps({'hdScale':3,'scope':'optional-decor-only','assets':[{'id':r['id'],'file':r['file'],'logicalWidth':r['logicalWidth'],'logicalHeight':r['logicalHeight'],'artWidth':r['logicalWidth'],'artHeight':r['logicalHeight'],'pad':0,'anchor':{'x':0,'y':0},'kind':'decorative-rug'} for r in records]},indent=2)+'\n')
 print(room,[(r['id'],r['rect'])for r in records])
