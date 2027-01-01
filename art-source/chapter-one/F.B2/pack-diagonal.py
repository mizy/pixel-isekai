from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np,json,hashlib
from scipy.ndimage import label,binary_dilation
root=Path(__file__).resolve().parent
registry=json.load(open('src/assets/atlases/creatures.json'))
spec={
 'wolf':('forest_wolf',4,2,80,[('se_head',38,37,.31,.46),('ne_head',36,37,.46,.61),('se_shoulder',36,34,.47,.58),('ne_shoulder',36,34,.49,.56),('se_pelvis',34,30,.49,.59),('ne_pelvis',34,30,.51,.56),('se_loin',47,32,.52,.52),('ne_loin',47,32,.50,.48)]),
 'boar':('bristle_boar',4,2,115,[('se_head',43,40,.32,.45),('ne_head',42,40,.47,.59),('se_muzzle',25,23,.28,.37),('ne_muzzle',22,22,.40,.40),('se_shoulder',48,46,.49,.52),('ne_shoulder',48,46,.51,.54),('se_pelvis',46,43,.51,.55),('ne_pelvis',46,43,.51,.54)]),
 'goblin':('goblin',3,2,95,[('se_head',33,36,.47,.77),('ne_head',33,36,.50,.79),('se_chest',32,38,.52,.79),('ne_chest',32,38,.50,.79),('se_waist',31,23,.5,.28),('ne_waist',31,23,.5,.28)]),
 'crane':('paper_crane',3,2,95,[('se_body',38,40,.5,.53),('ne_body',40,32,.5,.54),('se_neck',20,43,.42,.88),('ne_neck',20,42,.42,.88),('se_tail',14,21,.48,.86),('ne_tail',20,18,.70,.82)])
}
import sys
for slug in sys.argv[1:] or spec:
 name,ncol,nrow,threshold,rows=spec[slug];out=root/slug;src=out/'source';p=src/'diagonal-original.png';im=Image.open(p).convert('RGBA');w,h=im.size
 a=registry[name];original=Path('public/assets/monsters/rigs')/a['file'];old=Image.open(original).convert('RGBA');ow,oh=old.size
 parts=dict(a['rig']['parts']);cell=76;cols=ow//cell;atlas=Image.new('RGBA',(ow,oh+cell*((len(rows)+cols-1)//cols)));atlas.paste(old,(0,0));receipt=[]
 preview=Image.new('RGBA',(ncol*160,nrow*130),(49,64,60,255));txt=ImageDraw.Draw(preview)
 for i,(id,tw,th,px,py) in enumerate(rows):
  xx,yy=i%ncol,i//ncol; box=(int(xx*w/ncol),int(yy*h/nrow),int((xx+1)*w/ncol),int((yy+1)*h/nrow));crop=im.crop(box);arr=np.array(crop);alpha=arr[:,:,3];labs,num=label(alpha>=threshold);counts=np.bincount(labs.ravel());counts[0]=0;largest=labs==counts.argmax();assert largest.sum()>2000,(slug,id,'small')
  # Keep only actual coherent silhouette and immediate genuine edge pixels,
  # rejecting generated low-opacity checkerboard/halo outside the cutout.
  support=binary_dilation(largest,iterations=2)&(alpha>=max(56,threshold-35))
  arr[:,:,3]=np.where(support,alpha,0);ys,xs=np.where(support);b=(max(0,xs.min()-1),max(0,ys.min()-1),min(crop.width,xs.max()+2),min(crop.height,ys.max()+2))
  assert b[0]>0 and b[1]>0 and b[2]<crop.width and b[3]<crop.height,(slug,id,b,crop.size)
  crop=Image.fromarray(arr,'RGBA').crop(b);crop=crop.resize((tw,th),Image.Resampling.LANCZOS)
  # Remove chroma haze from sub-threshold resampling only. Leave opaque material and feathered contour.
  z=np.array(crop);z[:,:,3]=np.where(z[:,:,3]>=14,z[:,:,3],0);crop=Image.fromarray(z,'RGBA')
  pad=Image.new('RGBA',(tw+4,th+4));pad.paste(crop,(2,2));pad.save(src/(id+'.png'))
  x=(i%cols)*cell;y=oh+(i//cols)*cell;atlas.paste(pad,(x,y))
  parts[id]={'x':x,'y':y,'width':pad.width,'height':pad.height,'pivotX':round(px*tw+2,3),'pivotY':round(py*th+2,3)}
  receipt.append({'id':id,'sourceCrop':list(map(int,[box[0]+b[0],box[1]+b[1],box[0]+b[2],box[1]+b[3]])),'threshold':threshold,'renderSize':[tw,th],'pivot':parts[id],'connectedPixels':int(support.sum())})
  q=crop.resize((tw*2,th*2),Image.Resampling.NEAREST);preview.alpha_composite(q,(xx*160+(160-q.width)//2,yy*130+24));txt.text((xx*160+8,yy*130+4),id,fill='white')
 assert atlas.crop((0,0,ow,oh)).tobytes()==old.tobytes()
 atlas.save(out/'extended-rig.png');preview.save(out/'texture-proof.png')
 (out/'parts.json').write_text(json.dumps(parts,indent=2)+'\n')
 (out/'source-receipt.json').write_text(json.dumps({'original':str(original),'originalSha256':hashlib.sha256(original.read_bytes()).hexdigest(),'originalSize':[ow,oh],'source':p.name,'sourceSha256':hashlib.sha256(p.read_bytes()).hexdigest(),'sourceSize':[w,h],'originalPixelsChanged':0,'parts':receipt},indent=2)+'\n')
 print(slug,len(rows),atlas.size)
