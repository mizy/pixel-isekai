"""Independent shadows derived from actual scene kit context art, not new object atoms."""
from pathlib import Path
from PIL import Image,ImageFilter
import sys,json,math
import numpy as np
r=Path(__file__).parent;batch=Path(sys.argv[1]);(r/'shadows').mkdir(exist_ok=True);result={}
for name in ['oak-tree','rocks','flowers']:
 im=Image.open(batch/f'kit-{name}.png').convert('RGBA');w,h=im.size;a=im.getchannel('A')
 bb=a.getbbox();pad=round(max(w,h)*.22);ow=w+2*pad+round(.45*h);oh=h+2*pad+round(.25*h)
 # project the source alpha onto a compressed plane: elevation is estimated from
 # silhouette height, same scene upper-left light, shadow extends right/down.
 bottom=bb[3]-1;kx=.28;ky=.12
 cast=a.transform((ow,oh),Image.Transform.AFFINE,(1,-kx/ky,-pad+kx*(bottom+pad)/ky,0,-1/ky,bottom+(bottom+pad)/ky),resample=Image.Resampling.BICUBIC)
 cast=cast.filter(ImageFilter.GaussianBlur(max(1,h*.012))).point(lambda z:round(z*.30))
 # root/ground contact uses actual bottom silhouette seed, flattened to about 8% height.
 src=np.array(a);src[:max(0,bottom-round(h*.12)),:]=0
 near=Image.fromarray(src).resize((w,max(2,round(h*.35))),Image.Resampling.LANCZOS)
 contact=Image.new('L',(ow,oh));contact.paste(near,(pad,pad+bottom-round(bottom*.35)));contact=contact.filter(ImageFilter.GaussianBlur(max(1,h*.018))).point(lambda z:round(z*.47))
 one={}
 for kind,m in [('cast',cast),('contact',contact)]:
  b=m.getbbox();assert b and min(b)>0;z=Image.new('RGBA',m.size,(25,38,45,0));z.putalpha(m);z=z.crop(b);out=f'shadows/{name}-{kind}.png';z.save(r/out)
  one[kind]={'file':out,'normalizedRect':[(b[0]-pad)/w,(b[1]-pad)/h,(b[2]-b[0])/w,(b[3]-b[1])/h],'alphaRange':[int(np.array(z)[:,:,3].min()),int(np.array(z)[:,:,3].max())],'derivedFrom':'kit-'+name}
 result[name]=one
(r/'shadow-manifest.json').write_text(json.dumps(result,indent=2)+'\n')
