from pathlib import Path
from PIL import Image,ImageFilter
import numpy as np, json,hashlib
r=Path(__file__).parent;D=4
b=Image.new('RGBA',(256,256))
for name,pos in [('body-back',(9,16)),('body-front',(9,16)),('wheel',(10,40)),('wheel',(35,40))]:
 b.alpha_composite(Image.open(r/'parts'/f'{name}-4x.png').convert('RGBA'),(pos[0]*D,pos[1]*D))
alpha=b.getchannel('A');pad=32;N=320;fy=58*D
raw=np.array(alpha);near=raw[fy-9*D:fy+1].max(axis=0)/255;near2=np.zeros(N);near2[pad:pad+256]=near
Y,X=np.mgrid[:N,:N]
contact=np.clip(near2[None,:]*np.exp(-((Y-(fy+pad))/(1.5*D))**2)*104,0,255).astype('uint8')
ca=Image.fromarray(contact).filter(ImageFilter.GaussianBlur(.65*D))
ax,ay=.17,.13
cast=alpha.transform((N,N),Image.Transform.AFFINE,(1,-ax/ay,-pad+(ax/ay)*(fy+pad),0,-1/ay,fy+(fy+pad)/ay),resample=Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(1.05*D)).point(lambda v:round(v*.32))
for key,m in [('contact',ca),('cast',cast)]:
 a=np.array(m);assert a.max()>20 and not np.any(a[[0,-1],:]) and not np.any(a[:,[0,-1]])
 out=Image.new('RGBA',(N,N),(32,37,49,0));out.putalpha(m);out.save(r/'parts'/f'shadow-{key}-4x.png');out.resize((80,80),Image.Resampling.BOX).save(r/'parts'/f'shadow-{key}-1x.png')
sha=lambda b:hashlib.sha256(b).hexdigest()
(r/'shadow-manifest.json').write_text(json.dumps(dict(scope='fixed candidate cast and two real wheel contact support layers based on empty composed chassis; no cargo-specific dynamic light or physics',logicalSize=[80,80],anchor=[40,66],emptyCasterAlphaSha256=sha(np.array(alpha).tobytes()),contactSha256=sha((r/'parts/shadow-contact-4x.png').read_bytes()),castSha256=sha((r/'parts/shadow-cast-4x.png').read_bytes())),indent=2)+'\n')
