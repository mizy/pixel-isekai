"""Find actual clear central gutters in original transparent atlases; do not assume equal grid."""
import numpy as np
def find_grid(alpha, lo=.35, hi=.65):
    if alpha.ndim!=2 or min(alpha.shape)<128:return {'status':'FAIL','reason':'invalid native atlas'}
    h,w=alpha.shape;core=alpha>=128
    def cut(profile):
        n=len(profile);a,b=int(n*lo),int(n*hi);zeros=np.where(profile[a:b]==0)[0]+a
        if not len(zeros):return None
        runs=np.split(zeros,np.where(np.diff(zeros)>1)[0]+1)
        run=max(runs,key=lambda q:(len(q),-abs(float(q.mean())-n/2)))
        if len(run)<4:return None
        return {'cut':int((run[0]+run[-1])//2),'gutter':[int(run[0]),int(run[-1])+1],'width':len(run)}
    x,y=cut(core.sum(0)),cut(core.sum(1));eq=[w//2,h//2]
    result={'schema':'source-atlas-grid-v1','actualSourceSize':[w,h],'equalGridEdgeCore':[int(core[:,eq[0]].sum()),int(core[eq[1],:].sum())],'status':'FAIL'}
    if x is None or y is None:return {**result,'reason':'no central transparent core gutter','axes':[x,y]}
    cx,cy=x['cut'],y['cut'];cells=[core[:cy,:cx],core[:cy,cx:],core[cy:,:cx],core[cy:,cx:]]
    edge=[int(c[0].sum()+c[-1].sum()+c[:,0].sum()+c[:,-1].sum()) for c in cells];sizes=[int(c.sum()) for c in cells]
    if any(edge) or min(sizes)<1000:return {**result,'reason':'edge or empty quadrant','edgeCorePixels':edge,'cellCorePixels':sizes}
    return {**result,'status':'OBSERVED','cuts':[cx,cy],'axes':[x,y],'edgeCorePixels':edge,'cellCorePixels':sizes}
