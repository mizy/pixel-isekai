from pathlib import Path
from PIL import Image
import numpy as np
from scipy import ndimage
import json,math,hashlib
root=Path(__file__).resolve().parent
im=Image.open(root/'source/four-swords.png').convert('RGBA')
w,h=im.size
# Coordinates in each original 543px column, measured at actual leather grip and blade point.
specs=[('road_short_sword','巡路短剑',272,561,271,122,92),
       ('fine_steel_sword','精钢剑',272,565,272,23,116),
       ('silver_mane_sword','银鬃剑',270,565,233.5,24,112),
       ('ancient_ruin_sword','遗迹古剑',272,568,272,9,120)]
items=[]; report=[]
for i,(id,name,px,py,tx,ty,length) in enumerate(specs):
    a=np.array(im.crop((i*w//4,0,(i+1)*w//4,h)))
    labels,_=ndimage.label(a[:,:,3]>=110)
    counts=np.bincount(labels.ravel());counts[0]=0
    solid=labels==counts.argmax()
    # Keep anti-aliased contour pixels adjacent to the largest genuinely opaque object.
    mask=ndimage.binary_dilation(solid,iterations=3);a[:,:,3]=np.where(mask,a[:,:,3],0)
    a[a[:,:,3]==0,:3]=0
    angle=math.atan2(tx-px,py-ty); s=math.hypot(tx-px,py-ty)/length
    c=math.cos(angle)*s; q=math.sin(angle)*s
    # The source axis from real grip to actual point becomes strictly vertical.
    ox,oy=36,124
    out=Image.fromarray(a,'RGBA').transform((72,156),Image.Transform.AFFINE,(c,-q,px-c*ox+q*oy,q,c,py-q*ox-c*oy),Image.Resampling.BICUBIC)
    ar=np.array(out);ar[ar[:,:,3]<8]=0;out=Image.fromarray(ar)
    alpha=ar[:,:,3]
    assert alpha[oy,ox]>=180, id
    yy,xx=np.where(alpha>=100); ymin=yy.min()
    assert np.max(alpha[max(0,oy-length-2):oy-length+3,ox-2:ox+3])>=60,(id,'tip')
    assert 0<xx.min() and xx.max()<71 and 0<ymin and yy.max()<155,(id,'crop')
    out.save(root/(id+'.png'))
    config={'rect':[0,0,72,156,ox,oy],'density':4,'tipLength':length}
    (root/(id+'.json')).write_text(json.dumps(config,ensure_ascii=False,indent=2)+'\n')
    icon=out.crop(out.getbbox()).rotate(-38,Image.Resampling.BICUBIC,expand=True)
    icon.thumbnail((46,46),Image.Resampling.LANCZOS)
    ico=Image.new('RGBA',(48,48));ico.alpha_composite(icon,((48-icon.width)//2,(48-icon.height)//2));ico.save(root/(id+'-icon.png'))
    items.append({'factory':'weapon','target':id,'name':name+' · 八向原武器族候选','kind':'weapon','base':'iron_sword','version':'original-blade-v1','image':id+'.png','file':id+'.json'})
    report.append({'id':id,'sourceColumn':i,'sourceGrip':[px,py],'sourceTip':[tx,ty],'nativeTipLength':length,'logicalTipLength':length/4,'sourceAxisRotationDeg':math.degrees(angle),'nativeGripAlpha':int(alpha[oy,ox]),'nativeOpaqueBounds':[int(xx.min()),int(ymin),int(xx.max()),int(yy.max())],'imageSha256':hashlib.sha256((root/(id+'.png')).read_bytes()).hexdigest()})
(root/'studio.json').write_text(json.dumps(items,ensure_ascii=False,indent=2)+'\n')
(root/'pack-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
# Review contact sheet of the actual packed assets at logical display scale, not new art.
sheet=Image.new('RGBA',(400,216),(30,44,56,255))
for i,(id,*_) in enumerate(specs):
    img=Image.open(root/(id+'.png'))
    sheet.alpha_composite(img,(i*100+14,0))
    ico=Image.open(root/(id+'-icon.png'));sheet.alpha_composite(ico,(i*100+26,164))
sheet.save(root/'packed-contact.png')
