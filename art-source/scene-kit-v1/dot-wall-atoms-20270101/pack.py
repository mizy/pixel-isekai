"""Pack original generated 2D game artwork into independently replaceable
transparent 1x/4x atoms. Higher-density art is downsampled directly from the
original source cell, never reconstructed by enlarging 1x art."""
from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np,hashlib,json
root=Path(__file__).parent
specs={
 'windows':[
 ('teal-lancet','青晶尖拱窗','window','青晶与米色石框',48,[1.3,.48,1.40,1.40]),
 ('brass-oculus','黄铜星轮圆窗','window','黄铜与琉璃',48,[1.3,.48,1.40,1.40]),
 ('amber-lattice','琥珀木格窗','window','木构与琥珀玻璃',48,[1.3,.48,1.40,1.40]),
 ('rose-twin-arch','蔷薇双拱窗','window','白木与粉紫彩玻',48,[1.3,.48,1.40,1.40])],
 'details':[
 ('ivory-pilaster','象牙雕花壁柱','post','浅色石材',53,[.05,.05,2.85,2.85]),
 ('oak-frieze','橡木雕纹横梁','trim','蜂蜜橡木',56,[1.05,-0.00,1.9,1.9]),
 ('floral-lintel','花纹石拱楣','wall-lintel','浅色石材',56,[1.05,.05,1.9,1.9]),
 ('book-sign','书纹公会吊牌','sign','铜与木',48,[2.05,.35,1.45,1.45])],
}
parts=[];sources=[];modules=[];checks={}
for sheet,defs in specs.items():
 src=root/'source'/f'{sheet}.png';im=Image.open(src).convert('RGBA');W,H=im.size;sha=hashlib.sha256(src.read_bytes()).hexdigest()
 a0=np.array(im)[:,:,3];assert (a0==0).mean()>.10,(sheet,'not truly transparent')
 for i,(slug,label,slot,material,desired,box) in enumerate(defs):
  x,y=i%2,i//2;cell=im.crop((x*W//2,y*H//2,(x+1)*W//2,(y+1)*H//2));a=np.array(cell);opaque=a[:,:,3]>=125
  lab,_=ndimage.label(opaque);sizes=np.bincount(lab.ravel());sizes[0]=0;assert sizes.max()>100
  support=ndimage.binary_dilation(sizes[lab]>=max(16,sizes.max()*.008),iterations=2)
  a[:,:,3]=np.where(support,a[:,:,3],0);a[a[:,:,3]<16]=0;a[a[:,:,3]==0,:3]=0
  clean=Image.fromarray(a);b=clean.getbbox();assert b and min(b[0],b[1],cell.width-b[2],cell.height-b[3])>0,(slug,'clipped',b)
  crop=clean.crop(b);logical=min(desired,max(crop.size)//4)
  # Preserve original aspect ratio. For a genuine 4x layer both output dimensions
  # must be <= the independently extracted source crop.
  scale=logical/max(crop.size);w=max(1,int(crop.width*scale));h=max(1,int(crop.height*scale))
  assert w*4<=crop.width and h*4<=crop.height,(slug,crop.size,w,h)
  for d in (1,4):
   canvas=Image.new('RGBA',(64*d,64*d));pic=crop.resize((w*d,h*d),Image.Resampling.LANCZOS)
   offset=((64-w)//2*d,(64-h)//2*d);canvas.alpha_composite(pic,offset)
   assert canvas.getchannel('A').getextrema()[0]==0 and canvas.getbbox()
   canvas.save(root/f'{slug}-{d}x.png')
  atom_id='dot-'+slug
  meta={'id':atom_id,'name':label,'slot':slot,'material':material,'source':f'source/{sheet}.png','sourceSha256':sha,'cell':i,'crop':list(b),'sourceSize':list(crop.size),'logicalCanvas':[64,64],'logicalSize':[w,h],'anchor':[32,32],'density':[1,4],'art1x':f'{slug}-1x.png','art4x':f'{slug}-4x.png','targetLogicalMax':desired,'actualLogicalMax':logical,'runtimeIntegrated':False,'note':'Front wall visual component only; physical openings/collision not inferred.'}
  parts.append(meta)
  sources.append({'id':atom_id,'label':label,'group':'原子 · 墙体部件','slot':slot,'material':material,'source':f'art-source/scene-kit-v1/{root.name}/{slug}-4x.png'})
  # two real compatible scene wall applications from base atom library.
  for wall,wallname in [('frame','木构墙'),('stone','砌石墙')]:
   modules.append({'id':f'dot-{slug}-{wall}','label':wallname+' · '+label,'group':'原子 · 墙体复用样例','slot':'decorated-wall','w':4,'h':3,'parts':[{'ref':wall,'box':[0,0,4,3]},{'ref':atom_id,'box':box,'swap':slot=='window'}]})
(root/'asset-manifest.json').write_text(json.dumps({'scope':'asset-only','batch':'wall-atoms-1','sourceDensity':'actual downsampled master not enlarged production image','items':parts,'reuse':'8 original atoms, 16 wall combinations are not additional atoms; no gameplay registration'},ensure_ascii=False,indent=2)+'\n')
(root/'kit.json').write_text(json.dumps({'schema':1,'seed':20270102,'groups':[],'kit':{'sources':sources,'modules':modules}},ensure_ascii=False,indent=2)+'\n')
print('packed',len(parts),'true transparent HD atoms,',len(modules),'assembly examples')
