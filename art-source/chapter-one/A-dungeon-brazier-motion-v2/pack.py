"""Editable fixed-view brazier: original static pixels plus genuine eight authored flame textures and a coal-pixel light layer."""
from pathlib import Path
from PIL import Image,ImageFilter
import numpy as np
from scipy import ndimage
import hashlib,json,math
r=Path(__file__).parent;t=r/'projects/brazier/textures';src=r/'source/flame-atlas.png';basefile=r/'source/brazier-4x.png'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
im=Image.open(src).convert('RGBA');W,H=im.size
size=320;offset=(32,48);base=Image.new('RGBA',(size,size));base.alpha_composite(Image.open(basefile).convert('RGBA'),offset);base.save(t/'base.png')
A=np.array(base).astype(float);yy,xx=np.mgrid[:size,:size]
# Authored bowl charcoal area. Mask limited to observed dark stone/coal pixels, no whole object wash or geometric visible fire.
X=(xx-160)/48;Y=(yy-125)/10
ellipse=np.clip((1-X*X-Y*Y)*2.4,0,1);dark=np.clip((112-A[:,:,:3].max(axis=2))/50,0,1);coal=ellipse*dark*(A[:,:,3]>=250)
coal[(yy<112)|(yy>135)]=0
mask=Image.fromarray((coal*255).astype('uint8'),'L');mask.save(r/'source/coal-mask.png')
# Actual eight source key poses, keep source alpha and its local organic shape.
keys=[];sourceRows=[]
for i in range(8):
 rect=(W*(i%4)//4,H*(i//4)//2,W*(i%4+1)//4,H*(i//4+1)//2);a=np.array(im.crop(rect));alpha=a[:,:,3]
 lab,_=ndimage.label(alpha>=128,structure=np.ones((3,3)));counts=np.bincount(lab.ravel());counts[0]=0;sup=ndimage.binary_dilation(counts[lab]>=max(12,counts.max()*.0006),iterations=2)
 clean=np.where(sup,alpha,0).astype('uint8');clean[clean<10]=0;lab,_=ndimage.label(clean>=10,structure=np.ones((3,3)));counts=np.bincount(lab.ravel());counts[0]=0;clean[counts[lab]<12]=0;a[:,:,3]=clean;a[clean==0]=0;asset=Image.fromarray(a);b=asset.getbbox();assert min(b[0],b[1],asset.width-b[2],asset.height-b[3])>0
 crop=asset.crop(b);w=86;h=round(crop.height*w/crop.width);assert w<=crop.width and h<=crop.height
 crop.save(r/f'source/key-{i}.png');pic=crop.resize((w,h),Image.Resampling.LANCZOS)
 # Anchor on charcoal, not the front lip. Smooth opacity tail preserves charcoal contact.
 row=np.array(pic);fade=np.clip((h-1-np.arange(h))/5,0,1);row[:,:,3]=(row[:,:,3]*fade[:,None]).round().astype('uint8');row[row[:,:,3]==0]=0
 frame=Image.new('RGBA',(size,size));frame.alpha_composite(Image.fromarray(row),(160-w//2,133-h));srcRGBA=np.array(frame).astype(float)/255
 premul=srcRGBA.copy();premul[:,:,:3]*=premul[:,:,3:4];keys.append(premul)
 sourceRows.append(dict(index=i,rect=list(rect),bbox=list(b),nativeSize=list(crop.size),placedSize=[w,h],sourceSha256=sha(r/f'source/key-{i}.png')))
def fromPremul(q):
 alpha=q[:,:,3:4];rgb=np.divide(q[:,:,:3],alpha,out=np.zeros_like(q[:,:,:3]),where=alpha>1e-6)
 rgba=np.concatenate([rgb,alpha],axis=2);return Image.fromarray(np.clip(np.round(rgba*255),0,255).astype('uint8'))
flameUnion=np.zeros((size,size),bool)
for i in range(48):
 n=i//6;u=(i%6)/6
 # Smooth between independently authored poses in premultiplied colour; phase less than 1 preserves a continuous loop.
 blend=u*u*(3-2*u);q=keys[n]*(1-blend)+keys[(n+1)%8]*blend
 frame=fromPremul(q);frame.save(t/f'flame-{i:02}.png');flameUnion|=np.array(frame)[:,:,3]>0
 # Embers respond with subtle locally varying warm tint derived from actual charcoal intensity.
 phase=2*math.pi*i/48;waves=(.68+.20*np.sin(phase*3+xx*.11+yy*.18)+.09*np.sin(phase*5-xx*.17))
 tint=np.zeros((size,size,4),dtype='uint8');lum=A[:,:,:3].mean(axis=2)
 tint[:,:,0]=np.clip(100+lum*1.2,0,255);tint[:,:,1]=np.clip(31+lum*.65,0,255);tint[:,:,2]=np.clip(9+lum*.25,0,255)
 tint[:,:,3]=np.clip(coal*waves*147,0,255).astype('uint8');tint[tint[:,:,3]==0]=0
 Image.fromarray(tint).save(t/f'ember-{i:02}.png')
Image.fromarray((flameUnion*255).astype('uint8')).save(r/'source/flame-union.png')
m=dict(scope='Optional original eight flame poses with smooth premultiplied interpolation and charcoal-texture-local ember light, fixed static brazier preserved; not a fire simulation, not map or runtime registration',source='source/brazier-4x.png',sourceSha256=sha(basefile),flameAtlas='source/flame-atlas.png',flameAtlasSha256=sha(src),size=[320,320],staticOffset=list(offset),fixedAnchor=[160,280],flameBase=[160,133],fps=24,framesPerLoop=48,duration=2000,keyPoses=sourceRows,coalMaskPixels=int((coal>0).sum()),flameBoundingRegion=[110,6,210,134])
(r/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
print('8 genuine source poses; 48 preserved textured interpolation frames, 48 independently changing textured coal light overlays')
