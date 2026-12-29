"""Original wooden marionette texture and authored local bone clip data only."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','chest','pelvis','shoulder','upper','fore','hand','knot','thigh','shin','foot','cord']
spec=[(8.4,8.6,.5,.8),(9.0,8.1,.5,.43),(6.3,4.7,.5,.3),(3.3,3.3,.5,.5),(3.3,5.3,.5,.13),(3.2,5.5,.5,.16),(3.9,4.7,.5,.1),(3.0,3.2,.5,.2),(3.7,5.2,.5,.18),(3.2,4.8,.5,.14),(4.7,3.1,.5,.25),(2.3,7.3,.55,.07)]
pack={};prov={}
for v in ('down','right','up'):
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 xs=[0,362,724,1086,im.width];ys=[0,360,720,im.height]
 for i,(name,sp) in enumerate(zip(names,spec)):
  row,col=divmod(i,4);box=(xs[col],ys[row],xs[col+1],ys[row+1]);raw=im.crop(box);a=raw.getchannel('A');a=a.point(lambda z:0 if z<=30 else round((z-30)*255/225));bb=a.point(lambda z:255 if z>=180 else 0).getbbox();assert bb,(v,name)
  trim=(max(0,bb[0]-6),max(0,bb[1]-6),min(a.width,bb[2]+6),min(a.height,bb[3]+6));raw.putalpha(a);raw=raw.crop(trim);f=pieces/f'{v}-{name}.png';raw.save(f,optimize=True)
  for scale,suffix in ((1,''),(.83,'_far')) if v=='right' and name in ('shoulder','upper','fore','hand','thigh','shin','foot') else ((1,''),):
   w,h,px,py=sp;w=round(w*D*scale);h=round(h*D*scale);pic=Image.new('RGBA',(w+4,h+4));paint=raw.resize((w,h),Image.Resampling.LANCZOS)
   R,G,B,A=paint.split();lut=[round(255*(z/255)**.78)for z in range(256)];paint=Image.merge('RGBA',(R.point(lut),G.point(lut),B.point(lut),A));pic.alpha_composite(paint,(2,2));k=v+'_'+name+suffix
   pack[k]=(pic,round(2+w*px,2),round(2+h*py,2));prov[k]={'source':str(f.relative_to(root)),'crop':[box[0]+trim[0],box[1]+trim[1],box[0]+trim[2],box[1]+trim[3]],'pivot':[round(2+w*px,2),round(2+h*py,2)]}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/joint_puppet.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((55,8),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.7)).point(lambda a:round(a*.24))
sh=Image.new('RGBA',(59,12));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'original wooden puppet silhouette alpha projection','pivot':[29.5,6]}
cell=44;cols=8;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+16));parts={}
for i,(k,(img,x,y)) in enumerate(pack.items()):
 assert max(img.size)<=cell,(k,img.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(img,(xx,yy));parts[k]={'x':xx,'y':yy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
yy=atlas.height-16;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':59,'height':12,'pivotX':29.5,'pivotY':6};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('waist','root',0,-12.1,3,'pelvis');N('chest','waist',0,-3.5,5,'chest');N('head','chest',.55 if v=='right' else 0,-3.1,10,'head')
 N('knot','chest',0,-2.8,11,'knot');N('cord','chest',(-1 if v=='right' else .7),1,8,'cord',angle=-7)
 for s,sign in [('L',-1),('R',1)]:
  far=v=='right' and s=='L';suffix='_far' if far else ''
  z=0 if far else 7;lx=sign*(1.9 if v=='right' else 4);ly=-1.7 if far else -1.4
  N('shoulder'+s,'chest',lx,ly,z,'shoulder'+suffix);N('upper'+s,'shoulder'+s,0,.2,z,'upper'+suffix,angle=-sign*13)
  N('fore'+s,'upper'+s,0,4.5,z+1,'fore'+suffix,angle=sign*5);N('hand'+s,'fore'+s,0,4.25,z+2,'hand'+suffix,angle=sign*6,flip=s=='L')
  z=0 if far else 4;N('thigh'+s,'waist',sign*(1.4 if v=='right' else 2.1),2,z,'thigh'+suffix,angle=-sign*5)
  N('shin'+s,'thigh'+s,0,4.2,z+1,'shin'+suffix,angle=sign*5);N('foot'+s,'shin'+s,0,4.1,z+2,'foot'+suffix,angle=0)
 return rows
views={v:view(v)for v in('down','right','up')};ids=[b['id']for b in views['right']if b['id']!='root'];clips=[]
def P(v,mode,q):
 p={k:(0,0,0)for k in ids}
 sign=-1 if v=='up' else 1
 if mode in ('idle','walk'):
  w=1 if mode=='walk' else .15;p['waist']=(0,.25*math.sin(q),0);p['chest']=(0,0,3*w*math.sin(q));p['head']=(0,0,-2*w*math.sin(q));p['cord']=(0,0,8*w*math.sin(q-.8))
  for i,s in enumerate('LR'):
   z=q+i*math.pi;p['upper'+s]=(0,0,14*w*math.sin(z-.6));p['fore'+s]=(0,0,8*w*math.sin(z-1));p['hand'+s]=(0,0,5*w*math.sin(z-1.1));p['thigh'+s]=(0,0,-18*w*math.sin(z));p['shin'+s]=(0,0,9*w*max(0,math.sin(z)));p['foot'+s]=(0,0,4*w*math.sin(z-.4))
 elif mode=='windup':
  # Actor is already turned away by the actual AI. Keep the facing atlas.
  p['waist']=(0,.35*q,0);p['chest']=(0,.1*q,-sign*19*q);p['head']=(0,0,sign*10*q)
  p['upperL']=(0,0,sign*25*q);p['upperR']=(0,0,-sign*38*q);p['foreR']=(0,0,65*sign*q);p['foreL']=(0,0,-15*sign*q)
  p['thighL']=(0,0,6*q);p['thighR']=(0,0,-6*q);p['cord']=(0,0,-16*sign*q)
 elif mode=='attack':
  p.update(P(v,'windup',q));p['chest']=(0,0,sign*16*q);p['head']=(0,0,-sign*12*q)
  # Side profile right: active wooden arm reaches back LEFT. In vertical
  # rows use opposite half plane via articulated arm rotation instead of
  # flipping the art face or adding a fabricated strike effect.
  p['upperR']=(0,0,(83 if v=='right' else -68*sign)*q)
  p['foreR']=(0,0,(-25 if v=='right' else 17*sign)*q);p['handR']=(0,0,-10*sign*q)
  p['upperL']=(0,0,15*sign*q);p['cord']=(0,0,23*sign*q)
 elif mode=='hurt':
  p['chest']=(0,.2*q,8*q);p['head']=(0,.4*q,-11*q);p['upperL']=(0,0,-14*q);p['upperR']=(0,0,14*q);p['foreL']=(0,0,-12*q);p['foreR']=(0,0,12*q);p['cord']=(0,0,20*q)
 elif mode=='death':
  p['waist']=(0,6*q,18*q);p['chest']=(0,.4*q,-24*q);p['head']=(0,.5*q,20*q);p['cord']=(0,2*q,-20*q);p['upperL']=(0,0,-30*q);p['upperR']=(0,0,30*q);p['foreL']=(0,0,-23*q);p['foreR']=(0,0,23*q);p['thighL']=(0,0,30*q);p['thighR']=(0,0,-30*q)
 elif mode=='untwist':
  p['chest']=(0,0,10*sign*q);p['head']=(0,0,-5*sign*q);p['cord']=(0,0,18*sign*q);p['upperR']=(0,0,-10*sign*q)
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
make('windup',17,16/.8,False,[(f,t('windup',q))for f,q in[(0,0),(4,.24),(8,.57),(12,.81),(16,1)]])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('windup',1)),(8,t('windup',1)),(11,t('windup',1)),(12,t('attack',1)),(14,t('attack',.55)),(16,t('attack',0))])
make('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.23),(16,0)]])
make('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.25),(8,.58),(12,.82),(16,1)]])
make('untwist',17,28,False,[(f,t('untwist',q))for f,q in[(0,0),(4,1),(8,-.5),(12,.22),(16,0)]])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips};(root/'creature.json').write_text(json.dumps(rig,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'original walnut puppet crops/author keyframes, packed gamma .78, no gameplay','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id'] not in seen and (b['parent'] in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone'] in seen and k['bone']!='root' for c in clips for k in c['keys']if k.get('view')in[None,v])
print('puppet candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
