"""Registered shoulder-mantle and sleeve source ownership/completion."""
import numpy as np
from scipy.ndimage import binary_dilation,binary_fill_holes,distance_transform_edt,label

def green_mask(rgb,expand=0):
    cm=rgb.astype('int16');mask=(cm[:,:,1]>150)&(cm[:,:,1]>cm[:,:,0]+65)&(cm[:,:,1]>cm[:,:,2]+65)
    return binary_dilation(binary_fill_holes(mask),iterations=expand) if expand else mask

def split_mantle(capeMask,start,end,owner,visible,blank,visibleOwnership=False):
    cm=green_mask(capeMask[:,start:end],2);visible['cape']=blank()
    for k in (['coat','sleeve0','sleeve1'] if visibleOwnership else ['coat']):
        if k not in visible:continue
        sel=cm&owner(k);visible['cape'][sel]=visible[k][sel];visible[k][sel]=0
    if visibleOwnership:
        # A true visible mantle can have disconnected antialiased dark
        # edge fragments left by the generated zone map. Only original
        # fragments near the known cape and wholly in its vertical band
        # move to its own layer; keep the main connected vest intact.
        coat=visible['coat'];lab,n=label(coat[:,:,3]>0)
        sizes=np.bincount(lab.ravel());sizes[0]=0;main=sizes.argmax()
        cy,_=np.where(visible['cape'][:,:,3]>0)
        if len(cy):
            dist=distance_transform_edt(~(visible['cape'][:,:,3]>0))
            for j in range(1,n+1):
                if j==main:continue
                sel=lab==j;yy,_=np.where(sel)
                if len(yy) and yy.min()>=cy.min()-5 and yy.max()<=cy.max()+12 and dist[sel].min()<=35:
                    visible['cape'][sel]=coat[sel];coat[sel]=0
    return cm

def complete_sleeves(sleeveRef,sleeveRefMask,start,end,owner,visible,add,maskfg,capeMask,config,gs,G,Y,coatP,skirtP):
    sf=sleeveRef[:,start:end];sm=green_mask(sleeveRefMask[:,start:end])&maskfg(sf)
    s0=owner('sleeve0');s1=owner('sleeve1');_,nearest=distance_transform_edt(~(s0|s1),return_indices=True)
    occluders=owner('coat')|owner('cape')
    if config.get('fillHairCoveredGarments'):occluders|=owner('hair')
    for ss in [0,1]:
        key='sleeve'+str(ss)
        if key not in visible:continue
        belongs=(s0 if ss==0 else s1)[nearest[0],nearest[1]]
        add(key,sm&belongs&occluders,sf)
    if capeMask is not None:
        covered=owner('cape')
        if config.get('fillHairCoveredGarments'):
            mask=green_mask(capeMask[:,start:end],2)
            # True bald/no-arm source supplies the cape hidden underneath hair;
            # layer order remains above sleeves, below the original hair.
            add('cape',mask&G&owner('hair'),gs)
            covered|=(owner('hair')|owner('sleeve0')|owner('sleeve1')|owner('hand0')|owner('hand1'))&(Y>=coatP['y'])&(Y<skirtP['y'])
        add('coat',maskfg(sf)&covered&(~sm),sf)

def hand_tool_ownership(visible,start,regions):
    """Move actual independent notebook/chalk fragments, not any hand skin."""
    if not regions or 'skirt' not in visible:return
    for k in ['hand0','hand1']:
        if k not in visible:continue
        a=visible[k];lab,n=label(a[:,:,3]>0);counts=np.bincount(lab.ravel());counts[0]=0
        if n<2:continue
        primary=counts.argmax()
        for j in range(1,n+1):
            if j==primary:continue
            sel=lab==j;yy,xx=np.where(sel)
            if not len(yy):continue
            if any(xx.min()+start>=x0-3 and xx.max()+start<=x1+3 and yy.min()>=y0-3 and yy.max()<=y1+3 for x0,y0,x1,y1 in regions):
                visible['skirt'][sel]=a[sel];a[sel]=0
