from PIL import Image
from pathlib import Path
from scipy import ndimage
import numpy as np,json,math,hashlib
root=Path(__file__).resolve().parent
im=Image.open(root/'source/five-weapons.png').convert('RGBA')
w,h=im.size
# The actual hand pivot is just above the middle of the bound grip, and the tip is the actual visible point.
specs=[('hunter_twin_daggers','猎人双匕','gale_dualblade',182,603,191,203,64),
 ('moonshadow_dualblade','月影双刃','gale_dualblade',184,606,142,163,68),
 ('wooden_spear','木杆枪','traveler_spear',178,590,178,44,27),
 ('guard_long_spear','卫兵长枪','traveler_spear',178,610,179,13,30),
 ('ruin_war_spear','遗迹战枪','traveler_spear',192,620,191,10,32)]
report=[];items=[]
for i,(id,name,base,px,py,tx,ty,length) in enumerate(specs):
    a=np.array(im.crop((i*w//5,0,(i+1)*w//5,h)))
    labels,_=ndimage.label(a[:,:,3]>=110);counts=np.bincount(labels.ravel());counts[0]=0
    solid=labels==counts.argmax();mask=ndimage.binary_dilation(solid,iterations=3)
    a[:,:,3]=np.where(mask,a[:,:,3],0);a[a[:,:,3]==0,:3]=0
    angle=math.atan2(tx-px,py-ty);s=math.hypot(tx-px,py-ty)/length;c=math.cos(angle)*s;q=math.sin(angle)*s
    density=1 if base=='traveler_spear' else 4
    xscale=1.65 if density==1 else 1.18
    ox=16 if density==1 else 40;oy=length+5 if density==1 else length+12; W=32 if density==1 else 80;H=oy+math.ceil((h-py)/s)+6
    out=Image.fromarray(a,'RGBA').transform((W,H),Image.Transform.AFFINE,(c/xscale,-q,px-c*ox/xscale+q*oy,q/xscale,c,py-q*ox/xscale-c*oy),Image.Resampling.BICUBIC)
    ar=np.array(out);ar[:,:,:3]=np.round(255*(ar[:,:,:3]/255.)**.71).astype(np.uint8);ar[ar[:,:,3]<8]=0;out=Image.fromarray(ar);alpha=ar[:,:,3]
    assert alpha[oy,ox]>=180,(id,alpha[oy,ox])
    yy,xx=np.where(alpha>=100);assert 0<xx.min() and xx.max()<W-1 and 0<yy.min() and yy.max()<H-1,(id,'crop')
    assert np.max(alpha[oy-length-3:oy-length+4,ox-3:ox+4])>=60,(id,'tip')
    if base=='traveler_spear':
     assert min(np.max(alpha[y,ox-2:ox+3]) for y in range(oy,oy+12))>=100,(id,'rear grip')
    out.save(root/(id+'.png'));cfg={'rect':[0,0,W,H,ox,oy],'density':density,'tipLength':length}
    (root/(id+'.json')).write_text(json.dumps(cfg,indent=2)+'\n')
    if base=='traveler_spear':
     # Full HD geometry matches the compatible 1× version and is preserved for
     # a future density-aware shared polearm solver; never auto-enable it.
     hd=Image.fromarray(a,'RGBA').transform((W*4,H*4),Image.Transform.AFFINE,(c/(4*xscale),-q/4,px-c*ox/xscale+q*oy,q/(4*xscale),c/4,py-q*ox/xscale-c*oy),Image.Resampling.BICUBIC)
     ha=np.array(hd);ha[:,:,:3]=np.round(255*(ha[:,:,:3]/255.)**.71).astype(np.uint8);ha[ha[:,:,3]<8]=0;hd=Image.fromarray(ha);hd.save(root/(id+'-hd.png'))
     (root/(id+'-hd.json')).write_text(json.dumps({'rect':[0,0,W*4,H*4,ox*4,oy*4],'density':4,'tipLength':length*4,'status':'requires density-aware two-hand span and butt clearance'},indent=2)+'\n')
     iconSource=hd
    else:
     iconSource=out
    icon=iconSource.crop(iconSource.getbbox()).rotate(-42,Image.Resampling.BICUBIC,expand=True);icon.thumbnail((41,41),Image.Resampling.LANCZOS)
    ico=Image.new('RGBA',(48,48));ico.alpha_composite(icon,((48-icon.width)//2,(48-icon.height)//2))
    if base=='gale_dualblade':
     back=Image.new('RGBA',(48,48));back.alpha_composite(icon.transpose(Image.Transpose.FLIP_LEFT_RIGHT),((48-icon.width)//2-3,(48-icon.height)//2+2));back.alpha_composite(icon,((48-icon.width)//2+4,(48-icon.height)//2-2));ico=back
    ico.save(root/(id+'-icon.png'))
    items.append({'factory':'weapon','target':id,'name':name+' · 八向原武器族候选','kind':'weapon','base':base,'version':'native-original-v1','image':id+'.png','file':id+'.json'})
    report.append({'id':id,'base':base,'name':name,'sourceColumn':i,'sourceGrip':[px,py],'sourceTip':[tx,ty],'nativeTipLength':length,'logicalTipLength':length/density,'density':density,'horizontalScale':xscale,'colorGamma':.71,'sourceAxisRotationDeg':math.degrees(angle),'nativeGripAlpha':int(alpha[oy,ox]),'nativeOpaqueBounds':[int(xx.min()),int(yy.min()),int(xx.max()),int(yy.max())],'imageSha256':hashlib.sha256((root/(id+'.png')).read_bytes()).hexdigest()})
(root/'studio.json').write_text(json.dumps(items,ensure_ascii=False,indent=2)+'\n')
(root/'pack-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
sheet=Image.new('RGBA',(500,300),(30,44,56,255))
for i,(id,*_) in enumerate(specs):
 img=Image.open(root/(id+'.png'));sheet.alpha_composite(img,(i*100+(100-img.width)//2,0));sheet.alpha_composite(Image.open(root/(id+'-icon.png')),(i*100+26,251))
sheet.save(root/'packed-contact.png')
