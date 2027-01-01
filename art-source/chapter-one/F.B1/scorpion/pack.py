from PIL import Image,ImageDraw
from pathlib import Path
import json,hashlib,numpy as np
from scipy.ndimage import label,binary_dilation
p=Path(__file__).resolve().parent
registry=json.load(open('src/assets/atlases/creatures.json'))['cave_scorpion'];source=Path('public/assets/monsters/rigs')/registry['file'];old=Image.open(source).convert('RGBA');im=Image.open(p/'source/diagonal-head-original.png').convert('RGBA');w,h=im.size
assert old.size==(640,320) and im.getchannel('A').getextrema()[0]==0
atlas=Image.new('RGBA',(640,480));atlas.paste(old,(0,0));parts=dict(registry['rig']['parts']);receipt=[]
for i,name in enumerate(['headSE','headNE']):
 x0=i*w//2;x1=(i+1)*w//2;crop=im.crop((x0,0,x1,h));a=np.array(crop);alpha=a[:,:,3];l,k=label(alpha>=100);n=np.bincount(l.ravel());n[0]=0;sel=l==n.argmax();assert sel.sum()>10000
 support=binary_dilation(sel,iterations=1)&(alpha>=64);a[:,:,3]=np.where(support,alpha,0);ys,xs=np.where(support);b=(int(xs.min()),int(ys.min()),int(xs.max())+1,int(ys.max())+1)
 crop=Image.fromarray(a,'RGBA').crop(b).resize((52,45) if i==0 else (51,42),Image.Resampling.NEAREST);cell=Image.new('RGBA',(160,160));# maintain original centered 4x sprite grid, 80,80 is physical pivot
 x=80-crop.width//2;y=80-crop.height//2+1;cell.paste(crop,(x,y));cell.save(p/'source'/(name+'.png'));atlas.paste(cell,(i*160,320));parts[name]={'x':i*160,'y':320,'width':160,'height':160,'pivotX':80,'pivotY':80}
 receipt.append({'id':name,'box':[x0+b[0],b[1],x0+b[2],b[3]],'sourceAlphaMin':int(alpha.min()),'actualBounds':[x,y,x+crop.width,y+crop.height]})
assert old.tobytes()==atlas.crop((0,0,640,320)).tobytes()
atlas.save(p/'extended-rig.png');(p/'parts.json').write_text(json.dumps(parts,indent=2)+'\n')
(p/'source-receipt.json').write_text(json.dumps({'original':str(source),'originalSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'sourceSha256':hashlib.sha256((p/'source/diagonal-head-original.png').read_bytes()).hexdigest(),'originalPixelsChanged':0,'parts':receipt},indent=2)+'\n')
print('original atlas preserved and real heads',receipt)
