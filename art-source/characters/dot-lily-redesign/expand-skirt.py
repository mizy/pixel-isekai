"""Use actual wider skirt edit with exact semantic selection.
Preserve every other original revised source pixel and all existing pose
coordinates. New skirt colors are sourced from the painted edit, not
procedurally drawn; keep both input images and original label map."""
from pathlib import Path
from PIL import Image
import numpy as np
D=Path(__file__).resolve().parent/'standing'
a=np.asarray(Image.open(D/'concept-initial-fit.png').convert('RGB')).copy()
sem=np.asarray(Image.open(D/'semantic-initial-fit.png').convert('RGB')).copy()
b=np.asarray(Image.open(D/'expanded-skirt-edit.png').convert('RGB'))
m=np.asarray(Image.open(D/'expanded-skirt-semantic.png').convert('RGB'),dtype=np.int16)
r,g,blue=np.moveaxis(m,-1,0);green=(g>145)&(g-r>60)&(g-blue>60)
actual=(b.min(2)<220)|((b.max(2).astype('int16')-b.min(2))>10)
old=(sem==[128,0,255]).all(2);background=(sem==[0,0,0]).all(2)
y=np.arange(a.shape[0])[:,None]
from scipy.ndimage import binary_dilation,binary_fill_holes
# Follow the complete revised painted skirt, including its apron and gold
# hem. A narrow mask expansion recovers real antialiased source edges;
# the old non-skirt source ownership always wins over the edit.
green=binary_dilation(binary_fill_holes(green),iterations=2)
sel=green&actual&(old|background)&(y>=415)&(y<=712)
# Preserve all unselected original pixels, including hands and collar.
a[sel]=b[sel];sem[sel]=[128,0,255]
Image.fromarray(a).save(D/'concept.png');Image.fromarray(sem).save(D/'semantic.png')
print('actual revised skirt pixels',int(sel.sum()),'new visible fabric area',int((sel&background).sum()))
