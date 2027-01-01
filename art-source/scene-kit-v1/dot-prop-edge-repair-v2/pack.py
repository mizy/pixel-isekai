"""Separate corrective versions of two real edge-touching source atoms; old bytes unchanged."""
from pathlib import Path
from PIL import Image, ImageFilter
from scipy import ndimage
import numpy as np, hashlib,json,math
r=Path(__file__).parent
D=4;S=64*D;fy=58*D;pad=8*D;W=H=96*D
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
defs=[
 ('dot-interior-atoms-20270101','dot-arch-bookcase','arch-bookcase','拱形书柜 · 边缘修复',.32,.19,7,.29,.35,.91,1.0),
 ('dot-town-amenities-20270101','dot-town-market-stall','market-stall','青篷市集 · 边缘修复',.38,.22,10,.33,.40,.96,1.15)]
sources=[];items=[];shadows={};modules=[]
def add(id,label,slot,material,path):
    sources.append(dict(id=id,label=label,group='原子 · 道具边缘修复候选',slot=slot,material=material,source=f'art-source/scene-kit-v1/{r.name}/{path}'))
def cap(raw):return Image.fromarray(np.clip(raw,0,255).astype(np.uint8),'L')
def save_mask(slug,kind,mask):
    raw=np.array(mask);ys,xs=np.where(raw>=1);assert len(xs)>10
    x0=xs.min()//D*D;y0=ys.min()//D*D;x1=math.ceil((xs.max()+1)/D)*D;y1=math.ceil((ys.max()+1)/D)*D
    b=[int((x0-pad)//D),int((y0-pad)//D),int((x1-x0)//D),int((y1-y0)//D)]
    im=Image.new('RGBA',(x1-x0,y1-y0),(32,37,49,0));im.putalpha(mask.crop((x0,y0,x1,y1)))
    ref=f'dc-edge-{slug}-{kind[:2]}';a4=f'shadows/{slug}-{kind}-4x.png';a1=f'shadows/{slug}-{kind}-1x.png'
    im.save(r/a4);im.resize((b[2],b[3]),Image.Resampling.LANCZOS).save(r/a1)
    add(ref,slug+' '+kind,'shadow-'+kind,'透明光照遮蔽',a4)
    return dict(ref=ref,rect=b,art4x=a4,art1x=a1)
def layer(ref,box):return dict(ref=ref,box=box,swap=False)
for old,id,slug,label,ax,ay,depth,op,cop,spread,blur in defs:
    srcdir=r.parent/old;j=json.loads((srcdir/'asset-manifest.json').read_text());a=next(x for x in j['items'] if x['id']==id)
    original=srcdir/a['source'];raw=srcdir/a['raw'];assert sha(original)==a['sourceSha256']
    crop=Image.open(raw).convert('RGBA');assert crop.size==tuple(a['sourceSize'])
    scale=min(1,56/max(a['logicalSize']));w,h=[round(n*scale) for n in a['logicalSize']]
    assert h<=56 and w*4<=crop.width and h*4<=crop.height
    for d in [1,4]:
        c=Image.new('RGBA',(64*d,64*d));c.alpha_composite(crop.resize((w*d,h*d),Image.Resampling.LANCZOS),((64-w)//2*d,(58-h)*d));c.save(r/f'{slug}-{d}x.png')
    newId=id+'-edge-v2';add(newId,label,a['slot'],a['material'],f'{slug}-4x.png')
    # Recompute independent ground receiver shadows using the same authored light/opacity parameters.
    texture=r/f'{slug}-4x.png';alpha=Image.open(texture).getchannel('A');ar=np.array(alpha).astype(float)
    near=ar[max(0,fy-9*D):fy+1,:].max(axis=0)/255;xs=np.where(near>.30)[0];assert len(xs)>5
    cf=(xs.min()+xs.max())/2+pad;rx=max(2*D,(xs.max()-xs.min())/2);ry=depth*D*.55
    Y,X=np.mgrid[:H,:W];near2=np.zeros(W);near2[pad:pad+S]=near
    broad=np.exp(-((X-cf)/(rx*spread+1))**4*.75-((Y-(fy+pad-depth*D*.24))/(ry+1))**2*.85)
    tight=near2[None,:]*np.exp(-((Y-(fy+pad))/(1.25*D+1))**2*.9)
    contact=cap((broad*.38+tight*.75)*255*cop).filter(ImageFilter.GaussianBlur(.65*D))
    cast=alpha.transform((W,H),Image.Transform.AFFINE,(1,-ax/ay,-pad+(ax/ay)*(fy+pad),0,-1/ay,fy+(fy+pad)/ay),resample=Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(blur*D)).point(lambda x:round(x*op))
    shadow=dict(cast=save_mask(slug,'cast',cast),contact=save_mask(slug,'contact',contact),lightDirection=[-1,-1],casterSha256=sha(texture))
    shadows[newId]=shadow
    items.append(dict(id=newId,replaces=id,sourceBatch=old,source=a['source'],sourceSha256=sha(original),raw=a['raw'],rawSha256=sha(raw),sourceSize=a['sourceSize'],logicalSize=[w,h],priorLogicalSize=a['logicalSize'],logicalCanvas=[64,64],anchor=a['anchor'],art1x=f'{slug}-1x.png',art4x=f'{slug}-4x.png',prior4xSha256=sha(srcdir/a['art4x']),slot=a['slot']))
    for variant,ground in [('room','floor'),('yard','brick')]:
        x,y,sz=1.4,.6,2.7
        parts=[layer(ground,[i,j,1,1]) for i in range(6) for j in range(5)]
        for kind in ['cast','contact']:
            q=shadow[kind];dx,dy,sw,sh=q['rect'];parts.append(layer(q['ref'],[x+dx*sz/64,y+dy*sz/64,sw*sz/64,sh*sz/64]))
        parts.append(layer(newId,[x,y,sz,sz]))
        modules.append(dict(id='edge-'+slug+'-'+variant,label=label+' '+variant,group='原子 · 独立复用',slot='room',w=6,h=5,parts=parts))
(r/'manifest.json').write_text(json.dumps(dict(scope='two corrective versions, no new atom count; original files unchanged',items=items,shadow=shadows),indent=2,ensure_ascii=False)+'\n')
(r/'kit.json').write_text(json.dumps(dict(schema=1,seed=20270103,groups=[],kit=dict(sources=sources,modules=modules)),indent=2,ensure_ascii=False)+'\n')
