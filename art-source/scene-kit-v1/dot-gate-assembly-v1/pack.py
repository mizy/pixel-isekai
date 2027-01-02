"""Preserve the original open gate; derive closed leaf geometry by planar swing.
Nothing is painted over the historic original. The independent pillar bitmap
never moves. A leaf's projected horizontal width grows as its depth offset
approaches zero; shear aligns the bottom rail with the gate threshold.
"""
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np, hashlib, json
r=Path(__file__).parent;path=r.parent/'dot-travel-structures-v2'
sha=lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
# Trace the real silhouette at the hinge, leaving masonry and foliage fixed.
L=[(75,75),(124,75),(124,232),(69,232),(69,219),(65,207),(65,168),(65,119),(68,111),(75,104)]
R=[(132,75),(181,75),(181,104),(188,111),(192,119),(192,168),(192,207),(187,219),(187,232),(132,232)]
# source projected inner rails at x=110 and x=142, hinge x=69 and x=187.
# closed leaves end at x=128, with the inward edge now at the threshold.
LEAF=[('left',L,69,110,128,17),('right',R,187,142,128,17)]
rows=[]
def split(im,d):
 a=np.array(im);n=64*d;pieces={};occupied=np.zeros((n,n),bool)
 for label,poly,*_ in LEAF:
  mask=Image.new('1',(n,n));ImageDraw.Draw(mask).polygon([(round(x*d/4),round(y*d/4)) for x,y in poly],fill=1)
  m=np.array(mask,dtype=bool);assert not (m&occupied).any();occupied|=m
  b=a.copy();b[~m]=0;pieces[label]=Image.fromarray(b)
 fixed=a.copy();fixed[occupied]=0;pieces['frame']=Image.fromarray(fixed)
 assert np.array_equal(np.where(occupied[:,:,None],np.array(pieces['left'])+np.array(pieces['right']),fixed),a)
 return pieces
def close_leaf(im,d,hinge,old_edge,new_edge,rise):
 h=hinge*d/4;stretch=(new_edge-hinge)/(old_edge-hinge)
 shear=rise/(old_edge-hinge)
 # output x=h+stretch*(x-h); output y=y+shear*(x-h)
 return im.transform(im.size,Image.Transform.AFFINE,(1/stretch,0,h*(1-1/stretch),-shear/stretch,1,shear*h/stretch),resample=Image.Resampling.BICUBIC)
def compose(p,closed):
 c=Image.new('RGBA',p['frame'].size)
 for n in ['left','right']: c.alpha_composite(p[n+'-closed'] if closed else p[n])
 c.alpha_composite(p['frame']);return c
for d in (1,4):
 src=path/f'iron-garden-gate-{d}x.png';im=Image.open(src).convert('RGBA');p=split(im,d)
 for label,_,hinge,old_edge,new_edge,rise in LEAF:p[label+'-closed']=close_leaf(p[label],d,hinge,old_edge,new_edge,rise)
 for label,layer in p.items():layer.save(r/'parts'/f'gate-{label}-{d}x.png')
 for state in ('open','closed'):compose(p,state=='closed').save(r/'preview'/f'{state}-{d}x.png')
 # Compare visible alpha and RGB; alpha-zero RGB is semantically unused.
 open_a=np.array(compose(p,False));raw=np.array(im)
 assert np.array_equal(open_a[:,:,3],raw[:,:,3]) and np.array_equal(open_a[raw[:,:,3]>0],raw[raw[:,:,3]>0])
 rows.append(dict(density=d,source=str(src.relative_to(r.parent.parent.parent)),sourceSha256=sha(src),parts={k:sha(r/'parts'/f'gate-{k}-{d}x.png') for k in p},openExact=True))
(r/'source-manifest.json').write_text(json.dumps(dict(scope='two reusable moving leaves and one immutable frame; original open preserved; closed candidate geometry projected from the same leaf textures',rows=rows,sourcePolygons4x={n:poly for n,poly,*_ in LEAF},leafGeometry4x=[dict(id=n,hinge=h,openEdge=o,closedEdge=c,thresholdShift=s) for n,_,h,o,c,s in LEAF]),indent=2)+'\n')
# Keep original open shadow sources. Closed state uses the same historic
# projection and light coefficients, but the actual newly projected silhouette.
from PIL import ImageFilter
import math
old_shadow=json.loads((path/'asset-manifest.json').read_text())['shadow']['dot-ts-iron-garden-gate']
s=4;fy=58*s;pad=8*s;W=H=96*s;ax,ay=old_shadow['projectedOffset'];depth=old_shadow['groundDepth']
alpha=Image.open(r/'preview/closed-4x.png').getchannel('A')
raw=np.array(alpha,dtype=float);near=raw[fy-9*s:fy+1].max(axis=0)/255;xs=np.where(near>.30)[0];center=(xs.min()+xs.max())/2+pad
Y,X=np.mgrid[:H,:W];rx=max(2*s,(xs.max()-xs.min())/2);ry=depth*s*.55
broad=np.exp(-((X-center)/(rx*.96+1))**4*.75-((Y-(fy+pad-depth*s*.24))/(ry+1))**2*.85)
near2=np.zeros(W);near2[pad:pad+256]=near
tight=near2[None,:]*np.exp(-((Y-(fy+pad))/(1.25*s+1))**2*.9)
contact=Image.fromarray(np.clip((broad*.38+tight*.75)*255*.40,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.65*s))
cast=alpha.transform((W,H),Image.Transform.AFFINE,(1,-ax/ay,-pad+(ax/ay)*(fy+pad),0,-1/ay,fy+(fy+pad)/ay),resample=Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(1.15*s)).point(lambda x:round(x*.33))
sh={}
for key,img in [('cast',cast),('contact',contact)]:
 ys,xs=np.where(np.array(img)>=1);x0=xs.min()//s*s;y0=ys.min()//s*s;x1=math.ceil((xs.max()+1)/s)*s;y1=math.ceil((ys.max()+1)/s)*s
 b=[int((x0-pad)//s),int((y0-pad)//s),int((x1-x0)//s),int((y1-y0)//s)]
 a=img.crop((x0,y0,x1,y1));p=Image.new('RGBA',a.size,(32,37,49,0));p.putalpha(a)
 f=f'shadows/gate-closed-{key}';p.save(r/(f+'-4x.png'));p.resize((b[2],b[3]),Image.Resampling.LANCZOS).save(r/(f+'-1x.png'))
 sh[key]=dict(rect=b,art4x=f+'-4x.png',art1x=f+'-1x.png',peakAlpha=int(np.array(a).max()),casterSha256=sha(r/'preview/closed-4x.png'))
(r/'shadow-manifest.json').write_text(json.dumps(dict(open=old_shadow,closed=sh,projectedOffset=[ax,ay],groundDepth=depth,lightDirection=old_shadow['lightDirection']),indent=2)+'\n')
