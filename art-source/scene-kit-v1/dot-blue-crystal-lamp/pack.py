"""Split generated original artwork into three independent transparent layers.
Only crop, resize, align and adjust separate emission weight; no baked wall."""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy import ndimage
import json
r=Path(__file__).parent;im=Image.open(r/'source.png').convert('RGBA');W,H=im.size
def crop(i,solid):
 x,y=i%2,i//2;c=im.crop((x*W//2,y*H//2,(x+1)*W//2,(y+1)*H//2));a=np.array(c)
 if solid:
  lb,_=ndimage.label(a[:,:,3]>120);sz=np.bincount(lb.ravel());sz[0]=0;support=ndimage.binary_dilation(lb==sz.argmax(),iterations=3)
  a[:,:,3]=np.where(support,a[:,:,3],0);a[a[:,:,3]<20]=0
 else:a[a[:,:,3]<15]=0
 a[a[:,:,3]==0,:3]=0
 out=Image.fromarray(a);return out.crop(out.getbbox())
def fit(im,height,center,density=1):
 w=round(im.width*height/im.height*density);h=height*density
 assert w<=im.width and h<=im.height,(im.size,w,h,'no upscaling')
 im=im.resize((w,h),Image.Resampling.LANCZOS)
 out=Image.new('RGBA',(96*density,96*density));out.alpha_composite(im,(round(center[0]*density-im.width/2),round(center[1]*density-im.height/2)));return out
frame=fit(crop(1,True),78,(47,48));core=fit(crop(2,True),22,(59,61));glow=fit(crop(3,False),51,(59,61))
a=np.array(glow);a[:,:,3]=(a[:,:,3].astype(float)*.46).astype('uint8');a[a[:,:,3]==0,:3]=0;glow=Image.fromarray(a)
for name,pic in [('frame',frame),('core',core),('glow',glow)]:
 assert pic.getbbox() and pic.getchannel('A').getextrema()[0]==0;pic.save(r/(name+'.png'))
unlit=core.copy();unlit.alpha_composite(frame);unlit.save(r/'unlit.png')
lit=glow.copy();lit.alpha_composite(core);lit.alpha_composite(frame);lit.save(r/'lit.png')
assert frame.getpixel((59,61))[3]<100 and core.getpixel((59,61))[3]>130
frameHD=fit(crop(1,True),78,(47,48),4);coreHD=fit(crop(2,True),22,(59,61),4);glowHD=fit(crop(3,False),51,(59,61),4)
a=np.array(glowHD);a[:,:,3]=(a[:,:,3].astype(float)*.46).astype('uint8');a[a[:,:,3]==0,:3]=0;glowHD=Image.fromarray(a)
for n,pic in [('frame',frameHD),('core',coreHD),('glow',glowHD)]:
 assert pic.size==(384,384) and pic.getchannel('A').getextrema()[0]==0;pic.save(r/(n+'-4x.png'))
assert frameHD.getpixel((236,244))[3]<100 and coreHD.getpixel((236,244))[3]>130
master=glowHD.copy();master.alpha_composite(coreHD);master.alpha_composite(frameHD);master.save(r/'lit-4x.png')
meta={'id':'dot-blue-crystal-lamp','type':'scene-atom-kit','renderCanvas':[96,96],'sourceCanvas4x':[384,384],'densities':[1,4],'sourcePixels':{name:list(crop(i,solid).size) for name,i,solid in [('frame',1,True),('core',2,True),('glow',3,False)]},'wallAttachment':[24,16],'emitterAnchor':[59,61],'layersBackToFront':['glow','core','frame'],'optional':['glow'],'parts':[{ 'id':'dot-lamp-frame','file':'frame.png','slot':'light-frame'},{'id':'dot-lamp-core','file':'core.png','slot':'light-core'},{'id':'dot-lamp-glow','file':'glow.png','slot':'light-glow'}],'notes':'Only independent candidate visual artwork and optional emissive overlay; no runtime light, collision, or placement integration.'}
for x in meta['parts']:x['sourceHD']=x['file'].replace('.png','-4x.png')
(r/'asset.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
base='art-source/scene-kit-v1/dot-blue-crystal-lamp/'
sources=[dict(id=x['id'],label=label,group='室内原子 · 蓝晶壁灯',slot=x['slot'],material=material,source=base+x['sourceHD']) for x,label,material in zip(meta['parts'],['蓝晶壁灯铜木框','蓝晶可替换灯芯','独立青色光晕'],['铜与木','晶体','魔法光'])]
modules=[dict(id='dot-lamp-'+mode,label='蓝晶壁灯·'+('点亮' if mode=='lit' else '熄灭'),group='室内原子 · 组合验证',slot='light',w=2,h=2,parts=[dict(ref='dot-lamp-'+k,box=[0,0,2,2],swap=k!='glow') for k in keys]) for mode,keys in [('unlit',['core','frame']),('lit',['glow','core','frame'])]]
modules += [dict(id='dot-lamp-wall-'+id,label=name,group='室内原子 · 复用验证',slot='decorated-wall',w=4,h=3,parts=[dict(ref=wall,box=[0,0,4,3]),dict(ref='dot-lamp-'+mode,box=[1.38,.48,1.05,1.05])]) for id,name,wall,mode in [('timber','木构墙·熄灯','frame','unlit'),('stone','砌石墙·亮灯','stone','lit')]]
(r/'kit.json').write_text(json.dumps({'schema':1,'seed':20270101,'groups':[],'kit':{'sources':sources,'modules':modules}},ensure_ascii=False,indent=2)+'\n')
