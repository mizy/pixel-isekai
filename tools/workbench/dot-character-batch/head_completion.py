"""Remove duplicate reference facial feature pixels in hidden completion only."""
import numpy as np
from scipy.ndimage import binary_erosion,distance_transform_edt,gaussian_filter

def clean_hidden_reference_face(template,visible_face,visible_hair,y,chin):
    ref=template[:,:,:3].astype('float64')
    r,g,b=np.moveaxis(ref,-1,0)
    alpha=template[:,:,3]>0
    near=distance_transform_edt(~visible_face)<24
    # The actual original retains its eye/ear contour. If the bald-source
    # contour is displaced a few pixels, use only clean source skin around
    # it, not a second eye/ear outline inside the completed alpha.
    target=visible_hair&near&alpha&binary_erosion(alpha,iterations=4)&(y>chin-46)
    good=alpha&(r>185)&(g>120)&(b>80)&(r-g>12)&(g-b>5)&(r-g<55)
    _,ix=distance_transform_edt(~good,return_indices=True)
    local=ref[ix[0],ix[1]]
    smoothed=gaussian_filter(local,sigma=(2,2,0))
    feature=target&(~good)
    template[feature,:3]=np.round(smoothed[feature]).astype('uint8')
    return int(feature.sum())
