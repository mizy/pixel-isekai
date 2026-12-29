"""Original ruin acolyte source crops, three-view bind and keyframe authoring only."""
from PIL import Image,ImageFilter
from pathlib import Path
import json,math,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['core','keel','collar','leftStone','leftSatellite','rightStone','rightSatellite','seal','fragment']
spec=[(12,13,.5,.5),(5,6,.5,.17),(8,4,.5,.43),(6.5,7,.5,.5),(3,3.5,.5,.5),(6.5,7,.5,.5),(3,3.5,.5,.5),(3.2,6,.5,.5),(2.2,2.8,.5,.5)]
pack={};prov={}
for v in ('down','right','up'):
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 xs=[0,447,795,im.width];ys=[0,410,868,im.height]
 for i,(name,sp) in enumerate(zip(names,spec)):
  row,col=divmod(i,3);box=(xs[col],ys[row],xs[col+1],ys[row+1]);raw=im.crop(box);a=raw.getchannel('A')
  # Opaque stone rather than generator's low-opacity haze; preserve real soft edge.
  a=a.point(lambda z:0 if z<=46 else round((z-46)*255/209))
  bb=a.point(lambda z:255 if z>=180 else 0).getbbox();assert bb,(v,name)
  trim=(max(0,bb[0]-5),max(0,bb[1]-5),min(a.width,bb[2]+5),min(a.height,bb[3]+5))
  raw.putalpha(a);raw=raw.crop(trim);f=pieces/f'{v}-{name}.png';raw.save(f,optimize=True)
  w,h,px,py=sp;w=round(w*D);h=round(h*D);pic=Image.new('RGBA',(w+4,h+4));s=raw.resize((w,h),Image.Resampling.LANCZOS)
  r,g,b,a=s.split();lut=[round(255*(z/255)**.9)for z in range(256)];s=Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a));pic.alpha_composite(s,(2,2));k=v+'_'+name
  pack[k]=(pic,round(2+w*px,2),round(2+h*py,2));prov[k]={'source':str(f.relative_to(root)),'crop':[box[0]+trim[0],box[1]+trim[1],box[0]+trim[2],box[1]+trim[3]],'pivot':[round(2+w*px,2),round(2+h*py,2)]}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/ruin_acolyte.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((58,8),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(2)).point(lambda a:round(a*.22))
sh=Image.new('RGBA',(62,12));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'original stone spirit silhouette alpha projection','pivot':[31,6]}
cell=64;cols=6;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+15));parts={}
for i,(k,(img,x,y)) in enumerate(pack.items()):
 assert max(img.size)<=cell,(k,img.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(img,(xx,yy));parts[k]={'x':xx,'y':yy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
yy=atlas.height-15;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':62,'height':12,'pivotX':31,'pivotY':6};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('body','root',0,-12)
 N('keel','body',0,5,1,'keel');N('collar','body',0,4.5,2,'collar')
 N('core','body',0,-1.5,5,'core')
 if v=='right':
  N('clusterL','root',-.6,-17,0,'leftStone');N('satL','clusterL',-3,1,1,'leftSatellite');N('chipL','clusterL',2,-2,1,'fragment')
  N('clusterR','root',.4,-4,8,'rightStone');N('satR','clusterR',3,1,9,'rightSatellite');N('chipR','clusterR',-2,2,9,'fragment',flip=True)
 else:
  N('clusterL','root',-8,-10,3,'leftStone');N('satL','clusterL',-3,2,4,'leftSatellite');N('chipL','clusterL',0,-3,4,'fragment')
  N('clusterR','root',8,-10,3,'rightStone');N('satR','clusterR',3,2,4,'rightSatellite');N('chipR','clusterR',0,-3,4,'fragment',flip=True)
 return rows
views={v:view(v)for v in ('down','right','up')};ids=[b['id']for b in views['right']if b['id']!='root'];clips=[]
def P(v,mode,q):
 p={k:(0,0,0)for k in ids}
 if mode in ('idle','walk'):
  p['body']=(0,.65*math.sin(q),0);p['core']=(0,.1*math.sin(q),1.7*math.sin(q));p['keel']=(0,.2*math.sin(q-.3),1.5*math.sin(q-.3));p['clusterL']=(.22*math.sin(q-.6),.7*math.sin(q-.8),3.5*math.sin(q-.6));p['clusterR']=(-.22*math.sin(q-.6),.7*math.sin(q-1.4),-3.5*math.sin(q-1.4))
  for i,side in enumerate('LR'):p['sat'+side]=(0,.45*math.sin(q-.8-i*.5),3*math.sin(q-i*.6));p['chip'+side]=(0,.35*math.sin(q-.4-i*.6),7*math.sin(q-.6-i*.8))
 elif mode=='windup':
  # The two individual stone origins open to both sides of the native lock.
  # For cardinal headings ±19 perpendicular, native projectile origin foot y-10.
  p['body']=(0,.3*q,0);p['core']=(0,-.35*q,0)
  p['clusterL']=((.6 if v=='right' else -11)*q,(-12 if v=='right' else 0)*q,-5*q)
  p['clusterR']=((-.4 if v=='right' else 11)*q,(13 if v=='right' else 0)*q,5*q)
  p['satL']=(1*q,-.6*q,-8*q);p['satR']=(-q,-.6*q,8*q)
  p['chipL']=(0,-.4*q,12*q);p['chipR']=(0,-.4*q,-12*q)
 elif mode=='attack':
  p.update(P(v,'windup',q));p['clusterL']=(p['clusterL'][0],p['clusterL'][1],-11*q);p['clusterR']=(p['clusterR'][0],p['clusterR'][1],11*q);p['satL']=(0,-q,-13*q);p['satR']=(0,-q,13*q)
 elif mode=='hurt':
  p['core']=(0,-.22*q,6*q);p['body']=(0,.6*q,2*q);p['clusterL']=(-1.2*q,-1.4*q,-9*q);p['clusterR']=(1.2*q,-1.4*q,9*q);p['satL']=(-.8*q,-1.1*q,-16*q);p['satR']=(.8*q,-1.1*q,16*q);p['chipL']=(0,-1.2*q,-18*q);p['chipR']=(0,-1.2*q,18*q)
 elif mode=='death':
  # Outer stones drop first; core and keel follow. Review-only event.
  core=max(0,(q-.4)/.6);p['body']=(0,8*core,13*core);p['keel']=(0,.5*core,-9*core)
  p['clusterL']=(-2*q,5*q if v=='right' else 8*q,-26*q);p['clusterR']=(2*q,3*q if v=='right' else 8*q,26*q)
  p['satL']=(-1*q,1*q,-13*q);p['satR']=(1*q,1*q,13*q);p['chipL']=(-q,1*q,-32*q);p['chipR']=(q,1*q,32*q)
 elif mode=='cluster_return':
  p['clusterL']=(-.8*q,-.7*q,-8*q);p['clusterR']=(.8*q,.6*q,8*q);p['satL']=(0,.3*q,9*q);p['satR']=(0,-.3*q,-9*q)
 return p
def t(mode,q):return {v:P(v,mode,q)for v in views}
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
make('windup',17,16/.65,False,[(f,t('windup',q))for f,q in [(0,0),(4,.22),(8,.5),(12,.8),(16,1)]])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('windup',1)),(8,t('windup',1)),(11,t('windup',1)),(12,t('attack',1)),(14,t('attack',.55)),(16,t('attack',0))])
make('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.23),(16,0)]])
make('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.25),(8,.58),(12,.82),(16,1)]])
make('cluster_return',17,28,False,[(f,t('cluster_return',q))for f,q in[(0,0),(4,1),(8,-.5),(12,.22),(16,0)]])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips};(root/'creature.json').write_text(json.dumps(rig,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'original crops / low opacity haze removal / mild packed material gamma .90 / authored key data only','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id'] not in seen and (b['parent'] in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone'] in seen and k['bone']!='root' for c in clips for k in c['keys']if k.get('view')in[None,v])
print('acolyte source candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
