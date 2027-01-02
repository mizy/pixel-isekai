"""Pack four original artisan textiles props, preserving atlas and normalized alpha matte."""
from pathlib import Path
from PIL import Image, ImageFilter
from scipy import ndimage
import numpy as np,hashlib,json,math
r=Path(__file__).parent;f=r/'source/artisan-textiles.png';a=Image.open(f).convert('RGBA')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
D=4;S=64*D;fy=58*D;pad=8*D;W=H=96*D
defs=[
 ('cloth-display-rack','布商陈列架','cloth-rack','木架、刺绣布卷',54,.20,.15,7),
 ('hand-loom','手工织机','loom','木织机、靛蓝经线',54,.22,.16,6),
 ('leather-tool-chest','皮匠工具箱','chest','木箱、皮料与工具',54,.22,.17,7),
 ('tailor-mannequin','裁缝衣架','mannequin','苔绿色绣边短衣、木制支架',54,.23,.16,7),
]
from grid_preflight import find_grid
grid=find_grid(np.array(a)[:,:,3])
assert grid['status']=='OBSERVED',grid
x,y=grid['cuts'];w,h=a.size
rects=dict(zip([v[0] for v in defs],[(0,0,x,y),(x,0,w,y),(0,y,x,h),(x,y,w,h)]))
(r/'preview/atlas-grid.json').write_text(json.dumps(grid,indent=2)+'\n')
items=[];sources=[];shadow={}
def add(id,label,slot,material,file,group='原子 · 村镇工坊织物'):
    sources.append(dict(id=id,label=label,group=group,slot=slot,material=material,source=f'art-source/scene-kit-v1/{r.name}/{file}'))
def alphaRGBA(mask,color=(32,37,49)):
    z=Image.new('RGBA',mask.size,(*color,0));z.putalpha(mask);return z
def cap(mask):return Image.fromarray(np.clip(mask,0,255).astype(np.uint8),'L')
def prepare_mask(slug,kind,mask):
    alpha=np.array(mask);ys,xs=np.where(alpha>=1);assert len(xs)>10
    x0=xs.min()//D*D;y0=ys.min()//D*D;x1=math.ceil((xs.max()+1)/D)*D;y1=math.ceil((ys.max()+1)/D)*D
    b=[int((x0-pad)//D),int((y0-pad)//D),int((x1-x0)//D),int((y1-y0)//D)]
    p=alphaRGBA(mask.crop((x0,y0,x1,y1)));file=f'shadows/{slug}-{kind}-4x.png';p.save(r/file)
    p.resize((b[2],b[3]),Image.Resampling.LANCZOS).save(r/f'shadows/{slug}-{kind}-1x.png')
    ref='at-sh-'+slug+'-'+('ca' if kind=='cast' else 'co');add(ref,slug+' '+kind+' 独立阴影','shadow-'+kind,'透明光照遮蔽',file,'原子 · 工坊织物独立阴影')
    return dict(ref=ref,rect=b,art4x=file,art1x=f'shadows/{slug}-{kind}-1x.png',peakAlpha=int(alpha.max()),centroid=[float(((xs-pad)/D).mean()),float(((ys-pad)/D).mean())])
for i,(slug,label,slot,material,maxlen,ax,ay,depth) in enumerate(defs):
    w,h=a.size
    rect=rects.get(slug,(round(w*(i%2)/2),round(h*(i//2)/2),round(w*((i%2)+1)/2),round(h*((i//2)+1)/2)))
    cell=a.crop(rect);raw=np.array(cell);alpha=raw[:,:,3].astype(float)
    # Preserve fine alpha-supported intentional foliage from the existing source, not only nearly opaque pixels.
    mask=alpha>=128
    labs,n=ndimage.label(mask,structure=np.ones((3,3)));cnt=np.bincount(labs.ravel());cnt[0]=0;assert cnt.max()>1000
    core=cnt[labs]>=12
    sup=ndimage.binary_dilation(core,iterations=2)
    clean=np.where(sup,alpha,0).astype(np.uint8)
    clean[clean>=246]=255;clean[clean<8]=0
    labels,_=ndimage.label(clean>=8,structure=np.ones((3,3)));counts=np.bincount(labels.ravel());counts[0]=0;clean[(counts[labels]<12)]=0
    raw[:,:,3]=clean;raw[raw[:,:,3]<8]=0;cell=Image.fromarray(raw);bb=cell.getbbox();assert min(bb[0],bb[1],cell.width-bb[2],cell.height-bb[3])>=1,(slug,bb,cell.size)
    crop=cell.crop(bb);crop.save(r/f'{slug}-raw.png')
    length=min(maxlen,max(crop.size)//4);w,h=[math.floor(q*length/max(crop.size)) for q in crop.size];assert w*4<=crop.width and h*4<=crop.height
    x0=(64-w)//2;y0=58-h if slot!='banner' else 7
    for d in (1,4):
        canvas=Image.new('RGBA',(64*d,64*d));canvas.alpha_composite(crop.resize((w*d,h*d),Image.Resampling.LANCZOS),(x0*d,y0*d));canvas.save(r/f'{slug}-{d}x.png')
    # Area-conserving low density sampling from genuine 4x preserves thin woven/wood details.
    if slug in ['cloth-display-rack','hand-loom','leather-tool-chest','tailor-mannequin']:Image.open(r/f'{slug}-4x.png').convert('RGBA').resize((64,64),Image.Resampling.BOX).save(r/f'{slug}-1x.png')
    ident='dot-at-'+slug;item=dict(id=ident,name=label,slot=slot,material=material,source='source/artisan-textiles.png',sourceSha256=sha(f),sourceRect=list(rect),crop=list(bb),sourceSize=list(crop.size),logicalSize=[w,h],logicalCanvas=[64,64],anchor=[32,58] if slot!='banner' else [32,7],raw=f'{slug}-raw.png',art1x=f'{slug}-1x.png',art4x=f'{slug}-4x.png',counted=True,matteProcessing=dict(coreThreshold=128,edgeLow=8,edgeHigh=246,dilationPixels=2,minResidualComponentNativePixels=12,originalAlphaRange=[int(alpha.min()),int(alpha.max())]))
    item['lowSampling']='genuine-4x-area-box' if slug in ['cloth-display-rack','hand-loom','leather-tool-chest','tailor-mannequin'] else 'direct-original-lanczos'
    items.append(item);add(ident,label,slot,material,item['art4x'])
    if slot=='banner':continue
    texture=r/item['art4x'];alpha=Image.open(texture).convert('RGBA').getchannel('A');raw=np.array(alpha).astype(float)
    # contact uses actual lower support pixels, not a generic oval behind the object.
    near=raw[max(0,fy-9*D):fy+1,:].max(axis=0)/255;xs=np.where(near>.30)[0];assert len(xs)>5
    footL,footR=xs.min(),xs.max();center=(footL+footR)/2+pad
    Y,X=np.mgrid[:H,:W];rx=max(2*D,(footR-footL)/2);ry=depth*D*.55
    broad=np.exp(-((X-center)/(rx*.96+1))**4*.75-((Y-(fy+pad-depth*D*.24))/(ry+1))**2*.85)
    near2=np.zeros(W);near2[pad:pad+S]=near
    tight=near2[None,:]*np.exp(-((Y-(fy+pad))/(1.25*D+1))**2*.9)
    contact=cap((broad*.38+tight*.75)*255*.40).filter(ImageFilter.GaussianBlur(.65*D))
    cast=alpha.transform((W,H),Image.Transform.AFFINE,(1,-ax/ay,-pad+(ax/ay)*(fy+pad),0,-1/ay,fy+(fy+pad)/ay),resample=Image.Resampling.BICUBIC)
    cast=cast.filter(ImageFilter.GaussianBlur(1.15*D)).point(lambda x:round(x*.33))
    A=prepare_mask(slug,'cast',cast);B=prepare_mask(slug,'contact',contact)
    assert A['peakAlpha']>15 and B['peakAlpha']>15 and A['centroid'][0]>B['centroid'][0],(slug,A,B)
    shadow[ident]=dict(cast=A,contact=B,projectedOffset=[ax,ay],groundDepth=depth,lightDirection=[-1,-1],casterSha256=sha(texture))

# Actual 2 reusable scene modules, each with independent shadow toggles; no game registration.
def layer(ref,x,y,w,h=None):return dict(ref=ref,box=[x,y,w,w if h is None else h],swap=False)
for kind in ('meadow','earth'):
    sources.append(dict(id='at-ground-'+kind,label=kind+' 既有无缝地表',group='原子 · 现有地表复用',slot='ground-'+kind,material='已有实际地表',source=f'art-source/scene-kit-v1/dot-seamless-terrain-20270101/materials/{kind}-4x.png'))
bases={style:[layer('at-ground-'+kind,x*2.5,y*1.75,2.5,1.75) for y in range(4) for x in range(4)] for style,kind in [('grove','meadow'),('trail','earth')]}

layouts={
 'grove':[('cloth-display-rack',.8,.8,2.7),('hand-loom',5.8,.8,2.9),('leather-tool-chest',1.3,3.5,2.9),('tailor-mannequin',5.7,3.5,2.8)],
 'trail':[('tailor-mannequin',.8,.8,2.8),('leather-tool-chest',5.8,.8,2.9),('hand-loom',1.3,3.5,2.9),('cloth-display-rack',5.7,3.5,2.7)]}
modules=[];spots={}
for style,placements in layouts.items():
    off=list(bases[style]);on=list(bases[style]);spots[style]={}
    for slug,x,y,w in placements:
        ref='dot-at-'+slug;obj=layer(ref,x,y,w);off.append(obj)
        for kind in ['cast','contact']:
            z=shadow[ref][kind];dx,dy,sw,sh=z['rect'];box=[x+dx*w/64,y+dy*w/64,sw*w/64,sh*w/64]
            assert min(box)>=0 and box[0]+box[2]<=10 and box[1]+box[3]<=7,(ref,box)
            on.append(dict(ref=z['ref'],box=box,swap=False))
        on.append(obj);spots[style][slug]=obj['box']
    for mode,parts in [('off',off),('on',on)]:
        modules.append(dict(id='dot-at-'+style+'-'+mode,label=style+' · '+mode,group='原子 · 村镇工坊织物组合验证',slot='room',w=10,h=7,parts=parts))
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='4 new original artisan textiles, standalone shadow layers; no formal map',items=items,shadow=shadow,layoutSpots=spots),ensure_ascii=False,indent=2)+'\n')
(r/'kit.json').write_text(json.dumps(dict(schema=1,seed=20270102,groups=[],kit=dict(sources=sources,modules=modules)),ensure_ascii=False,indent=2)+'\n')
print('4 artisan textiles; 8 independent shadow layers; 4 combination modules')
