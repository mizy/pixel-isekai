"""Remove only the gray horizontal registration guide on the white matte.
Original generated source is retained; colored footwear pixels untouched."""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import binary_dilation
D=Path(__file__).resolve().parent/'standing'
a=np.array(Image.open(D/'concept-generated.png').convert('RGB'))
r=a.astype('int16').max(2)-a.astype('int16').min(2);lo=a.min(2)
feet=binary_dilation(((r[817:826]>12)&(lo[817:826]<180)).any(0),iterations=3)
for y in [825,826,827]:
    neutral=(r[y]<9)&(lo[y]>110)&(lo[y]<240)
    a[y,neutral&(~feet if y<827 else np.ones_like(feet))]=255
Image.fromarray(a).save(D/'concept.png')
