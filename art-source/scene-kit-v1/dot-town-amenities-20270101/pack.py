"""Build five original town amenities and optional fabric accent, independent shadow masks."""
from pathlib import Path
from PIL import Image, ImageFilter
from scipy import ndimage
import numpy as np,hashlib,json,math
r=Path(__file__).parent;f=r/'source/town-amenities.png';a=Image.open(f).convert('RGBA')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
D=4;S=64*D;fy=58*D;pad=8*D;W=H=96*D
defs=[
 ('slate-well','蓝瓦汲水井','well','灰石、板岩、木',56,.34,.20,8),
 ('market-stall','青篷手作摊','stall','蜂蜜木、青布、陶',58,.38,.22,10),
 ('ironwood-bench','卷铁木长椅','bench','橡木、锻铁',54,.29,.16,5),
 ('wayfinder','晨星方向牌','signpost','橡木、蓝釉',57,.32,.19,3),
 ('lavender-planter','薰衣草石花圃','planter','石灰石、花叶',57,.20,.15,8),
 ('sun-pennant','日纹青布挂旗','banner','织物、金线',54,0,0,0)
]
rects={'slate-well':(125,4,505,480),'market-stall':(680,0,1155,446),'ironwood-bench':(40,487,578,875),'wayfinder':(725,442,1102,888),'lavender-planter':(30,885,615,1271),'sun-pennant':(725,885,1105,1305)}
items=[];sources=[];shadow={}
def add(id,label,slot,material,file,group='原子 · 城镇设施'):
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
    ref='dot-t-sh-'+slug+'-'+('ca' if kind=='cast' else 'co');add(ref,slug+' '+kind+' 独立阴影','shadow-'+kind,'透明光照遮蔽',file,'原子 · 城镇独立阴影')
    return dict(ref=ref,rect=b,art4x=file,art1x=f'shadows/{slug}-{kind}-1x.png',peakAlpha=int(alpha.max()),centroid=[float(((xs-pad)/D).mean()),float(((ys-pad)/D).mean())])
for i,(slug,label,slot,material,maxlen,ax,ay,depth) in enumerate(defs):
    w,h=a.size
    rect=rects.get(slug,(round(w*(i%2)/2),round(h*(i//2)/3),round(w*((i%2)+1)/2),round(h*((i//2)+1)/3)))
    cell=a.crop(rect);raw=np.array(cell);mask=raw[:,:,3]>=110
    labs,n=ndimage.label(mask,structure=np.ones((3,3)));cnt=np.bincount(labs.ravel());cnt[0]=0;assert cnt.max()>100
    sup=ndimage.binary_dilation(cnt[labs]>=max(12,cnt.max()*.0018),iterations=3)
    raw[:,:,3]=np.where(sup,raw[:,:,3],0);raw[raw[:,:,3]<8]=0;cell=Image.fromarray(raw);bb=cell.getbbox();assert min(bb[0],bb[1],cell.width-bb[2],cell.height-bb[3])>=1,(slug,bb,cell.size)
    crop=cell.crop(bb);crop.save(r/f'{slug}-raw.png')
    length=min(maxlen,max(crop.size)//4);w,h=[round(q*length/max(crop.size)) for q in crop.size];assert w*4<=crop.width and h*4<=crop.height
    x0=(64-w)//2;y0=58-h if slot!='banner' else 7
    for d in (1,4):
        canvas=Image.new('RGBA',(64*d,64*d));canvas.alpha_composite(crop.resize((w*d,h*d),Image.Resampling.LANCZOS),(x0*d,y0*d));canvas.save(r/f'{slug}-{d}x.png')
    ident='dot-town-'+slug;item=dict(id=ident,name=label,slot=slot,material=material,source='source/town-amenities.png',sourceSha256=sha(f),sourceRect=list(rect),crop=list(bb),sourceSize=list(crop.size),logicalSize=[w,h],logicalCanvas=[64,64],anchor=[32,58] if slot!='banner' else [32,7],raw=f'{slug}-raw.png',art1x=f'{slug}-1x.png',art4x=f'{slug}-4x.png',counted=slot!='banner')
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
# Actual reusable compositions based on existing native terrain tile atom instances.
def layer(ref,x,y,w,h=None):return dict(ref=ref,box=[x,y,w,w if h is None else h],swap=False)
def ground(style):
    return [layer('brick' if (style=='market' and 2<=x<=9 and 1<=y<=6) or (style=='garden' and 4<=x<=7) else 'grass',x,y,1) for y in range(8) for x in range(12)]
layouts={
 'market': [('market-stall',2.6,.7,3.6),('slate-well',7.4,.8,2.65),('wayfinder',.7,3.0,1.65),('lavender-planter',9.0,4.3,2.0),('ironwood-bench',4.2,4.25,2.15)],
 'garden':[('slate-well',4.7,.7,2.75),('market-stall',.8,1.65,3.5),('wayfinder',8.65,1.0,1.75),('ironwood-bench',8.5,4.15,2.2),('lavender-planter',1.4,4.4,2.1)]
}
modules=[];spots={}
for style,placements in layouts.items():
    base=ground(style);off=list(base);on=list(base);motion=list(base);spots[style]={}
    for slug,x,y,w in placements:
        ref='dot-town-'+slug;obj=layer(ref,x,y,w);off.append(obj)
        for kind in ['cast','contact']:
            z=shadow[ref][kind];dx,dy,sw,sh=z['rect'];box=[x+dx*w/64,y+dy*w/64,sw*w/64,sh*w/64];assert min(box)>=0 and box[0]+box[2]<=12 and box[1]+box[3]<=8,(ref,box)
            l=dict(ref=z['ref'],box=box,swap=False);on.append(l)
            if not(slug=='lavender-planter' and kind=='cast'):motion.append(l)
        on.append(obj)
        if slug!='lavender-planter':motion.append(obj)
        spots[style][slug]={'box':obj['box'],'shadow':shadow[ref]['cast']['rect']}
    # Extra mount-only cloth accent: suspend in the empty space along the stall’s near-right pole.
    x,y,w=next((x,y,w) for s,x,y,w in placements if s=='market-stall')
    pennant=layer('dot-town-sun-pennant',x+w*.66,y+w*.22,w*.40)
    off.append(pennant);on.append(pennant);spots[style]['sun-pennant']={'box':pennant['box']}
    for mode,parts in [('off',off),('on',on),('motion',motion)]:
        modules.append(dict(id='dot-town-'+style+'-'+mode,label=('手作市集' if style=='market' else '花圃小广场')+' · '+{'off':'无投影','on':'独立投影','motion':'动态基底'}[mode],group='原子 · 城镇组合验证',slot='plaza',w=12,h=8,parts=parts))
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='5 new scene atom groups plus a hanging cloth accent (not included in count); no formal map',items=items,shadow=shadow,layoutSpots=spots),ensure_ascii=False,indent=2)+'\n')
(r/'kit.json').write_text(json.dumps(dict(schema=1,seed=20270105,groups=[],kit=dict(sources=sources,modules=modules)),ensure_ascii=False,indent=2)+'\n')
print('5 ground atoms, 1 optional hanging accent, 10 shadow masks + 6 reusable modules')
