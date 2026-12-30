"""Fit the original ImageGen painting into the existing 3× texture canvas.
No new collider, placement, runtime decorator or effect. Keep the source PNG.
"""
from pathlib import Path
from PIL import Image
import json,hashlib
root=Path(__file__).resolve().parent
new=root/'source/original-portrait-imagegen.png'
previous=root/'source/previous-large-canvas.png'
src=Image.open(new).convert('RGBA')
old=Image.open(previous).convert('RGBA')
bounds=lambda im:im.getchannel('A').point(lambda a:255 if a>32 else 0).getbbox()
x,y,r,b=bounds(old)
im=src.crop(bounds(src))
ratio=min((r-x)/im.width,(b-y)/im.height)
size=(round(im.width*ratio),round(im.height*ratio))
im=im.resize(size,Image.Resampling.LANCZOS)
canvas=Image.new('RGBA',old.size)
canvas.paste(im,(x+((r-x)-size[0])//2,b-size[1]))
assert canvas.size==(198,174)
assert bounds(canvas)[0]>=x and bounds(canvas)[1]>=y and bounds(canvas)[2]<=r and bounds(canvas)[3]<=b
out=root/'large-canvas-candidate-v2.png'
canvas.save(out,optimize=True)
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
proof={'sourceSha':sha(new),'previousSha':sha(previous),'candidateSha':sha(out),'dimensions':canvas.size,'logicalSize':[66,58],'anchor':[33,56],'collisionFoot':[56,8],'previousAlphaBounds':bounds(old),'candidateAlphaBounds':bounds(canvas),'sourceAlphaBounds':bounds(src),'method':'crop to substantive transparent bounds, proportional LANCZOS resample, centered and aligned to original bottom; no runtime registration'}
(root/'provenance.json').write_text(json.dumps(proof,indent=2)+'\n')
print(proof)
