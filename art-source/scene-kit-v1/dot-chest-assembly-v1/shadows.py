from pathlib import Path
from PIL import Image,ImageFilter
import numpy as np,json,math,hashlib
r=Path(__file__).parent;sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();d=4;fy=58*d;pad=8*d;W=H=96*d;ax,ay=.20,.16;Y,X=np.mgrid[:H,:W]
body=Image.open(r/'parts/body-4x.png').getchannel('A');a=np.array(body,dtype=float);near=a[fy-7*d:fy+1].max(axis=0)/255;xs=np.where(near>.30)[0];m=np.zeros(W);m[pad:pad+256]=near
contact=Image.fromarray(np.clip(m[None,:]*np.exp(-((Y-(fy+pad))/(1.15*d+1))**2*.9)*96,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.6*d))
def save(img,name,src):
 ys,xs=np.where(np.array(img)>=1);x0=xs.min()//d*d;y0=ys.min()//d*d;x1=math.ceil((xs.max()+1)/d)*d;y1=math.ceil((ys.max()+1)/d)*d
 b=[int((x0-pad)//d),int((y0-pad)//d),int((x1-x0)//d),int((y1-y0)//d)];a=img.crop((x0,y0,x1,y1));p=Image.new('RGBA',a.size,(32,37,49,0));p.putalpha(a);f='shadows/'+name;p.save(r/(f+'-4x.png'));p.resize((b[2],b[3]),Image.Resampling.LANCZOS).save(r/(f+'-1x.png'));return dict(rect=b,art4x=f+'-4x.png',art1x=f+'-1x.png',peakAlpha=int(np.array(a).max()),sourceSha256=sha(src))
sh=dict(contact=save(contact,'chest-contact',r/'parts/body-4x.png'))
for s in ['open','closed']:
 src=r/'preview'/f'{s}-4x.png';alpha=Image.open(src).getchannel('A');cast=alpha.transform((W,H),Image.Transform.AFFINE,(1,-ax/ay,-pad+(ax/ay)*(fy+pad),0,-1/ay,fy+(fy+pad)/ay),resample=Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(1.15*d)).point(lambda x:round(x*.33));sh[s]=save(cast,'chest-'+s+'-cast',src)
(r/'shadow-manifest.json').write_text(json.dumps(dict(**sh,lightDirection=[-1,-1],projectedOffset=[ax,ay],scope='single fixed contact from true shared body, separate cast from each actual lid state'),indent=2)+'\n')
