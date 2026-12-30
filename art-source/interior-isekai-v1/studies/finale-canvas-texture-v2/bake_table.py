"""Deterministic atlas preparation: keep the original logical size and table top/feet."""
from pathlib import Path
from PIL import Image
import hashlib,json
p=Path(__file__).resolve().parent
old=p/'source/previous-drawing-table.png';new=p/'source/original-drawing-table-imagegen.png'
o=Image.open(old).convert('RGBA');n=Image.open(new).convert('RGBA')
bounds=lambda im:im.getchannel('A').point(lambda a:255 if a>32 else 0).getbbox()
x,y,r,b=bounds(o);nb=bounds(n);crop=n.crop(nb)
ratio=(r-x)/(b-y)/(crop.width/crop.height)
assert .85<ratio<1.15 and o.size==(162,102)
f=Image.new('RGBA',o.size)
f.paste(crop.resize((r-x,b-y),Image.Resampling.LANCZOS),(x,y))
dst=p/'drawing-table-candidate-v2.png';f.save(dst,optimize=True)
assert bounds(f)==bounds(o)
sha=lambda x:hashlib.sha256(x.read_bytes()).hexdigest()
d={'sourceSha':sha(new),'previousSha':sha(old),'candidateSha':sha(dst),'dimensions':o.size,'logicalSize':[54,34],'anchor':[27,32],'collisionFoot':[46,16],'previousAlphaBounds':bounds(o),'candidateAlphaBounds':bounds(f),'sourceAlphaBounds':nb,'aspectFitRatio':ratio,'method':'strip transparent padding; resize to exact original silhouette bounds preserving tabletop/foot alignment; no runtime registration'}
(p/'table-provenance.json').write_text(json.dumps(d,indent=2)+'\n')
print(d)
