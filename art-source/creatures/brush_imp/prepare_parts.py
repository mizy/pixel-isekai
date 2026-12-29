"""Original ink imp layered texture authoring; uses only local poses, no attack rule."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','torso','panel','pelvis','leftArm','rightArm','hand','shaft','roots','tip','leg','foot']
spec=[(9.5,8.5,.5,.79),(8.9,7.8,.5,.38),(5.8,5.8,.5,.45),(6.8,4.5,.5,.35),(4,5.7,.5,.20),(4,5.7,.5,.20),(3.7,3.3,.5,.22),(15,2.6,.21,.50),(4.0,4.6,.83,.5),(5.0,4.6,.12,.53),(3.9,4.5,.5,.15),(4.9,3.1,.5,.28)]
pack={};prov={}
for v in ('down','right','up'):
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 # Actual thresholded component envelopes, not equal-sized grid cells.
 # The hand and long shaft cross the nominal cell boundary but are isolated.
 boxes={
 'down':[(6,12,371,364),(398,47,742,360),(800,80,1071,357),(1135,99,1439,301),(74,434,294,705),(429,433,642,696),(713,463,891,660),(957,477,1444,630),(8,781,323,1058),(365,769,719,1050),(792,748,1035,1055),(1129,801,1395,1021)],
 'right':[(38,12,336,351),(398,54,687,357),(782,80,996,362),(1119,106,1388,313),(73,431,290,699),(408,432,629,701),(709,460,890,647),(976,487,1430,615),(23,783,320,1046),(374,784,723,1022),(792,747,1002,1036),(1135,795,1393,1000)],
 'up':[(19,9,369,369),(401,47,742,363),(799,87,1071,365),(1132,106,1440,313),(75,430,293,706),(430,430,643,702),(712,463,888,669),(956,478,1443,628),(12,782,322,1063),(366,773,714,1058),(801,754,1040,1057),(1174,808,1401,1026)]}

 for i,(name,sp) in enumerate(zip(names,spec)):
  x0,y0,x1,y1=boxes[v][i];box=(max(0,x0-7),max(0,y0-7),min(im.width,x1+7),min(im.height,y1+7));raw=im.crop(box);a=raw.getchannel('A');a=a.point(lambda z:0 if z<=28 else round((z-28)*255/227));bb=a.point(lambda z:255 if z>=150 else 0).getbbox();assert bb,(v,name)
  trim=(max(0,bb[0]-6),max(0,bb[1]-6),min(a.width,bb[2]+6),min(a.height,bb[3]+6));raw.putalpha(a);raw=raw.crop(trim);f=pieces/f'{v}-{name}.png';raw.save(f,optimize=True)
  # Roots ferrule on source right. Flip its texture and corresponding pivot
  # once before packing so the ferrule joins the shaft, not its bristles.
  if name=='roots':raw=raw.transpose(Image.Transpose.FLIP_LEFT_RIGHT);sp=(sp[0],sp[1],1-sp[2],sp[3])
  for scale,suffix in ((1,''),(.83,'_far')) if v=='right' and name in ('leftArm','hand','leg','foot') else ((1,''),):
   w,h,px,py=sp;w=round(w*D*scale);h=round(h*D*scale);pic=Image.new('RGBA',(w+4,h+4));paint=raw.resize((w,h),Image.Resampling.LANCZOS)
   if name in ('head','torso','panel','pelvis','leftArm','rightArm','hand','leg','foot'):
    R,G,B,A=paint.split();lut=[round(255*(z/255)**.78)for z in range(256)];paint=Image.merge('RGBA',(R.point(lut),G.point(lut),B.point(lut),A))
   pic.alpha_composite(paint,(2,2));k=v+'_'+name+suffix
   pack[k]=(pic,round(2+w*px,2),round(2+h*py,2));prov[k]={'source':str(f.relative_to(root)),'crop':[box[0]+trim[0],box[1]+trim[1],box[0]+trim[2],box[1]+trim[3]],'pivot':[round(2+w*px,2),round(2+h*py,2)],'sourceFlip':name=='roots'}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/brush_imp.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((50,8),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.7)).point(lambda z:round(z*.24))
sh=Image.new('RGBA',(54,12));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'native old ink imp silhouette fixed projection','pivot':[27,6]}
cell=68;cols=7;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+16));parts={}
for i,(k,(img,x,y)) in enumerate(pack.items()):
 assert max(img.size)<=cell,(k,img.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(img,(xx,yy));parts[k]={'x':xx,'y':yy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
yy=atlas.height-16;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':54,'height':12,'pivotX':27,'pivotY':6};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('pelvis','root',0,-7.9,3,'pelvis');N('torso','pelvis',0,-2.7,5,'torso');N('panel','torso',0,.7,6,'panel');N('head','torso',.4 if v=='right' else 0,-2.5,9,'head')
 for s,sg in [('L',-1),('R',1)]:
  far=(v=='right' and s=='L');suffix='_far' if far else '';z=1 if far else 7
  N('arm'+s,'torso',sg*(2.4 if v=='right' else 3.8),-.8,z,('leftArm' if s=='L' else 'rightArm')+suffix,angle=-sg*20)
  N('hand'+s,'arm'+s,0,4.1,z+1,'hand'+suffix,flip=s=='L')
  N('leg'+s,'pelvis',sg*(1.7 if v=='right' else 2.3),1.6,0 if far else 4,'leg'+suffix,angle=sg*4)
  N('foot'+s,'leg'+s,0,3.9,4,'foot'+suffix,flip=s=='L')
 # Brush held at actual near hand. The shaft points along local +X; its
 # bristle ferrule and independent wet tip share real texture overlap.
 # Upright idle is familiar old sprite, attack turns toward locked row.
 N('brush','handR',.15,.35,10,'shaft',angle=-70 if v!='up' else -105)
 N('roots','brush',10.7,0,11,'roots');N('tip','roots',2.4,0,12,'tip')
 return rows
views={v:view(v)for v in ('down','right','up')};ids=[b['id']for b in views['right']if b['id']!='root'];clips=[]
def P(v,mode,q):
 p={k:(0,0,0)for k in ids}
 if mode in ('idle','walk'):
  w=1 if mode=='walk' else .12;p['pelvis']=(0,.3*math.sin(q),0);p['torso']=(0,0,3*w*math.sin(q));p['head']=(0,0,-2*w*math.sin(q))
  p['armL']=(0,0,12*w*math.sin(q));p['armR']=(0,0,-8*w*math.sin(q-.3));p['brush']=(0,0,15*w*math.sin(q-.6));p['roots']=(0,0,2*math.sin(q-.7));p['tip']=(0,0,6*math.sin(q-.9))
  for i,s in enumerate('LR'):
   z=q+i*math.pi;p['leg'+s]=(0,0,18*w*math.sin(z));p['foot'+s]=(0,0,-7*w*math.sin(z))
 elif mode=='windup':
  p['torso']=(0,.1*q,-13*q);p['head']=(0,0,9*q);p['armR']=(0,0,-30*q);p['armL']=(0,0,21*q)
  p['brush']=(0,0,-15*q);p['roots']=(0,0,4*q);p['tip']=(0,0,9*q)
 elif mode=='attack':
  p.update(P(v,'windup',q));p['torso']=(0,0,7*q);p['head']=(0,0,-4*q);p['armR']=(.5*q,0,-17*q);p['handR']=(0,0,5*q)
  # Turn shaft into visible sweep. It is a textured brush, not an extra
  # damage lane. Actual game draws the locked 15–25 crossbar itself.
  p['brush']=(0,0,(198 if v=='down' else (43 if v=='up' else 95))*q);p['roots']=(0,0,-9*q);p['tip']=(0,0,16*q)
 elif mode=='hurt':
  p['torso']=(0,.4*q,5*q);p['head']=(0,.25*q,-10*q);p['armL']=(.3*q,0,17*q);p['armR']=(-.4*q,0,-15*q);p['brush']=(0,0,22*q);p['tip']=(0,0,9*q)
 elif mode=='death':
  p['pelvis']=(0,3*q,15*q);p['torso']=(0,.6*q,-18*q);p['head']=(0,1*q,13*q);p['armR']=(0,.6*q,35*q);p['brush']=(0,2*q,75*q);p['roots']=(0,0,-17*q);p['tip']=(0,0,-24*q);p['legL']=(0,0,18*q);p['legR']=(0,0,-18*q)
 elif mode=='brush_return':
  p['armR']=(0,0,6*q);p['brush']=(0,0,25*q);p['roots']=(0,0,11*q);p['tip']=(0,0,-18*q)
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
make('windup',17,16/.5,False,[(f,t('windup',q))for f,q in[(0,0),(4,.24),(8,.57),(12,.81),(16,1)]])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('windup',1)),(8,t('windup',1)),(11,t('windup',1)),(12,t('attack',1)),(14,t('attack',.55)),(16,t('attack',0))])
make('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.23),(16,0)]])
make('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.25),(8,.58),(12,.82),(16,1)]])
make('brush_return',17,28,False,[(f,t('brush_return',q))for f,q in[(0,0),(4,1),(8,-.5),(12,.22),(16,0)]])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips};(root/'creature.json').write_text(json.dumps(rig,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'original imp and brush cutouts, independently textured shaft roots and tip; packed material .78, no hit rules','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id']not in seen and(b['parent']in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone']in seen and k['bone']!='root' for c in clips for k in c['keys']if k.get('view')in[None,v])
print('brush imp candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
