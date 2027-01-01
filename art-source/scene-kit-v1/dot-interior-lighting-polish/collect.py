from pathlib import Path
from PIL import Image,ImageFilter
import json,math,shutil,hashlib,base64,io
import numpy as np
r=Path(__file__).parent;repo=r.parents[2];old=r.parent/'dot-interior-atoms-20270101';m=repo/'art-source/chapter-one/A-interior-plant-polish'
batch=json.loads((r/'build-receipt.json').read_text())['batch'];src=repo/'.verify/scene-v2/assets'/batch
ix=json.loads((src/'index.json').read_text())
mods=json.loads((r/'kit.json').read_text())['kit']['modules']
shadow=json.loads((r/'asset-manifest.json').read_text())
meta={x['id']:x for x in shadow['items']}
coverage={}
for a in mods:
 f='kit-'+a['id']+'.png';shutil.copyfile(src/f,r/'preview'/f)
for name in ['dot-reading-nook','dot-resident-study']:
 before=Image.open(old/'preview'/f'kit-{name}.png').convert('RGBA')
 off=Image.open(r/'preview'/f'kit-{name}-shadow-off.png').convert('RGBA')
 on=Image.open(r/'preview'/f'kit-{name}-shadow-on.png').convert('RGBA')
 assert before.tobytes()==off.tobytes(),name
 a,b=np.array(off).astype(int),np.array(on).astype(int);changed=np.any(a!=b,axis=2);loss=(a[:,:,:3]-b[:,:,:3]).mean(2)
 assert changed.sum()>10000 and (loss[changed]>0).mean()>.99 and np.count_nonzero(loss>5)>6000
 coverage[name]={'originalOffPixelExact':True,'changedPixels':int(changed.sum()),'darkenedShare':float((loss[changed]>0).mean()),'meaningfulDarkenedPixels':int(np.count_nonzero(loss>5)),'roomSize':off.size}
# All current original textures still exactly the same.
for x in shadow['items']:
 assert hashlib.sha256((old/x['caster']).read_bytes()).hexdigest()==x['casterSha256']
raw=json.loads((m/'.frames.json').read_text());motion={};D=4;pad=32;fy=232;W=H=384
def atlas(frames,f):
 w,h=frames[0].size;cols=8;tile=Image.new('RGBA',(w*cols,h*math.ceil(len(frames)/cols)))
 for i,img in enumerate(frames):tile.paste(img,((i%cols)*w,(i//cols)*h))
 tile.save(f,lossless=True,method=2,exact=True);assert Image.open(f).convert('RGBA').tobytes()==tile.tobytes()
 return {'file':str(f.relative_to(r)),'count':len(frames),'size':[w,h],'cols':cols}
for ident,rec in raw.items():
 imgs=[Image.open(io.BytesIO(base64.b64decode(x))).convert('RGBA') for x in rec['frames']]
 out=atlas(imgs,r/'preview'/f'{ident}-v2.webp');out['duration']=rec['duration'];shutil.copyfile(m/'preview'/f'{ident}-static.png',r/'preview'/f'{ident}-static.png')
 out['static']=f'preview/{ident}-static.png'
 prior=json.loads((old/'motion-manifest.json').read_text())[ident]
 out['v1']={'file':'../dot-interior-atoms-20270101/'+prior['file'],'count':prior['count'],'duration':prior['duration'],'size':[256,256],'cols':prior['cols']}
 item=meta['dot-ivory-fern' if ident=='fern' else 'dot-wildflower-vase'];ax,ay=item['projectedOffset'];opacity=.27 if ident=='fern' else .25
 masks=[]
 for im in imgs:
  cast=im.getchannel('A').transform((W,H),Image.Transform.AFFINE,(1,-ax/ay,-pad+(ax/ay)*(fy+pad),0,-1/ay,fy+(fy+pad)/ay),resample=Image.Resampling.BICUBIC)
  cast=cast.filter(ImageFilter.GaussianBlur(4)).point(lambda x:round(x*opacity))
  masks.append(cast)
 allA=np.maximum.reduce([np.array(x) for x in masks]);ys,xs=np.where(allA>=1)
 x0=xs.min()//4*4;y0=ys.min()//4*4;x1=math.ceil((xs.max()+1)/4)*4;y1=math.ceil((ys.max()+1)/4)*4
 crop=[int((x0-pad)//4),int((y0-pad)//4),int((x1-x0)//4),int((y1-y0)//4)]
 sh=[]
 for a in masks:
  q=Image.new('RGBA',(x1-x0,y1-y0),(32,37,49,0));q.putalpha(a.crop((x0,y0,x1,y1)));sh.append(q)
 out['cast']=atlas(sh,r/'preview'/f'{ident}-cast.webp');out['cast']['rect']=crop
 # At frame zero the projected shadow, placed in identical coordinates, is bit exact
 # to the independent static cast mask before cropping.
 rec0=item['cast']; orig=Image.open(r/rec0['art4x']).convert('RGBA')
 original=Image.new('RGBA',(W,H));a,b,c,d=rec0['rect'];original.paste(orig,(a*4+pad,b*4+pad))
 now=Image.new('RGBA',(W,H));now.paste(sh[0],(x0,y0))
 assert original.getchannel('A').tobytes()==now.getchannel('A').tobytes(),ident
 out['cast']['staticSourceAlphaExact']=True
 motion[ident]=out
 # native contact sheets at actual peak zones, preserved for visual review
 pts=[0,round(rec['count']*.22),round(rec['count']*.45),round(rec['count']*.72)]
 sheet=Image.new('RGBA',(4*256,256),(40,48,53,255))
 for j,i in enumerate(pts):sheet.alpha_composite(imgs[i],(j*256,0))
 sheet.convert('RGB').save(r/'preview'/f'{ident}-phases.png')
rooms={}
for name in ['dot-reading-nook','dot-resident-study']:
 q=next(x for x in ix['pieces'] if x['id']=='kit-'+name+'-shadow-on')
 spots={}
 for ident,ref in [('fern','dot-ivory-fern'),('flowers','dot-wildflower-vase')]:
  layer=next(x for x in q['layers'] if x['ref']==ref)
  x,y,w,h=layer['box']
  rect=motion[ident]['cast']['rect'];dx,dy,sw,sh=rect
  shadowBox=[round(x+dx*w/64),round(y+dy*h/64),round(sw*w/64),round(sh*h/64)]
  spots[ident]={'objectBox':layer['box'],'castBox':shadowBox}
 rooms[name]={'off':f'preview/kit-{name}-shadow-off.png','on':f'preview/kit-{name}-shadow-on.png','motion':f'preview/kit-{name}-shadow-motion.png','spots':spots}
(r/'review-manifest.json').write_text(json.dumps(dict(rooms=rooms,motion=motion,coverage=coverage),ensure_ascii=False,indent=2)+'\n')
print('actual room QA',coverage)
