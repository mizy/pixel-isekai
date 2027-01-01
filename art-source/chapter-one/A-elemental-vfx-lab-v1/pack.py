from PIL import Image
from pathlib import Path
import numpy as np, json,hashlib
from scipy import ndimage
r=Path(__file__).parent;f=r/'source/element-atlas.png';a=np.array(Image.open(f).convert('RGBA'));A=a[:,:,3];labels,num=ndimage.label(A>=25,structure=np.ones((3,3)));counts=np.bincount(labels.ravel());counts[0]=0;objects=ndimage.find_objects(labels);order=np.argsort(counts)[::-1]
src=[]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def extract(id,label,rect=None,pivot='center'):
 support=ndimage.binary_dilation(labels==label,iterations=6);m=a.copy();m[:,:,3]=np.where(support & (A>=8),A,0);m[m[:,:,3]==0,:3]=0;im=Image.fromarray(m);bb=im.getbbox();raw=im.crop(bb)
 if rect:raw=raw.crop(rect)
 raw.save(r/'textures'/f'{id}-raw.png')
 # Preserve original detailed image. 256 canvas, visual margins, center or base anchor.
 bbox=raw.getbbox();assert bbox
 w,h=raw.size;scale=min(222/w,222/h,1)
 p=[w/2,h/2] if pivot=='center' else [w*.15,h*.88]
 q=[128,128] if pivot=='center' else [50,215]
 scale=min(scale,(q[0]-7)/max(p[0],1),(256-q[0]-7)/max(w-p[0],1),(q[1]-7)/max(p[1],1),(256-q[1]-7)/max(h-p[1],1))
 for d in [1,4]:
  s=scale*d/4;dx=q[0]*d/4;dy=q[1]*d/4;o=raw.transform((64*d,64*d),Image.Transform.AFFINE,(1/s,0,p[0]-dx/s,0,1/s,p[1]-dy/s),Image.Resampling.BICUBIC);o.save(r/'textures'/f'{id}-{d}x.png')
 src.append(dict(id=id,source='source/element-atlas.png',sourceSha=sha(f),sourceRect=bb,sourceSize=list(raw.size),pivot=q,raw=f'textures/{id}-raw.png',texture=f'textures/{id}-4x.png',density='4x directly resampled from original; small rocks at particle display size only'))
 return raw
# Locate by major connected component, not arbitrary cell overlap.
top3=[int(i) for i in order[:3]]
for i in top3:print(i,counts[i],objects[i-1])
fire_id=max([i for i in top3 if objects[i-1][1].start<300 and objects[i-1][0].start<300],key=lambda x:counts[x])
water_id=max([i for i in top3 if objects[i-1][1].start>500 and objects[i-1][0].start<300],key=lambda x:counts[x])
electric_id=max([i for i in top3 if objects[i-1][0].start>500 and objects[i-1][1].start<300],key=lambda x:counts[x])
extract('flame-tongue',fire_id,pivot='base');extract('water-crest',water_id);extract('thunder-arc',electric_id)
rocks=[i for i in order if i and counts[i]>3000 and objects[i-1][0].start>600 and objects[i-1][1].start>730][:4]
assert len(rocks)==4
for j,i in enumerate(rocks):extract(f'stone-{j+1}',i)
drop=max([i for i in order if i and 200<counts[i]<2500 and 50<objects[i-1][0].start<550 and objects[i-1][1].start>700],key=lambda i:counts[i]);extract('water-droplet',drop)
# Reuse our prior independent original glint and source spark. Source identity stays exact.
old=r.parent/'A-arpg-loot-vfx-atoms'
for id in ['ember-shards','gold-glint']:
 for k in ['4x','raw','1x']:
  p=old/'textures'/f'{id}-{k}.png';(r/'textures'/f'{id}-{k}.png').write_bytes(p.read_bytes())
 src.append(dict(id=id,source='../A-arpg-loot-vfx-atoms/textures/'+id+'-raw.png',sourceSha=sha(old/'textures'/f'{id}-raw.png'),sourceSize=list(Image.open(old/'textures'/f'{id}-raw.png').size),pivot=[128,128],raw=f'textures/{id}-raw.png',texture=f'textures/{id}-4x.png',reused=True))
# Actual source-information-preserving electric alpha deformation sequence.  Each
# image is an independently warped sample of the painterly arc; center remains
# anchored and deformation alternates along the fork, no generated line overlay.
tex=np.array(Image.open(r/'textures/thunder-arc-4x.png').convert('RGBA')).astype(np.float32)/255
Y,X=np.mgrid[:256,:256].astype(np.float32);srcpx=(tex[:,:,3:]*tex[:,:,:3])
outdir=r/'sim'/'thunder';outdir.mkdir(exist_ok=True);rng=np.random.default_rng(971);hashes=[]
for i in range(12):
 t=i*.80;rngval=rng.uniform(-1,1)
 # Deform perpendicular to the diagonal bolt, preserve center and soften edges.
 u=(X+Y-256)/256;v=(X-Y)/256;w=np.sin(np.pi*np.clip((X+Y)/512,0,1))
 disp=(4.8*np.sin(v*13+t)+3.0*np.sin(v*27-t*1.2)+1.4*rngval)*w
 yy=Y+disp;xx=X+disp;alpha=ndimage.map_coordinates(tex[:,:,3],[yy,xx],order=1,mode='constant',cval=0)
 rgb=np.stack([ndimage.map_coordinates(srcpx[:,:,k],[yy,xx],order=1,mode='constant',cval=0) for k in range(3)],axis=-1)/np.maximum(alpha[:,:,None],1e-6)
 d=np.zeros((256,256,4),np.uint8);d[:,:,:3]=np.clip(rgb*255,0,255).astype(np.uint8);d[:,:,3]=np.clip(alpha*255,0,255).astype(np.uint8);d[d[:,:,3]<3]=0;file=outdir/f'{i:03}.png';Image.fromarray(d).save(file);hashes.append(sha(file))
assert len(set(hashes))==12
spec=[
 {'id':'fire-flow','name':'熔焰奔流','kind':'流场驱动火焰','duration':1440,'anchor':[192,260],'artist':'火舌、余烬、热芯','usage':'火系引导、炼狱喷焰、燃烧持续反馈','mode':'true offline 2D flow simulation, painted tongues, particles'},
 {'id':'water-wave','name':'潮汐震波','kind':'波动传播','duration':1480,'anchor':[192,205],'artist':'水幕、白沫、浪尖','usage':'水系冲击、推进波、地面波纹','mode':'true damped grid wave, textured crest particles'},
 {'id':'thunder-chain','name':'雷霆闪链','kind':'多分支闪断','duration':720,'anchor':[192,190],'artist':'闪电主干、偏移分支、余电','usage':'雷系瞬发、连锁提示、暴击','mode':'texture deformation sequence, independently flashed branches'},
 {'id':'earth-shatter','name':'岩崩碎裂','kind':'粒子生命周期','duration':1040,'anchor':[192,214],'artist':'独立岩片、粉尘、落地弹跳','usage':'土系冲击、破甲、岩石爆发','mode':'painted rock sprites, seeded ballistic visual trajectories, independent advected dust field'}
]
(r/'asset-manifest.json').write_text(json.dumps(dict(items=src,effects=spec,thunderFrames=hashes,scope='visual assets only, no gameplay integration'),ensure_ascii=False,indent=2)+'\n')
