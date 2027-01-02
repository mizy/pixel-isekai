"""Reflow four separated actual alpha components, no scaling/painting or RGB change."""
from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np,json,hashlib
from grid_preflight import find_grid
r=Path(__file__).parent
src=r/'source/artisan-textiles-original.png'
dst=r/'source/artisan-textiles.png'
a=np.array(Image.open(src).convert('RGBA'))
def reflow(a):
    core=a[:,:,3]>=128
    labels,n=ndimage.label(core,structure=np.ones((3,3)))
    count=np.bincount(labels.ravel());count[0]=0
    large=np.where(count>=1000)[0]
    assert len(large)==4, ('not exactly four independent cores',large.tolist())
    # Refuse significant smaller disconnected core pixels; this is not a generic sprite segmentation oracle.
    assert int(count.sum()-count[large].sum())<=12, 'additional meaningful components'
    groups=[]
    for i in large:
        ys,xs=np.where(labels==i);groups.append((int(i),float(xs.mean()),float(ys.mean()),len(xs)))
    by_x=sorted(groups,key=lambda x:x[1]);left=sorted(by_x[:2],key=lambda x:x[2]);right=sorted(by_x[2:],key=lambda x:x[2])
    assert left[1][2]-left[0][2]>a.shape[0]*.2 and right[1][2]-right[0][2]>a.shape[0]*.2
    order=[left[0],right[0],left[1],right[1]]
    # Associate only antialiased neighbor pixels up to 2 native px to nearest distinct core.
    dist,nearest=ndimage.distance_transform_edt(~core,return_indices=True)
    owner=labels[nearest[0],nearest[1]]
    pieces=[]
    for i,*_ in order:
        support=(owner==i)&(dist<=2)&(a[:,:,3]>0)
        ys,xs=np.where(support);x,y,xx,yy=int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)
        z=a[y:yy,x:xx].copy();z[~support[y:yy,x:xx]]=0
        assert int((z[:,:,3]>=128).sum())==count[i]
        pieces.append((z,[x,y,xx,yy],int(count[i]),i))
    W=max(z.shape[1] for z,*_ in pieces)+32;H=max(z.shape[0] for z,*_ in pieces)+32
    out=np.zeros((H*2,W*2,4),dtype=np.uint8);rows=[]
    for j,(z,box,n,i) in enumerate(pieces):
        x=(j%2)*W+(W-z.shape[1])//2;y=(j//2)*H+(H-z.shape[0])//2
        out[y:y+z.shape[0],x:x+z.shape[1]]=z
        assert np.array_equal(out[y:y+z.shape[0],x:x+z.shape[1]][z[:,:,3]>=128],a[box[1]:box[3],box[0]:box[2]][labels[box[1]:box[3],box[0]:box[2]]==i])
        rows.append(dict(originalBoundingBox=box,reflowBoundingBox=[x,y,x+z.shape[1],y+z.shape[0]],exactCorePixels=n))
    assert sum(z['exactCorePixels'] for z in rows)==int(core.sum()), 'lost core'
    return out,rows
old=find_grid(a[:,:,3]);assert old['status']=='FAIL'
out,rows=reflow(a);new=find_grid(out[:,:,3]);assert new['status']=='OBSERVED'
# Genuine source mutation that connects two cores, and removes one core: both rejected.
negatives=[]
for mode in ['bridge','erase']:
    b=a.copy()
    if mode=='bridge':
        # top-left and top-right centers connected by a continuous opaque row
        b[350,400:1000]=[100,100,100,255]
    else:
        b[630:,:650]=0
    try:reflow(b)
    except AssertionError:negatives.append({'mode':mode,'status':'FAIL'})
    else:raise AssertionError('bad input accepted '+mode)
Image.fromarray(out).save(dst)
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
(r/'preview/reflow-source.json').write_text(json.dumps(dict(scope='Native 4-component overlap fallback; original pixels never scaled or repainted, only ownership of alpha edge assigned by nearest core.',sourceSha256=sha(src),atlasSha256=sha(dst),old=old,new=new,rows=rows,negativeCases=negatives),indent=2)+'\n')
print(old,new,rows,negatives)
