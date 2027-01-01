"""Pack authored high-resolution dawnmist-ranger garment parts without changing shared assets.
Run from game root. Preserve raw ImageGen source and original production pivots.
"""
from pathlib import Path
from PIL import Image
import json, math, hashlib
ROOT = Path(__file__).resolve().parent
SOURCE = ROOT/"source"
META = json.loads(Path("src/assets/atlases/production.json").read_text())
ORIGINAL = Image.open("public/assets/actors/production.webp").convert("RGBA")
UPPER = Image.open(SOURCE/"upper-source.png").convert("RGBA")
LOWER = Image.open(SOURCE/"lower-source-v1.png").convert("RGBA")

import numpy as np
from scipy import ndimage

def bbox(img):
    b=img.getchannel("A").point(lambda x:255 if x>=24 else 0).getbbox()
    if not b: raise ValueError("missing alpha silhouette")
    return b

UPPER_RECTS=[(65,5,375,413),(500,4,810,410),(993,5,1220,413),(90,412,385,820),(508,412,785,820),(943,520,1255,795),(92,825,334,1193),(538,827,768,1193),(1000,830,1219,1184)]
LOWER_RECTS=[(146,19,325,427),(596,18,772,427),(1028,96,1251,401),(1508,94,1748,415),(101,505,342,827),(581,510,805,834),(1030,502,1280,828),(1518,512,1750,835)]
def crop_cell(img,cols,rows,index):
    a=index%cols;b=index//cols
    rect=UPPER_RECTS[index] if img is UPPER else LOWER_RECTS[index] if LOWER_RECTS else (img.width*a//cols,img.height*b//rows,img.width*(a+1)//cols,img.height*(b+1)//rows)
    region=img.crop(rect)
    a=np.array(region);labels,_=ndimage.label(a[:,:,3]>=105);sizes=np.bincount(labels.ravel());sizes[0]=0
    opaque=labels==sizes.argmax();keep=ndimage.binary_dilation(opaque,iterations=1);a[:,:,3]=np.where(keep,a[:,:,3],0)
    a[a[:,:,3]<28]=0;region=Image.fromarray(a)
    return region.crop(bbox(region))

# Independent original texture cutouts retained for remapping to the future 2.8 baseline.
sourceAtoms=[]
for layer,img,cols,rows,names in [
 ('upper',UPPER,3,3,['torso-front','torso-back','torso-right','torso-se','torso-ne','scarf-tail','arm-left','arm-right','forearm']),
 ('lower',LOWER,4,2,['leg-front','leg-back','thigh-side','boot-side','thigh-se','boot-se','thigh-ne','boot-ne'])]:
 for i,name in enumerate(names):
  raw=crop_cell(img,cols,rows,i); raw.save(ROOT/'atoms'/(name+'-raw.png'))
  # Choose the highest logical size backed by 4 true source pixels in each axis.
  long=min(64,max(raw.size)//4); w,h=[max(1,int(v*long/max(raw.size))) for v in raw.size]
  assert w*4<=raw.width and h*4<=raw.height
  for density in (1,4):
   raw.resize((w*density,h*density),Image.Resampling.LANCZOS).save(ROOT/'atoms'/(name+f'-{density}x.png'))
  file=SOURCE/('upper-source.png' if layer=='upper' else 'lower-source-v1.png')
  sourceAtoms.append(dict(id=name,layer=layer,sourceCell=i,sourceRect=UPPER_RECTS[i] if layer=="upper" else LOWER_RECTS[i],sourceSha256=hashlib.sha256(file.read_bytes()).hexdigest(),sourceSize=list(raw.size),logicalSize=[w,h],raw='atoms/'+name+'-raw.png',art1x='atoms/'+name+'-1x.png',art4x='atoms/'+name+'-4x.png',scope='independent art, physical pivot provided by target rig mapping'))
(ROOT/'atom-manifest.json').write_text(json.dumps(dict(scope='source-only reusable cutouts plus separately verified stable rig mappings; future 2.8/2.5 production rig not claimed',items=sourceAtoms),indent=2)+'\n')

def trend(img):
    a=img.getchannel("A")
    points=[]
    for y0,y1 in [(0,max(1,img.height//3)),(img.height*2//3,img.height)]:
        alpha=[(x,y) for y in range(y0,y1) for x in range(img.width) if a.getpixel((x,y))>=100]
        points.append(sum(x for x,y in alpha)/max(1,len(alpha)))
    return (points[1]-points[0])/max(1,img.width)

def pivots(pid):
    anchors={(row[6],row[7]) for frames in META["clips"].values() for f in frames for row in f if row[0]==pid}
    if len(anchors)!=1: raise ValueError((pid,anchors))
    return next(iter(anchors))

uppermap={0:5,3:6,4:7,5:0,6:8,8:8,15:8,17:8,21:1,22:5,24:5,25:8,31:2,32:8,35:5,36:8,42:3,43:8,46:5,47:8,53:4,54:8}
lowermap={1:0,2:0,19:1,20:1,27:2,28:3,29:2,30:3,38:4,39:5,40:4,41:5,49:6,50:7,51:6,52:7}

def part_source(slot,pid):
    if slot=="coat": return crop_cell(UPPER,3,3,uppermap[pid]),f"upper-source:{uppermap[pid]}"
    idx=lowermap[pid]
    if idx in (0,1):return crop_cell(LOWER,4,2,idx),f"lower-source-v1:{idx}"
    return crop_cell(LOWER,4,2,idx),f"lower-source:{idx}"

report={"source":"public/assets/actors/production.webp","sourceSha256":hashlib.sha256(Path("public/assets/actors/production.webp").read_bytes()).hexdigest(),"productionContractSha256":hashlib.sha256(Path("src/assets/atlases/production.json").read_bytes()).hexdigest(),"parts":{}}
for slot,name in [('coat','dawnmist-ranger-coat'),('trousers','dawnmist-ranger-trousers')]:
    ids=[i for i,p in enumerate(META["parts"]) if p.get("slot")==slot] if isinstance(META["parts"],list) else [int(i) for i,p in META["parts"].items() if p.get("slot")==slot]
    cols=5;tilew=200;tileh=260
    atlas=Image.new("RGBA",(cols*tilew,math.ceil(len(ids)/cols)*tileh))
    result={"parts":{}}
    for index,pid in enumerate(ids):
        p=META["parts"][pid] if isinstance(META["parts"],list) else META["parts"][str(pid)]
        ox,oy,w,h=p["variants"][1]; old=ORIGINAL.crop((ox,oy,ox+w,oy+h)); box=bbox(old)
        img,origin=part_source(slot,pid)
        source_size=img.size
        flip=False
        if p["id"]=="scarf":flip=pid!=0
        elif 'Arm' in p["id"] or (slot=="trousers" and pid in (1,2,19,20)):
            a,b=trend(img),trend(old.crop(box));flip=abs(a)>.05 and abs(b)>.03 and a*b<0
        if flip:img=img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        pad=5
        out=Image.new("RGBA",(w+2*pad,h+2*pad))
        # Never move the vertical seam or sole. Upper torso can broaden by at most 4 native pixels.
        x0,y0,x1,y1=box
        width=x1-x0+(4 if p["id"]=="body" else 0)
        height=y1-y0
        if img.width<width or img.height<height:raise ValueError(f"resolution too low {pid}: {img.size} < {width}x{height}")
        fitted=img.resize((width,height),Image.Resampling.BOX)
        xx=pad+x0-(2 if p["id"]=="body" else 0)
        yy=pad+y0
        out.paste(fitted,(xx,yy))
        if out.getchannel("A").getextrema()[0]!=0 or out.getchannel("A").getextrema()[1]<240: raise ValueError(f"no transparent safety margin {pid}")
        px,py=pivots(pid)
        if slot=="trousers" and (p["id"].endswith("Boot") or pid in (1,2,19,20)):
            assert abs(bbox(out)[3]-(y1+pad))<=1,("sole misaligned",pid,bbox(out),box)
        tx=(index%cols)*tilew+(tilew-out.width)//2
        ty=(index//cols)*tileh+(tileh-out.height)//2
        atlas.paste(out,(tx,ty))
        result["parts"][str(pid)]=[tx,ty,out.width,out.height,px+pad,py+pad]
        report["parts"][str(pid)]={"slot":slot,"id":p["id"],"sourceCell":origin,"sourceSize":source_size,"partSize":out.size,"originalBox":box,"candidateBox":bbox(out),"pivotOriginal":[px,py],"pivotCandidate":[px+pad,py+pad],"mirror":flip}
    atlas.save(ROOT/(name+".png"))
    (ROOT/(name+".json")).write_text(json.dumps(result,indent=2)+"\n")
    assert len(result["parts"])==len(ids)
(ROOT/"pack-report.json").write_text(json.dumps(report,indent=2)+"\n")
print("Packed",len(report["parts"]),"unique production garment part IDs")
