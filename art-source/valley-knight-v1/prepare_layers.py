"""Deterministic alpha crop/resample of authored original. Not a drawing tool."""
from PIL import Image
from pathlib import Path
import json,hashlib
root=Path(__file__).parent
src=Image.open(root/'source/original-atlas.png').convert('RGBA')
# Human-inspected tight regions of two isolated original-alpha painted objects.
parts=[('blade',(428,21,750,705)),('tassel',(1527,195,1733,535))]
def cropped(rect):
 im=src.crop(rect)
 a=im.getchannel('A')
 # Only remove nearly invisible background residue. Retain real painted alpha edge.
 im.putalpha(a.point(lambda n:0 if n<=8 else n))
 return im
for name,rect in parts: cropped(rect).save(root/f'source/{name}-original.png',optimize=True)
blade=cropped(parts[0][1]); tassel=cropped(parts[1][1])
# Sword uses a fixed 64x96 registration frame. Visible painted length roughly 22 logical pixels.
b=Image.new('RGBA',(64,96)); b.alpha_composite(blade.resize((42,89),Image.Resampling.LANCZOS),(10,4))
# Independent tassel layer, small clear gutter to allow a true rotation at its knot.
t=Image.new('RGBA',(24,36)); t.alpha_composite(tassel.resize((17,29),Image.Resampling.LANCZOS),(2,3))
for n,i in [('blade',b),('tassel',t)]: i.save(root/f'baked/{n}-4x.png',optimize=True)
def solid_bbox(img):
 return img.getchannel('A').point(lambda a:255 if a>32 else 0).getbbox()
print('bbox',solid_bbox(b),solid_bbox(t))
# The actual lowest painted blade pixel is the foot. Compute representative x from its last alpha row.
a=b.getchannel('A'); bb=solid_bbox(b); ys=bb[3]-1; xs=[x for x in range(64) if a.getpixel((x,ys))>32]
tip=[round(sum(xs)/len(xs),2),ys+1]
# Binding and pivot manually sampled from authored wrap and knot; both in source-pixel coordinates.
binding=[44.5,35.5]; pivot=[5.3,5.5]
meta={'id':'valley-knight-broken-sword','scope':'candidate art only; Codex owns runtime, interaction, visibility','tile':[80,43],'sourceDensity':4,'logicalBounds':[16,24],'frameSize':[64,96],'tipAnchorPx':tip,'bindingPx':binding,'layers':[{'id':'blade','file':'baked/blade-4x.png','sizePx':[64,96],'registration':'tipAnchorPx','rig':'fixed'},{'id':'tassel','file':'baked/tassel-4x.png','sizePx':[24,36],'pivotPx':pivot,'attachmentPx':binding,'rig':'single rotary joint; parent blade'}],'motion':{'model':'rotation only about tassel knot; positive angle clockwise in canvas','restDegrees':0,'amplitudeDegrees':9,'periodSeconds':2.4,'phaseRadians':0,'angleFormula':'lowDetail ? 0 : amplitudeDegrees * sin(2*pi*elapsed/periodSeconds + phaseRadians)','bladeAngleDegrees':0,'lowDetail':'rest pose, no motion'},'sourceRects':{name:list(rect) for name,rect in parts},'sourceFile':'source/original-atlas.png','previousArt':'source/original-atlas-v1.png','reference':'public/assets/monsters/broken_thread_knight.png','alphaThresholdForAudit':32,'sha256':{p.relative_to(root).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted((root/'source').glob('*.png'))+sorted((root/'baked').glob('*.png'))}}
(root/'landmark.json').write_text(json.dumps(meta,indent=2,ensure_ascii=False)+'\n')
print('tip',tip,'binding',binding,'pivot',pivot)
