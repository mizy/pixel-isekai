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
 'farmer':('赫克·短络腮胡脸','赫克·赤棕波浪短发'),
 'forest_hunter':('洛奎·棕肤短须脸','洛奎·墨棕碎发'),
 'ranger':('芬恩·绿瞳游侠脸','芬恩·深栗斜分发'),
 'tom':('汤姆·琥珀雀斑脸','汤姆·蜜栗蓬松发'),
 'bain':('班恩·棕瞳英气脸','班恩·墨蓝自然卷发')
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
entries={'face':[],'hair':[]};assets={'face':[],'hair':[]};provenance=[]
canvas=Image.new('RGBA',(5*420,5*410),'#273344')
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
            c=crop_component(im,(x0,y0,x1,y1));source[slot]=c
            stem=f'{who}-{d}-{slot}'
            c.save(HERE/'atoms'/f'{stem}-raw.png')
            provenance[-1]['directions'].setdefault(d,{})[slot]={'sourcePixels':list(c.size),'cropCell':[x0,y0,x1,y1],'upscaled':False}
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
    output=REPO/'art-source/actor-parts'/folder;page=Image.new('RGBA',(2200,2200))
    for i,(a,d,c) in enumerate(assets[slot]):
        x=(i%5)*440+4;y=(i//5)*440+4
        assert c.width <=432 and c.height<=432,(a['id'],d,c.size)
        a['views'][d]['head']['uv']=[x,y,c.width,c.height];page.alpha_composite(c,(x,y))
    page.save(output/'dot-extra-male-npc-heads.png',optimize=True)
    (output/'dot-extra-male-npc-heads.json').write_text(json.dumps(entries[slot],ensure_ascii=False,indent=2)+'\n')
canvas.save(HERE/'preview'/'initial-fit.png')
(HERE/'source-provenance.json').write_text(json.dumps(provenance,ensure_ascii=False,indent=2)+'\n')
print('50 genuine components, 10 candidate atoms, two pages')
