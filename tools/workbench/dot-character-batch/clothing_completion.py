"""Registered shoulder-mantle and sleeve source ownership/completion."""
import numpy as np
from scipy.ndimage import binary_dilation,binary_fill_holes,distance_transform_edt

def green_mask(rgb,expand=0):
    cm=rgb.astype('int16');mask=(cm[:,:,1]>150)&(cm[:,:,1]>cm[:,:,0]+65)&(cm[:,:,1]>cm[:,:,2]+65)
    return binary_dilation(binary_fill_holes(mask),iterations=expand) if expand else mask

def split_mantle(capeMask,start,end,owner,visible,blank):
    cm=green_mask(capeMask[:,start:end],2);visible['cape']=blank()
    sel=cm&owner('coat');visible['cape'][sel]=visible['coat'][sel];visible['coat'][sel]=0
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
