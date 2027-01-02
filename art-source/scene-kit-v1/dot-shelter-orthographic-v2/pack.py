from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import numpy as np,hashlib,json,math
r=Path(__file__).parent;source=r/'source/shelter-orthographic.png';sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
a=Image.open(source).convert('RGBA');bb=a.getchannel('A').point(lambda x:255 if x>=8 else 0).getbbox();crop=a.crop(bb);rgba=np.array(crop);rgba[:,:,3][rgba[:,:,3]>=246]=255;rgba[rgba[:,:,3]<8]=0;crop=Image.fromarray(rgba);w,h=crop.size;sx=round(w/h*216)
c=Image.new('RGBA',(256,256));c.alpha_composite(crop.resize((sx,216),Image.Resampling.LANCZOS),((256-sx)//2,16));c.save(r/'source/shelter-4x.png');c.resize((64,64),Image.Resampling.BOX).save(r/'source/shelter-1x.png')
roof=[(0,0),(256,0),(256,107),(0,107)]
left=[(39,103),(86,103),(86,112),(60,133),(61,165),(65,205),(69,230),(36,232),(39,210),(45,193),(45,113)]
right=[(170,103),(219,103),(219,113),(208,193),(212,207),(219,232),(185,232),(190,205),(193,163),(193,133),(170,113)]
rows=[]
for d in (1,4):
 p=r/'source'/f'shelter-{d}x.png';a=np.array(Image.open(p).convert('RGBA'));n=64*d
 m=Image.new('1',(n,n));draw=ImageDraw.Draw(m)
 for poly in [roof,left,right]:draw.polygon([(round(x*d/4),round(y*d/4)) for x,y in poly],fill=1)
 front=np.array(m,dtype=bool);f=a.copy();b=a.copy();f[~front]=0;b[front]=0
 assert np.array_equal(np.where(front[:,:,None],f,b),a)
 Image.fromarray(f).save(r/'parts'/f'shelter-front-{d}x.png');Image.fromarray(b).save(r/'parts'/f'shelter-back-{d}x.png')
 rows.append(dict(density=d,source=str(p.relative_to(r.parent.parent.parent)),sourceSha256=sha(p),frontSha256=sha(r/'parts'/f'shelter-front-{d}x.png'),backSha256=sha(r/'parts'/f'shelter-back-{d}x.png')))
(r/'source-manifest.json').write_text(json.dumps(dict(scope='new front orthographic art, old oblique original untouched, only two necessary depth layers',raw=str(source.relative_to(r.parent.parent.parent)),rawSha256=sha(source),crop=bb,rows=rows,sourcePolygons4x=[roof,left,right]),indent=2)+'\n')
# Project authentic silhouette with the same left-top light model used by historical props.
s=4;fy=58*s;pad=8*s;W=H=96*s;ax,ay=.22,.17;depth=7
alpha=c.getchannel('A');raw=np.array(alpha,dtype=float);near=raw[fy-9*s:fy+1].max(axis=0)/255;xs=np.where(near>.30)[0];center=(xs.min()+xs.max())/2+pad
Y,X=np.mgrid[:H,:W];rx=max(2*s,(xs.max()-xs.min())/2);ry=depth*s*.55
broad=np.exp(-((X-center)/(rx*.96+1))**4*.75-((Y-(fy+pad-depth*s*.24))/(ry+1))**2*.85)
near2=np.zeros(W);near2[pad:pad+256]=near;tight=near2[None,:]*np.exp(-((Y-(fy+pad))/(1.25*s+1))**2*.9)
contact=Image.fromarray(np.clip((broad*.38+tight*.75)*255*.40,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.65*s))
cast=alpha.transform((W,H),Image.Transform.AFFINE,(1,-ax/ay,-pad+(ax/ay)*(fy+pad),0,-1/ay,fy+(fy+pad)/ay),resample=Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(1.15*s)).point(lambda x:round(x*.33))
sh={}
for key,img in [('cast',cast),('contact',contact)]:
 ys,xs=np.where(np.array(img)>=1);x0=xs.min()//s*s;y0=ys.min()//s*s;x1=math.ceil((xs.max()+1)/s)*s;y1=math.ceil((ys.max()+1)/s)*s
 b=[int((x0-pad)//s),int((y0-pad)//s),int((x1-x0)//s),int((y1-y0)//s)];a=img.crop((x0,y0,x1,y1));p=Image.new('RGBA',a.size,(32,37,49,0));p.putalpha(a);f=f'shadows/shelter-{key}';p.save(r/(f+'-4x.png'));p.resize((b[2],b[3]),Image.Resampling.LANCZOS).save(r/(f+'-1x.png'));sh[key]=dict(rect=b,art4x=f+'-4x.png',art1x=f+'-1x.png')
(r/'shadow-manifest.json').write_text(json.dumps(sh,indent=2)+'\n')
