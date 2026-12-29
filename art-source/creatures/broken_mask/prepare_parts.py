"""Original broken-mask source textures and authored joints; no runtime/physics."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['leftPlate','centerPlate','rightPlate','veil','jaw','seam','leftCloth','rightCloth','chip']
spec=[(5.3,13,.80,.45),(4.0,13.0,.5,.44),(5.3,13,.20,.45),(12.2,15.6,.5,.35),(7.8,4.9,.5,.35),(1.9,10,.5,.44),(6.2,7.0,.45,.18),(6.2,7.1,.55,.20),(2.2,3.4,.5,.5)]
boxes={
'down':[(137,28,383,422),(535,17,734,433),(876,34,1112,432),(23,455,432,864),(476,576,786,770),(1022,464,1095,849),(43,935,403,1209),(486,900,791,1220),(977,981,1087,1144)],
'right':[(159,16,363,425),(585,11,720,428),(927,13,1122,430),(30,450,438,861),(505,566,796,766),(994,451,1076,850),(37,923,383,1207),(471,896,798,1227),(980,965,1074,1150)],
'up':[(127,25,394,428),(528,11,749,435),(869,31,1143,431),(24,447,428,865),(479,573,783,780),(1009,460,1099,847),(41,933,401,1209),(476,896,789,1218),(959,970,1090,1145)]}
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,d in zip(names,boxes[v],spec):
  x0,y0,x1,y1=bb;box=(max(0,x0-6),max(0,y0-6),min(im.width,x1+6),min(im.height,y1+6));raw=im.crop(box);a=raw.getchannel('A');a=a.point(lambda z:0 if z<=30 else round((z-30)*255/225));raw.putalpha(a);f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  for scale,suff in ((1,''),(.78,'_far')) if v=='right' and n in ('leftPlate','leftCloth') else ((1,''),):
   w,h,px,py=d;w=round(w*D*scale);h=round(h*D*scale);pic=Image.new('RGBA',(w+4,h+4));paint=raw.resize((w,h),Image.Resampling.LANCZOS)
   if n in ('veil','leftCloth','rightCloth'):
    R,G,B,A=paint.split();lut=[round(255*(z/255)**.76)for z in range(256)];paint=Image.merge('RGBA',(R.point(lut),G.point(lut),B.point(lut),A))
   pic.alpha_composite(paint,(2,2));key=v+'_'+n+suff
   pack[key]=(pic,round(2+w*px,2),round(2+h*py,2));prov[key]={'source':str(f.relative_to(root)),'crop':box,'pivot':[round(2+w*px,2),round(2+h*py,2)]}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/broken_mask.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((44,7),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.8)).point(lambda z:round(z*.17))
sh=Image.new('RGBA',(48,11));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'native old mask silhouette projected static foot shadow','pivot':[24,5.5]}
cell=68;cols=6;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+15));parts={}
for i,(key,(img,x,y)) in enumerate(pack.items()):
 assert max(img.size)<=cell,(key,img.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(img,(xx,yy));parts[key]={'x':xx,'y':yy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
yy=atlas.height-15;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':48,'height':11,'pivotX':24,'pivotY':5.5};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('body','root',0,-12.3,0,'veil')
 N('clothL','body',-3,3.3,1,'leftCloth_far' if v=='right' else 'leftCloth',angle=-4);N('clothR','body',3,3.3,1,'rightCloth',angle=4)
 N('core','body',0,-2.2,3);N('seam','core',0,0,4,'seam');N('center','core',.35 if v=='right' else 0,0,7,'centerPlate')
 N('plateL','core',-1.6 if v=='right' else -2.3,0,5 if v=='right' else 8,'leftPlate_far' if v=='right' else 'leftPlate')
 N('plateR','core',2.0 if v=='right' else 2.3,0,9,'rightPlate')
 N('jaw','core',.25 if v=='right' else 0,5,6,'jaw')
 return rows
views={v:view(v)for v in ('down','right','up')};ids=[b['id']for b in views['right']if b['id']!='root'];clips=[]
def P(v,mode,q):
 p={k:(0,0,0)for k in ids}
 if mode in ('idle','walk'):
  w=1 if mode=='walk' else .5;p['body']=(0,.5*math.sin(q),0);p['core']=(0,.25*math.sin(q-.3),0);p['plateL']=(.16*w*math.sin(q-.2),0,2*w*math.sin(q));p['plateR']=(-.16*w*math.sin(q-.3),0,-2*w*math.sin(q-.1));p['center']=(0,.18*w*math.sin(q-.6),0);p['clothL']=(0,.28*w*math.sin(q-.5),8*w*math.sin(q-.5));p['clothR']=(0,.28*w*math.sin(q-.8),-8*w*math.sin(q-.7))
 elif mode=='windup':
  # Painted inner seam becomes visible through actual plate displacement.
  p['body']=(0,.2*q,0);p['plateL']=(-.45*q,-.15*q,-4*q);p['plateR']=(.45*q,-.15*q,4*q);p['center']=(0,-.24*q,0);p['jaw']=(0,.2*q,0);p['seam']=(0,.14*q,0)
 elif mode=='attack':
  p.update(P(v,'windup',q))
  # Three plates pull apart visually. The original game emits the three
  # real projectiles at (foot.x,foot.y-10); no duplicate bullets.
  p['plateL']=(-2.7*q,(-.95 if v=='right' else -.45)*q,-12*q);p['plateR']=(2.7*q,(.95 if v=='right' else -.45)*q,12*q);p['center']=(0,-1.25*q,0);p['jaw']=(0,.7*q,0);p['clothL']=(0,0,-12*q);p['clothR']=(0,0,12*q)
 elif mode=='hurt':
  p['core']=(0,.2*q,4*q);p['center']=(.5*q,.2*q,5*q);p['plateL']=(-.8*q,-.5*q,-12*q);p['plateR']=(.8*q,-.5*q,12*q);p['jaw']=(0,.4*q,7*q);p['clothL']=(0,0,8*q);p['clothR']=(0,0,-8*q)
 elif mode=='death':
  p['body']=(0,6*q,9*q);p['plateL']=(-1.3*q,3*q,-32*q);p['plateR']=(1.3*q,3*q,32*q);p['center']=(0,3*q,15*q);p['jaw']=(0,2*q,-12*q);p['clothL']=(0,.5*q,-18*q);p['clothR']=(0,.5*q,18*q)
 elif mode=='reassemble':
  p['plateL']=(-.6*q,.3*q,-5*q);p['plateR']=(.6*q,-.3*q,5*q);p['center']=(0,-.3*q,4*q);p['clothL']=(0,0,7*q);p['clothR']=(0,0,-7*q)
 return p
def t(m,q):return {v:P(v,m,q)for v in views}
def make(name,frames,fps,loop,poses):
 keys=[]
 for bone in ids:
  tracks={v:[(f,tuple(round(z,3)for z in pose[v][bone]))for f,pose in poses]for v in views};same=len({tuple(t)for t in tracks.values()})==1
  for v,track in ({'*':next(iter(tracks.values()))}if same else tracks).items():
   if all(a==b==c==0 for _,(a,b,c)in track):continue
   for f,(a,b,c) in track:
    k={'bone':bone,'frame':f,'x':a,'y':b,'angle':c}
    if v!='*':k['view']=v
    keys.append(k)
 assert keys;clips.append({'id':name,'frames':frames,'fps':fps,'loop':loop,'keys':keys})
for m,fps in [('idle',20),('walk',32)]:make(m,16,fps,True,[(f,t(m,2*math.pi*f/15))for f in (0,4,8,12,15)])
make('windup',17,16/.75,False,[(f,t('windup',q))for f,q in[(0,0),(4,.24),(8,.57),(12,.81),(16,1)]])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('windup',1)),(8,t('windup',1)),(11,t('windup',1)),(12,t('attack',1)),(14,t('attack',.55)),(16,t('attack',0))])
make('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.23),(16,0)]])
make('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.25),(8,.58),(12,.82),(16,1)]])
make('reassemble',17,28,False,[(f,t('reassemble',q))for f,q in[(0,0),(4,1),(8,-.5),(12,.22),(16,0)]])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips};(root/'creature.json').write_text(json.dumps(rig,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'original mask ceramic and ink cloth pieces, cloth midtone .76, no additional emitted projectile','legacyReferenceSha':hashlib.sha256(legacy.read_bytes()).hexdigest(),'parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id'] not in seen and(b['parent']in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone']in seen and k['bone']!='root' for c in clips for k in c['keys']if k.get('view')in[None,v])
print('mask candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
