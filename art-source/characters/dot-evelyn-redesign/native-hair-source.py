"""Natural complete hairstyle uses the real independent no-hat painting.

The original hatted segmentation remains unchanged as exact source
reconstruction. Unlike stitching a different crown to hatted shaded
hair, the native removable hair asset is the full coherent no-hat image.
"""
from pathlib import Path
from PIL import Image
from scipy.ndimage import distance_transform_edt
import json,hashlib,numpy as np
D=Path(__file__).resolve().parent
R=Path.cwd();V=R/'.verify/character-split/dot-evelyn-nohat'
m=json.loads((D/'assembly-completed.json').read_text());u=json.loads((V/'assembly.json').read_text())
H,W=u['h'],u['w']
for d in ['down','se','right','ne','up']:
    h=next(p for p in u['parts'][d] if p['id']=='hair');hr=[h['x'],h['y'],h['width'],h['height']]
    a=np.zeros((H,W,4),np.uint8);x,y,w,hh=hr
    a[y:y+hh,x:x+w]=np.asarray(Image.open(V/d/'hair.png').convert('RGBA'))
    f=next(p for p in m['views'][d]['parts'] if p['id']=='face');fx,fy,fw,fh=f['rect']
    b=np.zeros_like(a);b[fy:fy+fh,fx:fx+fw]=np.asarray(Image.open(D/'parts'/d/'face.png').convert('RGBA'))
    yy,xx=np.indices((H,W))
    # Fill only small real hidden crown overlap, if the true no-hat
    # painting does not cover the registered bare scalp immediately below.
    # The separate actual no-hat zone sometimes carried a warm skin
    # fringe at the temple. Indigo has a genuinely cool neutral chroma.
    ar,ag,ab=np.moveaxis(a[:,:,:3].astype('int16'),-1,0)
    peach=(ar>164)&(ag>108)&(ar-ag>=22)&(ag-ab>=8)
    a[(a[:,:,3]>0)&peach]=0
    hair=a[:,:,3]>127
    # Only the genuinely hidden crown under the real original hat needs
    # completion; do not fill visible forehead or skin.
    k=next(p for p in m['views'][d]['parts'] if p['id']=='hat')
    hx,hy,hw,hh=k['rect'];hmask=np.zeros((H,W),bool)
    hmask[hy:hy+hh,hx:hx+hw]=np.asarray(Image.open(D/'parts'/d/'hat.png').convert('RGBA'))[:,:,3]>127
    upper=(b[:,:,3]>127)&(yy<fy+int(fh*.37))&hmask
    needed=upper&(~hair)
    # Restrict overlap to actual dark interior hair, not white/skin
    # antialias edges; legitimate old hair remains exact in source.
    from scipy.ndimage import binary_erosion
    genuine=binary_erosion(hair,iterations=2)&(ar<165)&(ag<153)&(ab<180)
    dist,ii=distance_transform_edt(~genuine,return_indices=True)
    small=needed&(dist<=14)
    if small.any():
        a[small]=a[ii[0][small],ii[1][small]]
    ys,xs=np.where(a[:,:,3]>0);l,r,t,bottom=int(xs.min()),int(xs.max()+1),int(ys.min()),int(ys.max()+1)
    p=D/'parts'/d/'hair-native.png';Image.fromarray(a[t:bottom,l:r]).save(p)
    m['views'][d]['nativeHair']={'rect':[l,t,r-l,bottom-t],'source':'registered no-hat source, genuine independent hair','sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'upperScalpUncoveredBefore':int(needed.sum()),'upperScalpUncoveredAfter':int((needed&(~small)).sum()),'realTextureOverlapPixels':int(small.sum())}
(D/'assembly-completed.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
