from pathlib import Path
from PIL import Image,ImageFilter
import numpy as np,json,math,hashlib
r=Path(__file__).parent;sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
d=4;fy=58*d;pad=8*d;W=H=96*d;ax,ay=.23,.16;alpha=Image.open(r/'preview/static-4x.png').getchannel('A');Y,X=np.mgrid[:H,:W];contact=np.zeros((H,W),float);foot=[]
# Two fixed support foot regions; true separate alpha source, no rotor
# contributes imaginary stationary ground contact.
for part in ['back','front']:
 a=np.array(Image.open(r/'parts'/f'{part}-4x.png').getchannel('A'),dtype=float)
 ys,xs=np.where(a>=128);base=ys.max();near=a[max(0,base-3*d):base+1].max(axis=0)/255;m=np.zeros(W);m[pad:pad+256]=near
 contact+=m[None,:]*np.exp(-((Y-(base+pad))/(1.15*d+1))**2*.9)*92;foot.append(dict(part=part,baseY=float(base/d),supportedPixels=int((near>.3).sum())))
contact=Image.fromarray(np.clip(contact,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.6*d))
cast=alpha.transform((W,H),Image.Transform.AFFINE,(1,-ax/ay,-pad+(ax/ay)*(fy+pad),0,-1/ay,fy+(fy+pad)/ay),resample=Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(1.15*d)).point(lambda x:round(x*.33))
sh={}
for key,img in [('cast',cast),('contact',contact)]:
 ys,xs=np.where(np.array(img)>=1);x0=xs.min()//d*d;y0=ys.min()//d*d;x1=math.ceil((xs.max()+1)/d)*d;y1=math.ceil((ys.max()+1)/d)*d
 b=[int((x0-pad)//d),int((y0-pad)//d),int((x1-x0)//d),int((y1-y0)//d)];a=img.crop((x0,y0,x1,y1));p=Image.new('RGBA',a.size,(32,37,49,0));p.putalpha(a);f=f'shadows/wheel-{key}';p.save(r/(f+'-4x.png'));p.resize((b[2],b[3]),Image.Resampling.LANCZOS).save(r/(f+'-1x.png'));sh[key]=dict(rect=b,art4x=f+'-4x.png',art1x=f+'-1x.png',peakAlpha=int(np.array(a).max()),sourceSha256=sha(r/'preview/static-4x.png'))
(r/'shadow-manifest.json').write_text(json.dumps(dict(**sh,foot=foot,lightDirection=[-1,-1],projectedOffset=[ax,ay],scope='fixed support contact; static cast fallback from actual composed phase zero. Dynamic projection preview independent, not world shader'),indent=2)+'\n')
