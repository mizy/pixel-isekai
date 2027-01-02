from pathlib import Path
import numpy as np
from scipy.ndimage import label,binary_dilation
from PIL import Image
p=Path(__file__).resolve().parent/'standing'
im=Image.open(p/'semantic-ai.png').convert('RGB');a=np.array(im)
mask=(a[:,:,0]>190)&(a[:,:,1]>190)&(a[:,:,2]<90)
g,n=label(mask);counts=np.bincount(g.ravel())
selected=np.flatnonzero((counts>=200)&(counts<=1200));s=binary_dilation(np.isin(g,selected),iterations=2)
a[s]=(255,128,0);Image.fromarray(a).save(p/'semantic.png')
print('hair clip islands',selected.tolist(),int(s.sum()))
