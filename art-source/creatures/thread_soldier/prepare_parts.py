"""Original stitched soldier independent texture parts and local keys; no guard rules."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','chest','pelvis','shield','leftArm','rightArm','glove','spool','thigh','shin','foot','thread']
spec=[(8.1,7.5,.5,.75),(9.4,7.2,.5,.37),(6.7,4.1,.5,.3),(9.7,9.2,.5,.5),(3.8,5.3,.5,.15),(3.8,5.3,.5,.15),(3.5,3.8,.5,.2),(5.5,5,.5,.45),(3.9,4.0,.5,.2),(3.3,3.9,.5,.16),(4.4,2.8,.5,.3),(4.8,1.8,.5,.35)]
boxes={
'down':[(21,56,348,332),(382,34,709,343),(746,117,1065,330),(1112,43,1414,342),(75,404,289,687),(438,406,639,687),(772,424,1008,671),(1153,440,1410,673),(59,761,306,1044),(451,757,621,1033),(754,799,1017,1018),(1095,853,1432,959)],
'right':[(36,38,344,346),(392,22,660,356),(735,128,1023,345),(1146,30,1386,358),(60,409,295,698),(397,412,641,698),(752,455,1009,650),(1121,454,1383,675),(40,759,303,1044),(420,755,585,1042),(702,806,1007,1022),(1066,853,1415,968)],
'up':[(28,45,354,336),(370,29,720,341),(744,120,1063,336),(1107,42,1409,342),(95,404,276,695),(442,405,629,696),(802,426,987,681),(1148,437,1416,677),(46,750,322,1045),(452,756,633,1041),(777,793,987,1016),(1089,856,1424,969)]}
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,b,d in zip(names,boxes[v],spec):
  x0,y0,x1,y1=b;r=(max(0,x0-6),max(0,y0-6),min(im.width,x1+6),min(im.height,y1+6));raw=im.crop(r);a=raw.getchannel('A');a=a.point(lambda z:0 if z<=25 else round((z-25)*255/230));raw.putalpha(a);f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  for scale,suffix in ((1,''),(.83,'_far')) if v=='right' and n in ('leftArm','glove','thigh','shin','foot') else ((1,''),):
   w,h,px,py=d;w=round(w*D*scale);h=round(h*D*scale);pic=Image.new('RGBA',(w+4,h+4));paint=raw.resize((w,h),Image.Resampling.LANCZOS)
   r0,g0,b0,a0=paint.split();lut=[round(255*(z/255)**.83)for z in range(256)];paint=Image.merge('RGBA',(r0.point(lut),g0.point(lut),b0.point(lut),a0));pic.alpha_composite(paint,(2,2));k=v+'_'+n+suffix
   pack[k]=(pic,round(2+w*px,2),round(2+h*py,2));prov[k]={'source':str(f.relative_to(root)),'crop':r,'pivot':[round(2+w*px,2),round(2+h*py,2)]}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/thread_soldier.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((50,8),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.7)).point(lambda z:round(z*.23))
sh=Image.new('RGBA',(54,12));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'old sprite static foot projection','pivot':[27,6]}
cell=48;cols=7;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+15));parts={}
for i,(k,(img,x,y)) in enumerate(pack.items()):
 assert max(img.size)<=cell,(k,img.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(img,(xx,yy));parts[k]={'x':xx,'y':yy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
yy=atlas.height-15;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':54,'height':12,'pivotX':27,'pivotY':6};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('pelvis','root',0,-8.5,3,'pelvis');N('chest','pelvis',0,-3.0,5,'chest');N('head','chest',.3 if v=='right' else 0,-3.1,9,'head')
 N('spool','chest',-2 if v=='right' else 0,1,10 if v=='up' else 0,'spool');N('thread','spool',0,2,11 if v=='up' else 1,'thread',angle=6)
 for s,sg in [('L',-1),('R',1)]:
  far=v=='right' and s=='L';su='_far' if far else '';z=0 if far else 7
  N('arm'+s,'chest',sg*(2.0 if v=='right' else 3.8),-.5,z,('leftArm' if s=='L' else 'rightArm')+su,angle=-sg*15)
  N('glove'+s,'arm'+s,0,3.9,z+1,'glove'+su,flip=s=='L')
  z=0 if far else 4;N('thigh'+s,'pelvis',sg*(1.45 if v=='right' else 2.2),1.5,z,'thigh'+su,angle=-sg*5)
  N('shin'+s,'thigh'+s,0,3.2,z+1,'shin'+su,angle=sg*5);N('foot'+s,'shin'+s,0,3.0,z+2,'foot'+su,flip=s=='L')
 # Shield mount remains a child of grasping arm; near side in profile,
 # front z before body when facing up, so shield never becomes fake barrier.
 N('shield','gloveR',.6 if v=='right' else -1.9,-.3,1 if v=='up' else 12,'shield',angle=5 if v=='right' else -8)
 return rows
views={v:view(v)for v in ('down','right','up')};ids=[b['id']for b in views['right']if b['id']!='root'];clips=[]
def P(v,mode,q):
 p={k:(0,0,0)for k in ids}
 if mode in ('idle','walk'):
  w=1 if mode=='walk' else .13;p['pelvis']=(0,.23*math.sin(q),0);p['chest']=(0,0,2.5*w*math.sin(q));p['head']=(0,0,-2*w*math.sin(q));p['spool']=(0,.3*w*math.sin(q-.7),3*w*math.sin(q-.6));p['thread']=(0,0,8*w*math.sin(q-.7))
  for i,s in enumerate('LR'):
   a=q+i*math.pi;p['arm'+s]=(0,0,8*w*math.sin(a-.4));p['glove'+s]=(0,0,5*w*math.sin(a-.7));p['thigh'+s]=(0,0,15*w*math.sin(a));p['shin'+s]=(0,0,8*w*max(0,math.sin(a)));p['foot'+s]=(0,0,-5*w*math.sin(a-.3))
 elif mode=='windup':
  p['pelvis']=(0,.3*q,0);p['chest']=(0,0,-6*q);p['head']=(0,0,4*q);p['armR']=(.2*q,-.4*q,-25*q);p['gloveR']=(0,0,12*q);p['shield']=(0,0,13*q);p['thread']=(0,0,-11*q)
 elif mode=='attack':
  p.update(P(v,'windup',q));p['chest']=(0,-.25*q,7*q);p['head']=(0,0,-5*q)
  # Author shield pose moves forward via the real arm. Treat it as visual
  # only: native fan 90deg r28 does not grant an extra block.
  p['armR']=((2.5 if v=='right' else 0)*q,(-2.0 if v=='up' else 1.1 if v=='down' else -.3)*q,(-67 if v=='right' else -22 if v=='down' else 30)*q)
  p['gloveR']=(0,0,8*q);p['shield']=(0,0,-8*q);p['thread']=(0,0,18*q);p['spool']=(0,.4*q,8*q)
 elif mode=='hurt':
  p['chest']=(0,.3*q,5*q);p['head']=(0,.15*q,-9*q);p['armR']=(0,0,12*q);p['gloveR']=(0,0,9*q);p['shield']=(0,0,17*q);p['spool']=(0,0,6*q)
 elif mode=='death':
  p['pelvis']=(0,4.4*q,12*q);p['chest']=(0,.3*q,-20*q);p['head']=(0,.5*q,18*q);p['armR']=(0,.7*q,22*q);p['shield']=(0,.7*q,18*q);p['spool']=(-2*q,1.6*q,60*q);p['thread']=(0,0,22*q);p['thighL']=(0,0,14*q);p['thighR']=(0,0,-14*q)
 elif mode=='shield_return':
  p['armR']=(0,0,-9*q);p['shield']=(0,0,8*q);p['gloveR']=(0,0,-5*q);p['thread']=(0,0,11*q)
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
make('windup',17,16/.7,False,[(f,t('windup',q))for f,q in[(0,0),(4,.24),(8,.57),(12,.81),(16,1)]])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('windup',1)),(8,t('windup',1)),(11,t('windup',1)),(12,t('attack',1)),(14,t('attack',.55)),(16,t('attack',0))])
make('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.23),(16,0)]])
make('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.25),(8,.58),(12,.82),(16,1)]])
make('shield_return',17,28,False,[(f,t('shield_return',q))for f,q in[(0,0),(4,1),(8,-.5),(12,.22),(16,0)]])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips};(root/'creature.json').write_text(json.dumps(rig,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'original stitched armor shield spool texture parts and authored keyframes, packed midtone .83, no gameplay','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id'] not in seen and(b['parent']in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone']in seen and k['bone']!='root' for c in clips for k in c['keys']if k.get('view')in[None,v])
print('thread soldier candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
