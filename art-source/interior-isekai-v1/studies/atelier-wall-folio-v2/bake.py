from pathlib import Path
from PIL import Image
import hashlib,json
p=Path(__file__).resolve().parent
source=p/'source/original-wall-folio-atlas.png';im=Image.open(source).convert('RGBA')
w,h=im.size
bounds=lambda x:x.getchannel('A').point(lambda a:255 if a>32 else 0).getbbox()
sha=lambda x:hashlib.sha256(x.read_bytes()).hexdigest()
spec={'window':(0,0,34,35,[17,33]),'empty_frame':(1,0,30,34,[15,32]),'pinned_studies':(0,1,50,31,[25,29]),'paper_cabinet':(1,1,42,48,[21,46])}
rows={}
for key,(col,row,lw,lh,anchor) in spec.items():
 rect=(col*w//2,row*h//2,(col+1)*w//2,(row+1)*h//2)
 cell=im.crop(rect);srcbounds=bounds(cell);assert srcbounds
 crop=cell.crop(srcbounds)
 old=p/'source'/f'previous-{key}.png';orig=Image.open(old).convert('RGBA')
 x,y,r,b=bounds(orig)
 assert orig.size==(lw*3,lh*3)
 # Modest aspect fitting keeps the exact existing object foot and silhouette extent;
 # no extra decorative geometry or objects are fabricated.
 ratio=(r-x)/(b-y)/(crop.width/crop.height)
 assert .78<ratio<1.25,(key,ratio)
 candidate=Image.new('RGBA',orig.size)
 candidate.paste(crop.resize((r-x,b-y),Image.Resampling.LANCZOS),(x,y))
 dst=p/'candidates'/f'{key}-v2.png';candidate.save(dst,optimize=True)
 assert bounds(candidate)==bounds(orig),(key,bounds(candidate),bounds(orig))
 rows[key]={'oldSha':sha(old),'candidateSha':sha(dst),'originalBounds':bounds(orig),'candidateBounds':bounds(candidate),'sourceQuadrant':rect,'sourceAlphaBounds':srcbounds,'size':candidate.size,'logicalSize':[lw,lh],'anchor':anchor,'aspectFitRatio':ratio}
 print(key,rows[key])
(p/'provenance.json').write_text(json.dumps({'sourceSha':sha(source),'sourceSize':im.size,'assets':rows,'scope':'original raster candidate; exact original footprint, local source only, no runtime registration'},indent=2)+'\n')
