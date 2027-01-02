from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import label,binary_dilation
p=Path(__file__).resolve().parent/'standing'
a=np.array(Image.open(p/'semantic-ai.png').convert('RGB'))
# The green islands at the shirt neckline belong to the torso, not sleeves.
g=(a[:,:,1]>160)&(a[:,:,0]<110)&(a[:,:,2]<110)
l,n=label(g);sizes=np.bincount(l.ravel());target=[]
for i in range(1,n+1):
 if sizes[i]>3000 or sizes[i]<6:continue
 yy,xx=np.where(l==i)
 if yy.mean()<365 and yy.mean()>280:target.append(i)
sel=binary_dilation(np.isin(l,target),iterations=1);a[sel]=(0,0,255)
# Tint all blue markings below the belt into the actual apron category. No
# visible RGB changes: this is only the segmentation label for those marks.
Y=np.arange(a.shape[0])[:,None]
stripe=(a[:,:,2]>100)&(a[:,:,0]<90)&(a[:,:,1]<80)&(Y>500)&(Y<662)
a[stripe]=(128,0,255)
Image.fromarray(a).save(p/'semantic.png')
print('collar',int(sel.sum()),'apron',int(stripe.sum()))
