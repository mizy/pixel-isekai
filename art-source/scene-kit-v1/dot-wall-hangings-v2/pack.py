"""Original wall attachments; static only, optional wall-local cast/contact composite."""
from pathlib import Path
from PIL import Image,ImageFilter
import numpy as np
from scipy import ndimage
import hashlib,json,math
r=Path(__file__).parent;src=r/'source/wall-hangings.png';atlas=Image.open(src).convert('RGBA');W,H=atlas.size
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
defs=[('guild-notice','公会告示板','oak, brass, paper'),('herb-garland','悬挂药草束','herbs, cord, oak'),('scribe-scroll','卷轴展示架','parchment, carved wood'),('brass-lantern','黄铜吊灯','brass, honey glass')]
items=[];sources=[];modules=[]
def source(id,name,filename,slot):
 sources.append(dict(id=id,label=name,group='原子 · 室内墙挂' if slot=='wall-hanging' else '原子 · 墙面投影',slot=slot,material='original fantasy art',source=f'art-source/scene-kit-v1/{r.name}/{filename}'))
for i,(slug,name,material) in enumerate(defs):
 rect=(i%2*W//2,0 if i<2 else 574,(i%2+1)*W//2,574 if i<2 else H)
 a=np.array(atlas.crop(rect));alpha=a[:,:,3]
 labs,_=ndimage.label(alpha>=128,structure=np.ones((3,3)));sizes=np.bincount(labs.ravel());sizes[0]=0
 support=ndimage.binary_dilation(sizes[labs]>=12,iterations=2)
 cleaned=np.where(support,alpha,0).astype('uint8');cleaned[cleaned<12]=0;cleaned[cleaned>=246]=255
 labs,_=ndimage.label(cleaned>=12,structure=np.ones((3,3)));sizes=np.bincount(labs.ravel());sizes[0]=0;cleaned[sizes[labs]<12]=0
 a[:,:,3]=cleaned;a[cleaned==0]=0
 cell=Image.fromarray(a);bb=cell.getbbox();assert min(bb[0],bb[1],cell.width-bb[2],cell.height-bb[3])>0
 crop=cell.crop(bb);crop.save(r/f'{slug}-raw.png')
 n=min(54,max(crop.size)//4);w,h=[math.floor(v*n/max(crop.size)) for v in crop.size];assert w*4<=crop.width and h*4<=crop.height
 ident='dot-wh-'+slug
 for d in (1,4):
  canvas=Image.new('RGBA',(64*d,64*d));canvas.alpha_composite(crop.resize((w*d,h*d),Image.Resampling.LANCZOS),((64-w)//2*d,5*d));canvas.save(r/f'{slug}-{d}x.png')
 # Project actual alpha onto the nearby vertical wall, not onto the floor.
 caster=Image.open(r/f'{slug}-4x.png').getchannel('A')
 shifted=Image.new('L',caster.size);shifted.paste(caster,(8,10))
 shadow=shifted.filter(ImageFilter.GaussianBlur(4)).point(lambda x:round(x*.30))
 wall=Image.new('RGBA',caster.size,(39,31,46,0));wall.putalpha(shadow)
 wall.save(r/f'shadows/{slug}-4x.png');wall.resize((64,64),Image.Resampling.LANCZOS).save(r/f'shadows/{slug}-1x.png')
 source(ident,name,f'{slug}-4x.png','wall-hanging');source('wh-sh-'+slug,name+'墙面阴影',f'shadows/{slug}-4x.png','wall-shadow')
 items.append(dict(id=ident,name=name,slot='wall-hanging',material=material,source='source/wall-hangings.png',sourceSha256=sha(src),sourceRect=list(rect),crop=list(bb),sourceSize=list(crop.size),logicalSize=[w,h],logicalCanvas=[64,64],mount='top',anchor=[32,5],raw=f'{slug}-raw.png',art1x=f'{slug}-1x.png',art4x=f'{slug}-4x.png',shadow=dict(mount='wall-local',offset=[2,2.5],lightDirection=[-1,-1],art1x=f'shadows/{slug}-1x.png',art4x=f'shadows/{slug}-4x.png',casterSha256=sha(r/f'{slug}-4x.png'))))
 for wall in ['frame','stone']:
  obj=dict(ref=ident,box=[.7,.15,2.6,2.6],swap=False)
  for mode in ['off','on']:
   parts=[dict(ref=wall,box=[0,0,4,3],swap=False)]
   if mode=='on':parts.append(dict(ref='wh-sh-'+slug,box=obj['box'],swap=False))
   parts.append(obj)
   modules.append(dict(id=f'{ident}-{wall}-{mode}',label=f'{name} · {wall} · {mode}',group='原子 · 墙挂组合',slot='decorated-wall',w=4,h=3,parts=parts))
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='4 original wall hangings, optional vertical wall shadow, not floor shadow or runtime registration',items=items),ensure_ascii=False,indent=2)+'\n')
(r/'kit.json').write_text(json.dumps(dict(schema=1,seed=20270102,groups=[],kit=dict(sources=sources,modules=modules)),ensure_ascii=False,indent=2)+'\n')
print('4 original atoms, 4 independent wall shadows, 16 native combinations')
