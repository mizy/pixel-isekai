"""Independent 5-view face/hair image atoms. Preserve generated source and source pixel density.
Geometry metadata uses the shared native male head coordinate system, adult head=.86 is applied in runtime once.
"""
import json,hashlib,time
from pathlib import Path
import numpy as np
from scipy.ndimage import label,binary_dilation
from PIL import Image,ImageDraw
HERE=Path(__file__).resolve().parent;REPO=HERE.parents[2]
dirs=['down','se','right','ne','up']
people={
 'lily':('莉莉·暖棕眼温柔脸','莉莉·栗棕短卷发'),
 'nico':('妮可·浅绿眼清秀脸','妮可·苔绿叶形短发')
}
centers=[3.5,6,7,19,-1];widths=[334,321,333,325,335]
# Whole-layer box adjustments calibrated with native face/head and hair coverage.
# [horizontal scale, y offset (unscaled), height scale, lateral shift]
fitfile=HERE/'fit.json'
adjustments=json.loads(fitfile.read_text()) if fitfile.exists() else {}
def crop_component(im,cell):
    a=np.array(im.crop(cell).convert('RGBA'));l,n=label(a[:,:,3]>96)
    counts=np.bincount(l.ravel());counts[0]=0
    largest=counts.max();assert largest>10000,(cell,largest)
    keep=np.flatnonzero(counts>=max(35,largest*.0015))
    mask=binary_dilation(np.isin(l,keep),iterations=2)
    a[:,:,3]=np.where(mask,a[:,:,3],0);a[a[:,:,3]<7]=0
    out=Image.fromarray(a);return out.crop(out.getbbox())
def remove_nico_warm_islands(source):
    # Observed warm skin fragments baked into otherwise green hair. Remove actual
    # color connected fragments, preserve green strands and original atlas.
    a=np.array(source);r,g,b,alpha=np.moveaxis(a.astype(int),-1,0)
    strong=(alpha>7)&(r-g>=8)&(r-b>=20)&(r>=72)
    soft=(alpha>7)&(r-g>=3)&(r-b>=15)&(r>=60)
    remove=strong|(binary_dilation(strong,iterations=1)&soft)
    a[remove]=0
    return Image.fromarray(a),{'removedPixels':int(remove.sum()),'strongOpaqueBefore':int((strong&(alpha>128)).sum()),'strongOpaqueAfter':int(((a[:,:,3]>128)&strong).sum())}
entries={'face':[],'hair':[]};assets={'face':[],'hair':[]};provenance=[]
canvas=Image.new('RGBA',(5*420,len(people)*410),'#273344')
draw=ImageDraw.Draw(canvas)
for ri,(who,names) in enumerate(people.items()):
    raw=(HERE/'source'/f'{who}.png').read_bytes();im=Image.open(HERE/'source'/f'{who}.png').convert('RGBA')
    rows=(np.array(im)[:,:,3]>96).sum(axis=1)
    cut=min(range(int(im.height*.44),int(im.height*.60)),key=lambda y:rows[y]);assert rows[cut]==0,(who,cut,rows[cut])
    atom={slot:{'slot':slot,'id':f'dot-{who}-{slot}','name':names[k],'views':{}} for k,slot in enumerate(['face','hair'])}
    provenance.append({'actor':who,'source':f'source/{who}.png','sourceHash':hashlib.sha256(raw).hexdigest(),'sourcePixels':list(im.size),'rowSplit':cut,'directions':{}})
    for di,d in enumerate(dirs):
        source={}
        for slot in ['face','hair']:
            y0,y1=(0,cut) if slot=='face' else (cut,im.height)
            x0,x1=round(di*im.width/5),round((di+1)*im.width/5)
            c=crop_component(im,(x0,y0,x1,y1));stem=f'{who}-{d}-{slot}';cleaning=None
            if who=='nico' and slot=='hair':
                c.save(HERE/'atoms'/f'{stem}-original-cut.png');c,cleaning=remove_nico_warm_islands(c)
            source[slot]=c
            c.save(HERE/'atoms'/f'{stem}-raw.png')
            provenance[-1]['directions'].setdefault(d,{})[slot]={'sourcePixels':list(c.size),'cropCell':[x0,y0,x1,y1],'upscaled':False,**({'warmFragmentCleanup':cleaning} if cleaning is not None else {})}
            assets[slot].append((atom[slot],d,c))
            if slot=='face':
                w=widths[di];box=[centers[di]-w/2,-347,w,350];mode='replace'
            else:
                fa=source['face'];ratio=c.width/fa.width;w=max(362,min(434,widths[di]*ratio))
                h=w*c.height/c.width
                sx,dy,sy,dx=adjustments.get(who,{}).get(d,[1,0,1,0])
                w*=sx;h*=sy;x=centers[di]-w/2+dx;top=-383+dy
                box=[round(v/1.16,5) for v in [x,top,w,h]];mode='over'
            atom[slot]['views'][d]={'head':{'uv':None,'box':box,'mode':mode}}
        for slot,factor in [('face',.86),('hair',.86*1.16)]:
            x,y,w,h=[round(v*factor) for v in atom[slot]['views'][d]['head']['box']]
            canvas.alpha_composite(source[slot].resize((w,h),Image.Resampling.LANCZOS),(di*420+210+x,ri*410+375+y))
        draw.text((di*420+15,ri*410+390),f'{who} / {d}',fill='white')
    for s in entries:entries[s].append(atom[s])
for slot,folder in [('face','faces'),('hair','hair')]:
    output=REPO/'art-source/actor-parts'/folder;page=Image.new('RGBA',(2200,len(people)*440))
    for i,(a,d,c) in enumerate(assets[slot]):
        x=(i%5)*440+4;y=(i//5)*440+4
        assert c.width <=432 and c.height<=432,(a['id'],d,c.size)
        a['views'][d]['head']['uv']=[x,y,c.width,c.height];page.alpha_composite(c,(x,y))
    page.save(output/'dot-fourth-heads-throughput-v2.png',optimize=True)
    (output/'dot-fourth-heads-throughput-v2.json').write_text(json.dumps(entries[slot],ensure_ascii=False,indent=2)+'\n')
canvas.save(HERE/'preview'/'initial-fit.png')
(HERE/'source-provenance.json').write_text(json.dumps(provenance,ensure_ascii=False,indent=2)+'\n')
print('20 genuine components, 4 candidate atoms, two pages')
