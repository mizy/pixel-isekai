"""Pack four original tabletop props props, preserving atlas and normalized alpha matte."""
from pathlib import Path
from PIL import Image, ImageFilter
from scipy import ndimage
import numpy as np,hashlib,json,math
r=Path(__file__).parent;f=r/'source/tabletop-props.png';a=Image.open(f).convert('RGBA')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
D=4;S=64*D;fy=58*D;pad=8*D;W=H=96*D
defs=[
 ('scribe-kit','书卷墨水托盘','scribe','皮革、黄铜、羽毛、木',54,.16,.13,4),
 ('potion-rack','三色药瓶托架','potion','木、玻璃、软木',54,.15,.12,4),
 ('bread-honey','面包蜂蜜托盘','food','面包、蜂蜜、木、布',54,.15,.12,4),
 ('tea-service','花纹瓷茶具','tea','釉瓷、黄铜、茶',54,.15,.12,4),
]
rects={'scribe-kit':(0,0,656,590),'potion-rack':(656,0,1312,550),'bread-honey':(0,590,656,1199),'tea-service':(656,550,1312,1199)}
items=[];sources=[];shadow={}
def add(id,label,slot,material,file,group='原子 · 桌面小物'):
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
    ref='tp-sh-'+slug+'-'+('ca' if kind=='cast' else 'co');add(ref,slug+' '+kind+' 独立阴影','shadow-'+kind,'透明光照遮蔽',file,'原子 · 桌面独立阴影')
    return dict(ref=ref,rect=b,art4x=file,art1x=f'shadows/{slug}-{kind}-1x.png',peakAlpha=int(alpha.max()),centroid=[float(((xs-pad)/D).mean()),float(((ys-pad)/D).mean())])
for i,(slug,label,slot,material,maxlen,ax,ay,depth) in enumerate(defs):
    w,h=a.size
    rect=rects.get(slug,(round(w*(i%2)/2),round(h*(i//2)/3),round(w*((i%2)+1)/2),round(h*((i//2)+1)/3)))
    cell=a.crop(rect);raw=np.array(cell);alpha=raw[:,:,3].astype(float)
    # Find the opaque subject in the
    # delivered alpha, retain connected silhouettes and holes, remove the matte.
    mask=alpha>=237
    labs,n=ndimage.label(mask,structure=np.ones((3,3)));cnt=np.bincount(labs.ravel());cnt[0]=0;assert cnt.max()>1000
    core=cnt[labs]>=max(12,cnt.max()*.0018)
    sup=ndimage.binary_dilation(core,iterations=2)
    clean=np.where(sup,np.clip((alpha-215)/27,0,1)*255,0).astype(np.uint8)
    clean[core & (alpha>=242)]=255
    labels,_=ndimage.label(clean>=8,structure=np.ones((3,3)));counts=np.bincount(labels.ravel());counts[0]=0;clean[(counts[labels]<12)]=0
    raw[:,:,3]=clean;raw[raw[:,:,3]<8]=0;cell=Image.fromarray(raw);bb=cell.getbbox();assert min(bb[0],bb[1],cell.width-bb[2],cell.height-bb[3])>=1,(slug,bb,cell.size)
    crop=cell.crop(bb);crop.save(r/f'{slug}-raw.png')
    length=min(maxlen,max(crop.size)//4);w,h=[math.floor(q*length/max(crop.size)) for q in crop.size];assert w*4<=crop.width and h*4<=crop.height
    x0=(64-w)//2;y0=58-h if slot!='banner' else 7
    for d in (1,4):
        canvas=Image.new('RGBA',(64*d,64*d));canvas.alpha_composite(crop.resize((w*d,h*d),Image.Resampling.LANCZOS),(x0*d,y0*d));canvas.save(r/f'{slug}-{d}x.png')
    ident='dot-tp-'+slug;item=dict(id=ident,name=label,slot=slot,material=material,source='source/tabletop-props.png',sourceSha256=sha(f),sourceRect=list(rect),crop=list(bb),sourceSize=list(crop.size),logicalSize=[w,h],logicalCanvas=[64,64],anchor=[32,58] if slot!='banner' else [32,7],raw=f'{slug}-raw.png',art1x=f'{slug}-1x.png',art4x=f'{slug}-4x.png',counted=True,matteProcessing=dict(coreThreshold=237,edgeLow=215,edgeHigh=242,dilationPixels=2,minResidualComponentNativePixels=12,originalAlphaRange=[int(alpha.min()),int(alpha.max())]))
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


# Real tabletop supports from original independent furniture, never reuse a floor plane behind the host.
hosts={
 'desk':dict(ref='tp-host-desk',file='writing-desk-4x.png',surface=[[26,83],[226,83],[230,134],[25,134]],anchor=[128,121]),
 'sideboard':dict(ref='tp-host-sideboard',file='cream-sideboard-4x.png',surface=[[25,45],[229,45],[233,88],[23,88]],anchor=[128,76]),
}
for h in hosts.values():
 sources.append(dict(id=h['ref'],label=h['ref'],group='原子 · 既有桌面支撑',slot='table-support',material='既有独立家具',source='art-source/scene-kit-v1/dot-interior-atoms-20270101/'+h['file']))
def layer(ref,box):return dict(ref=ref,box=list(box),swap=False)
modules=[];support={}
for name,h in hosts.items():
 hostbox=[16/48,16/48,256/48,256/48];host=layer(h['ref'],hostbox)
 for a in items:
  id=a['id'];slug=id[len('dot-tp-'):];width=88;x=(16+h['anchor'][0]-width/2)/48;y=(16+h['anchor'][1]-58*width/64)/48;w=width/48;obj=layer(id,[x,y,w,w])
  off=[host,obj];on=[host]
  for k in ['cast','contact']:
   z=shadow[id][k];dx,dy,sw,sh=z['rect'];on.append(layer(z['ref'],[x+dx*w/64,y+dy*w/64,sw*w/64,sh*w/64]))
  on.append(obj)
  for mode,parts in [('off',off),('on',on)]:
   modules.append(dict(id=id+'-'+name+'-'+mode,label=a['name']+' · '+name+' · '+mode,group='原子 · 桌面组合验证',slot='tabletop',w=6,h=6,parts=parts))
  support[id+'-'+name]=dict(host=h['ref'],supportPolygon=h['surface'],hostSource=h['file'],anchorInHost=h['anchor'],objectBox=obj['box'],hostBox=hostbox)
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='4 original tabletop props, separate contact/cast shadows on declared furniture top support, no formal map',items=items,shadow=shadow,support=support,hosts=hosts),ensure_ascii=False,indent=2)+'\n')
(r/'kit.json').write_text(json.dumps(dict(schema=1,seed=20270102,groups=[],kit=dict(sources=sources,modules=modules)),ensure_ascii=False,indent=2)+'\n')
print('4 new tabletop props, 8 shadow layers, 16 native combinations')
