"""Production texture extraction from original transparent artwork, no fake upsampling."""
from pathlib import Path
from PIL import Image
import numpy as np,json,hashlib
from scipy import ndimage
r=Path(__file__).parent
defs=[
 ('flame-impact','焰金命中','core-atlas.png',(0,0,638,564),0,(334,315),[128,128]),
 ('arcane-charge','星涡蓄力','core-atlas.png',(638,0,1269,552),0,(954,270),[128,128]),
 ('frost-boundary','霜晶范围','core-atlas.png',(0,684,662,1150),-21,None,[128,128]),
 ('legend-loot','金辉掉落','core-atlas.png',(692,550,1269,1240),0,(948,1103),[128,216]),
 ('ember-shards','炽金碎芒','accent-atlas.png',(0,0,768,512),0,None,[128,128]),
 ('arc-wisp','弧光游丝','accent-atlas.png',(768,0,1536,512),0,None,[128,128]),
 ('ice-shard','冰晶飞屑','accent-atlas.png',(0,512,768,1024),0,None,[128,128]),
 ('gold-glint','星芒微光','accent-atlas.png',(768,512,1536,1024),0,None,[128,128])
]
entries=[]
for id,name,file,rect,rot,sourceAnchor,destAnchor in defs:
 f=r/'source'/file;im=Image.open(f).convert('RGBA');assert im.getchannel('A').getextrema()==(0,255) or im.getchannel('A').getextrema()[0]==0
 a=np.array(im.crop(rect));alpha=a[:,:,3]
 # Keep significant artwork plus a bounded transparent edge; remove faint alpha noise
 # from unrelated quadrants. Detached genuine particles are deliberately retained.
 strong=alpha>=25;lab,_=ndimage.label(strong,structure=np.ones((3,3),int));count=np.bincount(lab.ravel());count[0]=0
 support=ndimage.binary_dilation(count[lab]>=12,iterations=6)
 alpha=np.where(support,alpha,0);alpha=np.where(alpha<8,0,alpha);a[:,:,3]=alpha;a[alpha==0,:3]=0
 src=Image.fromarray(a);bb=src.getbbox();assert bb
 if min(bb[0],bb[1],src.width-bb[2],src.height-bb[3])<1:
  # Only very faint alpha at the cell boundary may touch; never clip opaque motif.
  assert max(alpha[0].max(),alpha[-1].max(),alpha[:,0].max(),alpha[:,-1].max())<55,(id,'opaque edge')
 raw=src.crop(bb)
 if rot:
  raw=raw.rotate(rot,resample=Image.Resampling.BICUBIC,expand=True);raw=raw.crop(raw.getbbox())
 raw.save(r/'textures'/f'{id}-raw.png')
 if sourceAnchor and not rot:ax=sourceAnchor[0]-rect[0]-bb[0];ay=sourceAnchor[1]-rect[1]-bb[1]
 else:ax,ay=raw.width/2,raw.height/2
 dx,dy=destAnchor
 scales=[(dx-9)/max(ax,1),(256-dx-9)/max(raw.width-ax,1),(dy-9)/max(ay,1),(256-dy-9)/max(raw.height-ay,1),1]
 factor=min(scales);assert factor<1 and raw.width*factor>15 and raw.height*factor>9,(id,raw.size,factor)
 # A true 4x visual layer and 1x production layout originate from same unscaled raw.
 for d in [1,4]:
  ds=d/4;s=factor*ds;nx=dx*ds;ny=dy*ds
  out=raw.transform((64*d,64*d),Image.Transform.AFFINE,(1/s,0,ax-nx/s,0,1/s,ay-ny/s),Image.Resampling.BICUBIC)
  assert out.getbbox() and min(out.getbbox()[0],out.getbbox()[1],64*d-out.getbbox()[2],64*d-out.getbbox()[3])>=1,(id,d,out.getbbox())
  out.save(r/'textures'/f'{id}-{d}x.png')
 entries.append(dict(id=id,name=name,source='source/'+file,sourceSha256=hashlib.sha256(f.read_bytes()).hexdigest(),sourceRect=rect,cropBeforeRotation=bb,rotation=rot,sourceSize=list(raw.size),sourcePixelsPerLogicalPixel=4/factor,pivot=destAnchor,logicalPivot=[dx/4,dy/4],logicalCanvas=[64,64],raw=f'textures/{id}-raw.png',texture=f'textures/{id}-4x.png',production=f'textures/{id}-1x.png'))
effects=[
 dict(id='flame-impact',name='焰金命中',kind='瞬间命中 / 480ms',secondary='ember-shards',duration=480,loop=False,usage='普攻、暴击、弹体命中、破盾反馈',purpose='先闪再散，接触点对齐；无持续遮挡。',anchor=[192,188]),
 dict(id='arcane-charge',name='星涡蓄力',kind='聚能 / 960ms',secondary='arc-wisp',duration=960,loop=False,usage='蓄力、引导、施法完成、精英预警',purpose='旋涡向瞄准点收束；游丝错相吸入。',anchor=[192,192]),
 dict(id='frost-boundary',name='霜晶范围',kind='开放中心 / 1120ms',secondary='ice-shard',duration=1120,loop=False,usage='区域预警、持续伤害、冻结场、陷阱',purpose='地面投影保持，中心清晰可读，轮廓从显现到消散。',anchor=[192,208]),
 dict(id='legend-loot',name='金辉掉落',kind='持续循环 / 1600ms',secondary='gold-glint',duration=1600,loop=True,usage='稀有掉落、开箱、宝藏标记、传送点',purpose='光柱脚点固定，独立上升粒子错相闪烁。',anchor=[192,273])
]
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='Four editable reusable fantasy visual effect atoms; 8 original texture components; no gameplay or runtime integration.',items=entries,effects=effects),ensure_ascii=False,indent=2)+'\n')
print([(x['id'],x['sourceSize'],round(x['sourcePixelsPerLogicalPixel'],1))for x in entries])
