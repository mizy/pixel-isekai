from PIL import Image
import numpy as np,json,math,hashlib,shutil
from scipy import ndimage
from pathlib import Path
root=Path(__file__).resolve().parent
im=Image.open(root/'source/four-weapons-v1.png').convert('RGBA')
specs=[('iron_hoop_staff','铁箍棍','oak_staff',(0,350),211,680,211,14,26,1),
 ('star_pattern_staff','星纹长棍','oak_staff',(350,640),500,705,500,15,28,1),
 ('leather_gauntlets','皮革拳套','boxing_gloves',(640,1050),867,536,859,275,32,4),
 ('steel_gauntlets','钢拳套','boxing_gloves',(1050,1536),1268,536,1270,275,34,4)]
items=[];report=[]
def write(id,name,base,src,cfg,icon,provenance):
    src.save(root/(id+'.png'));icon.save(root/(id+'-icon.png'))
    (root/(id+'.json')).write_text(json.dumps(cfg,indent=2)+'\n')
    items.append({'factory':'weapon','target':id,'name':name+' · 原武器族候选','kind':'weapon','base':base,'version':'native-original-v1','image':id+'.png','file':id+'.json'})
    report.append({'id':id,'name':name,'base':base,'logicalTipLength':cfg['tipLength']/cfg['density'],'density':cfg['density'],'imageSha256':hashlib.sha256((root/(id+'.png')).read_bytes()).hexdigest(),**provenance})
old=root/'source/old-873124f7';prov=json.loads((old/'provenance.json').read_text());g=json.loads((old/'grips.json').read_text())
for id,name,base in [('road_cudgel','守路短棍','oak_staff'),('reed_wraps','练习拳套','boxing_gloves')]:
    a=old/(id+'-grip.png');b=old/(id+'-icon.png')
    for f in [a,b]:assert hashlib.sha256(f.read_bytes()).hexdigest()==prov['sources'][f.name]
    write(id,name,base,Image.open(a).convert('RGBA'),{'rect':[0,0,15,46,7,31 if id=='road_cudgel' else 32],'density':1,'tipLength':g[id]['tipLength']-(1 if id=='road_cudgel' else 0)},Image.open(b).convert('RGBA'),{'sourceCommit':'873124f7','originalPivot':[7,32],'sourceFiles':[a.name,b.name],'sourceSha256':[prov['sources'][a.name],prov['sources'][b.name]]})
    # Preserve original PNG bytes exactly, not a re-encoding.
    shutil.copyfile(a,root/(id+'.png'));shutil.copyfile(b,root/(id+'-icon.png'))
    report[-1]['imageSha256']=prov['sources'][a.name]
for id,name,base,(l,r),px,py,tx,ty,length,density in specs:
    a=np.array(im.crop((l,0,r,im.height)));px-=l;tx-=l
    labels,_=ndimage.label(a[:,:,3]>=125);counts=np.bincount(labels.ravel());counts[0]=0
    mask=ndimage.binary_dilation(labels==counts.argmax(),iterations=3)
    a[:,:,3]=np.where(mask,a[:,:,3],0);a[a[:,:,3]==0,:3]=0
    angle=math.atan2(tx-px,py-ty);s=math.hypot(tx-px,py-ty)/length;c=math.cos(angle)*s;q=math.sin(angle)*s
    xscale=1.55 if density==1 else 1.0
    ox=18 if density==1 else 34;oy=length+5 if density==1 else length+12
    W=2*ox;H=oy+math.ceil((im.height-py)/s)+8
    # Only actual opaque pixels remain after crop: transparent padding is harmless.
    cfg={'rect':[0,0,W,H,ox,oy],'density':density,'tipLength':length}
    def pack(mult=1):
        out=Image.fromarray(a,'RGBA').transform((W*mult,H*mult),Image.Transform.AFFINE,(c/(mult*xscale),-q/mult,px-c*ox/xscale+q*oy,q/(mult*xscale),c/mult,py-q*ox/xscale-c*oy),Image.Resampling.BICUBIC)
        ar=np.array(out);ar[:,:,:3]=np.round(255*(ar[:,:,:3]/255.)**.79).astype(np.uint8);ar[ar[:,:,3]<8]=0
        return Image.fromarray(ar)
    out=pack();ar=np.array(out);alpha=ar[:,:,3];yy,xx=np.where(alpha>=100)
    assert alpha[oy,ox]>=180 and 0<xx.min() and xx.max()<W-1 and 0<yy.min() and yy.max()<H-1,(id,'crop/grip',alpha[oy,ox],xx.min(),xx.max(),yy.min(),yy.max())
    assert np.max(alpha[oy-length-3:oy-length+4,ox-3:ox+4])>=60,(id,'tip')
    if density==1:
        assert min(np.max(alpha[y,ox-2:ox+3]) for y in range(oy,oy+12))>=100,(id,'rear grip')
        hd=pack(4);hd.save(root/(id+'-hd.png'))
        (root/(id+'-hd.json')).write_text(json.dumps({'rect':[0,0,W*4,H*4,ox*4,oy*4],'density':4,'tipLength':length*4,'status':'requires density-aware polearm'},indent=2)+'\n')
    else:hd=out
    icon=hd.crop(hd.getbbox()).rotate(-40 if density==1 else -12,Image.Resampling.BICUBIC,expand=True);icon.thumbnail((44,44),Image.Resampling.LANCZOS)
    ico=Image.new('RGBA',(48,48));ico.alpha_composite(icon,((48-icon.width)//2,(48-icon.height)//2))
    write(id,name,base,out,cfg,ico,{'sourceCrop':[l,r],'sourceGrip':[px+l,py],'sourceTip':[tx+l,ty],'horizontalScale':xscale,'colorGamma':.79,'nativeOpaqueBounds':[int(xx.min()),int(yy.min()),int(xx.max()),int(yy.max())]})
(root/'studio.json').write_text(json.dumps(items,ensure_ascii=False,indent=2)+'\n')
(root/'pack-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
sheet=Image.new('RGBA',(600,240),(30,44,56,255))
for i,o in enumerate(items):
    id=o['target'];p=root/(id+'-hd.png')
    im=Image.open(p if p.exists() else root/(id+'.png')).convert('RGBA');im=im.crop(im.getbbox());im.thumbnail((82,170),Image.Resampling.LANCZOS)
    if id in ['road_cudgel','reed_wraps']:im=im.resize((im.width*3,im.height*3),Image.Resampling.NEAREST)
    sheet.alpha_composite(im,(i*100+(100-im.width)//2,(170-im.height)//2))
    ico=Image.open(root/(id+'-icon.png')).resize((48,48),Image.Resampling.NEAREST);sheet.alpha_composite(ico,(i*100+26,188))
sheet.save(root/'packed-contact.png')
