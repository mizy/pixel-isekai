from pathlib import Path
from PIL import Image,ImageDraw
from scipy import ndimage
import numpy as np,hashlib,json
r=Path(__file__).resolve().parent;src=r/'source/cart-modular-original.png';a=np.array(Image.open(src).convert('RGBA'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
labels,n=ndimage.label(a[:,:,3]>=128,structure=np.ones((3,3)));cnt=np.bincount(labels.ravel());cnt[0]=0
selected=np.where(cnt>=1000)[0];assert len(selected)==6 and cnt[selected].sum()==(a[:,:,3]>=128).sum()
groups=[]
for i in selected:
 y,x=np.where(labels==i);groups.append((int(i),float(x.mean()),float(y.mean())))
upper=sorted(groups,key=lambda x:x[2])[:3];lower=sorted(groups,key=lambda x:x[2])[3:]
order=sorted(upper,key=lambda x:x[1])+sorted(lower,key=lambda x:x[1])
names=['body','wheel','ore','wood','crystal','rim'];dist,nearest=ndimage.distance_transform_edt(labels==0,return_indices=True);owner=labels[nearest[0],nearest[1]]
specs={'body':(46,34,46,34),'wheel':(18,18,17,18),'ore':(36,25,34,21),'wood':(36,25,32,21),'crystal':(36,25,32,21),'rim':(44,13,44,12)}
rows=[]
for name,(i,*_) in zip(names,order):
 mask=(owner==i)&(dist<=2)&(a[:,:,3]>0)
 ys,xs=np.where(mask);x,y,xx,yy=int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)
 raw=a[y:yy,x:xx].copy();raw[~mask[y:yy,x:xx]]=0
 assert (raw[:,:,3]>=128).sum()==cnt[i];assert np.array_equal(raw[raw[:,:,3]>=128],a[y:yy,x:xx][labels[y:yy,x:xx]==i])
 Image.fromarray(raw).save(r/'parts'/f'{name}-raw.png')
 raw[:,:,3][raw[:,:,3]>=246]=255;raw[raw[:,:,3]<8]=0
 im=Image.fromarray(raw);W,H,mw,mh=specs[name]
 scale=min(mw/im.width,mh/im.height);w,h=int(im.width*scale*4),int(im.height*scale*4);assert w<=im.width and h<=im.height
 out=Image.new('RGBA',(W*4,H*4));y0=H*4-h if name in ['ore','wood','crystal'] else (H*4-h)//2
 out.alpha_composite(im.resize((w,h),Image.Resampling.LANCZOS),((W*4-w)//2,y0))
 out.save(r/'parts'/f'{name}-4x.png');out.resize((W,H),Image.Resampling.BOX).save(r/'parts'/f'{name}-1x.png')
 rows.append(dict(id=name,originalBounds=[x,y,xx,yy],corePixels=int(cnt[i]),logicalSize=[W,H],art4x=f'parts/{name}-4x.png',art1x=f'parts/{name}-1x.png',raw=f'parts/{name}-raw.png'))
# Split actual painted empty body into two non-overlapping layers, at each displayed
# density separately, preserving the exact body pixels. Polygon follows front lip
# and right face; no invented hidden body or redraw required.
for d in (1,4):
 b=np.array(Image.open(r/'parts'/f'body-{d}x.png'));w,h=b.shape[1],b.shape[0]
 p=Image.new('1',(w,h));ImageDraw.Draw(p).polygon([(round(x*d),round(y*d)) for x,y in [(0,11),(36,16),(46,6),(46,34),(0,34)]],fill=1)
 front=np.array(p,dtype=bool);f=b.copy();back=b.copy();f[~front]=0;back[front]=0
 assert np.array_equal(np.where(front[:,:,None],f,back),b)
 Image.fromarray(f).save(r/'parts'/f'body-front-{d}x.png');Image.fromarray(back).save(r/'parts'/f'body-back-{d}x.png')
(r/'source-manifest.json').write_text(json.dumps(dict(source='source/cart-modular-original.png',sourceSha256=sha(src),rows=rows,bodySplit=dict(rule='front lip and right board occlude cargo; exact disjoint sources, dual density',frontPolygon=[[0,11],[36,16],[46,6],[46,34],[0,34]]),scope='six independent newly authored source parts, body split exact; no counted new L2 object'),indent=2)+'\n')
print(rows)
