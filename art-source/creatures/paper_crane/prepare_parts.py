"""Original paper crane texture parts and authored clip data only; no game behavior."""
from PIL import Image,ImageFilter
from pathlib import Path
import json,math,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['body','neck','tail','leftBase','leftTip','rightBase','rightTip','leftFold','rightFold']
# Left wing base root on right edge; right wing root on left edge. These
# are authored local 4x paper textures, not extra geometry or collision.
spec={v:[(8,12,.5,.54),(3.8,11,.5,.83),(3,6,.5,.87),(9,7.4,.86,.58),(6.5,4.3,.83,.6),(9,7.4,.14,.58),(6.5,4.3,.17,.60),(4,3.5,.77,.35),(4,3.5,.23,.35)] for v in ('down','right','up')}
spec['right'][0]=(11,6,.5,.55);spec['right'][1]=(5,10,.35,.84);spec['right'][2]=(5,4,.87,.68);spec['right'][3]=(8,6.5,.86,.6);spec['right'][5]=(9,7,.15,.6)
pack={};prov={}
for v in spec:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 # Actual separate row heights from generated layout; front long body
 # ends y~480, row-2 starts y~525.
 xs=[0,425,845,im.width];ys=[0,500,885,im.height]
 for i,(name,sp) in enumerate(zip(names,spec[v])):
  row,col=divmod(i,3);box=(xs[col],ys[row],xs[col+1],ys[row+1]);raw=im.crop(box);a=raw.getchannel('A');a=a.point(lambda x:0 if x<=28 else round((x-28)*255/227));bb=a.point(lambda x:255 if x>=180 else 0).getbbox();assert bb,(v,name)
  trim=(max(0,bb[0]-6),max(0,bb[1]-6),min(a.width,bb[2]+6),min(a.height,bb[3]+6));raw.putalpha(a);raw=raw.crop(trim);f=pieces/f'{v}-{name}.png';raw.save(f,optimize=True)
  w,h,px,py=sp;w=round(w*D);h=round(h*D);pic=Image.new('RGBA',(w+4,h+4));pic.alpha_composite(raw.resize((w,h),Image.Resampling.LANCZOS),(2,2));k=v+'_'+name
  pack[k]=(pic,round(2+w*px,2),round(2+h*py,2));prov[k]={'source':str(f.relative_to(root)),'crop':[box[0]+trim[0],box[1]+trim[1],box[0]+trim[2],box[1]+trim[3]],'pivot':[round(2+w*px,2),round(2+h*py,2)]}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/paper_crane.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((48,7),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(2)).point(lambda a:round(a*.16))
sh=Image.new('RGBA',(52,11));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'original paper crane alpha silhouette projection, static root','pivot':[26,5.5]}
cell=56;cols=6;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+14));parts={}
for i,(k,(img,x,y)) in enumerate(pack.items()):
 assert max(img.size)<=cell,(k,img.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(img,(xx,yy));parts[k]={'x':xx,'y':yy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
yy=atlas.height-14;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':52,'height':11,'pivotX':26,'pivotY':5.5};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('body','root',0,-10,6,'body')
 if v=='right':
  N('tail','body',-3,1,1,'tail');N('neck','body',3,-2.2,8,'neck',angle=4)
  N('wingL','body',-1,-.6,2,'leftBase',angle=12);N('foldL','wingL',-2,.9,3,'leftFold',angle=0);N('tipL','wingL',-5,.1,2,'leftTip')
  # Right side view near wing points down screen (world Y); left side mirrors
  # only X, so the same foreground wing remains the actual sweep.
  N('wingR','body',1,1.2,9,'rightBase',angle=72);N('foldR','wingR',2,.9,10,'rightFold');N('tipR','wingR',5,.2,10,'rightTip')
 else:
  N('tail','body',0,4.1,1,'tail',angle=180);N('neck','body',0,-3.2,8,'neck')
  N('wingL','body',-2.7,-.2,3,'leftBase');N('foldL','wingL',-2,.8,4,'leftFold');N('tipL','wingL',-5,.1,2,'leftTip')
  # Both vertical art rows open screen-right to match the existing actual
  # world right wing strike, never automatically mirror the up row.
  N('wingR','body',2.7,-.2,3,'rightBase');N('foldR','wingR',2,.8,4,'rightFold');N('tipR','wingR',5,.1,4,'rightTip')
 return rows
views={v:view(v)for v in ('down','right','up')};ids=[b['id']for b in views['right']if b['id']!='root'];clips=[]
def P(v,mode,q):
 p={k:(0,0,0)for k in ids}
 if mode in ('idle','walk'):
  p['body']=(0,.45*math.sin(q),0);p['neck']=(0,0,2*math.sin(q));p['tail']=(0,0,3.5*math.sin(q-.3))
  p['wingL']=(0,.2*math.sin(q),8*math.sin(q));p['wingR']=(0,-.2*math.sin(q),-8*math.sin(q))
  p['tipL']=(0,0,6*math.sin(q-.5));p['tipR']=(0,0,-6*math.sin(q-.5))
 elif mode=='windup':
  p['body']=(0,.15*q,-2*q);p['neck']=(0,.4*q,8*q);p['tail']=(0,0,-8*q)
  p['wingL']=(.6*q,.1*q,-28*q);p['wingR']=(-.6*q,.1*q,28*q)
  p['tipL']=(1*q,.3*q,-35*q);p['tipR']=(-1*q,.3*q,35*q)
  p['foldL']=(0,0,-14*q);p['foldR']=(0,0,14*q)
 elif mode=='attack':
  p.update(P(v,'windup',q));p['neck']=(0,-.35*q,-7*q)
  # One wing extends into the original wing offset (right or foreground).
  p['wingR']=((.7 if v!='right' else 0)*q,(.45 if v=='right' else 0)*q,(-5 if v=='right' else -3)*q)
  p['tipR']=(.35*q,0,-4*q);p['foldR']=(0,0,-4*q)
 elif mode=='hurt':
  p['body']=(0,.2*q,4*q);p['neck']=(0,.7*q,19*q);p['wingL']=(0,0,8*q);p['wingR']=(0,0,-8*q);p['tail']=(0,0,-11*q)
 elif mode=='death':
  p['body']=(0,7*q,12*q);p['neck']=(0,1.4*q,42*q);p['wingL']=(-.8*q,0,26*q);p['wingR']=(.8*q,0,-26*q);p['tipL']=(-.5*q,0,-12*q);p['tipR']=(.5*q,0,12*q);p['tail']=(0,1*q,22*q)
 elif mode=='glide_turn':
  p['body']=(0,0,7*q);p['wingL']=(0,0,8*q);p['wingR']=(0,0,8*q);p['tipL']=(0,0,10*q);p['tipR']=(0,0,-10*q)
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
make('windup',17,16/.45,False,[(f,t('windup',q))for f,q in[(0,0),(4,.24),(8,.57),(12,.81),(16,1)]])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('windup',1)),(8,t('windup',1)),(11,t('windup',1)),(12,t('attack',1)),(14,t('attack',.55)),(16,t('attack',0))])
make('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.23),(16,0)]])
make('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.25),(8,.58),(12,.82),(16,1)]])
make('glide_turn',17,28,False,[(f,t('glide_turn',q))for f,q in[(0,0),(4,1),(8,-.5),(12,.22),(16,0)]])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips};(root/'creature.json').write_text(json.dumps(rig,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'origami original texture and authored key data; alpha haze cleaning, no gameplay','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id'] not in seen and (b['parent'] in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone'] in seen and k['bone']!='root' for c in clips for k in c['keys']if k.get('view')in[None,v])
print('crane source candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
