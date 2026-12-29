"""Original independent bandit chieftain, curved blade, scarf and mantle; reuse humanoid attachment contract."""
from PIL import Image,ImageFilter
from pathlib import Path
import json,math,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','ear','chest','waist','upperArm','forearm','fist','palm','thigh','boot','blade','patch','bandana','mantle','scarf','guard']
bounds={
'down':[(67,6,314,267),(443,40,680,244),(770,8,1044,263),(1103,20,1421,271),(102,289,317,529),(446,295,663,530),(802,329,983,506),(1141,295,1405,524),(82,553,280,811),(451,555,620,813),(848,550,939,817),(1132,572,1352,800),(22,845,341,1084),(397,837,694,1075),(749,882,1047,1048),(1103,892,1414,1000)],
'right':[(98,32,326,271),(449,73,672,258),(802,28,1004,284),(1118,50,1376,287),(116,311,281,529),(457,324,661,534),(806,349,982,506),(1143,317,1362,518),(109,556,273,804),(459,557,648,799),(846,552,937,810),(1161,565,1336,787),(52,842,312,1069),(405,835,689,1057),(755,877,1030,1035),(1106,891,1395,997)],
'up':[(103,16,297,264),(439,39,686,251),(775,15,1037,265),(1109,22,1410,271),(112,289,311,533),(458,294,650,530),(806,316,976,515),(1136,294,1380,527),(94,551,277,814),(463,552,621,814),(848,548,938,819),(1131,569,1351,804),(43,847,327,1076),(370,843,691,1071),(743,874,1043,1054),(1103,896,1401,1001)]}
base=[(8.2,8.9,.5,.77),(5,3.6,.2,.79),(8.5,9.2,.5,.8),(8.3,5.5,.5,.3),(3.4,5.4,.48,.18),(2.8,4.5,.5,.15),(2.7,2.9,.5,.38),(3.2,3.4,.5,.23),(3.2,5.1,.52,.17),(3.0,4.8,.5,.16),(3.6,11.8,.45,.86),(6.7,4.6,.5,.35)]
sizes={v:list(base)for v in bounds};sizes['right'][0]=(7.4,8.6,.48,.78);sizes['right'][2]=(6.5,9.3,.5,.8);sizes['right'][3]=(6.4,5.5,.5,.3);sizes['right'][9]=(3.7,4.8,.36,.16);sizes['right'][10]=(2.4,11.8,.45,.87);sizes['up'][10]=(2.4,11.8,.45,.87)
for v in sizes:
 for i in (0,2,3,4):
  w,h,x,y=sizes[v][i];sizes[v][i]=(w*1.10,h*1.03,x,y)
 sizes[v]+=[(9.7,4.8,.5,.7),(6.6,6.9,.4,.35),(5.2,2.5,.9,.43),(2.0,1.1,.5,.55)]
sizes['right'][10]=(3.8,12.9,.45,.86);sizes['down'][10]=(3.8,12.9,.45,.86);sizes['up'][10]=(3.8,12.9,.45,.86)
pack={};prov={}
for v in bounds:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,s in zip(names,bounds[v],sizes[v]):
  x0,y0,x1,y1=bb;rect=(max(0,x0-6),max(0,y0-6),min(im.width,x1+6),min(im.height,y1+6));raw=im.crop(rect);raw.putalpha(raw.getchannel('A').point(lambda z:0 if z<=13 else round((z-13)*255/242)));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=s
  for far in (False,True)if v=='right' and n in ('upperArm','forearm','palm','thigh','boot','ear')else(False,):
   scale=.84 if far else 1;ww,hh=round(w*D*scale),round(h*D*scale);pic=Image.new('RGBA',(ww+4,hh+4));r,g,b,a=raw.resize((ww,hh),Image.Resampling.LANCZOS).split();gamma=.94 if far else .78;lut=[round(255*(x/255)**gamma)for x in range(256)];pic.alpha_composite(Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a)),(2,2));key=v+'_'+n+('_far'if far else '')
   pack[key]=(pic,round(2+ww*px,2),round(2+hh*py,2));prov[key]={'source':str(f.relative_to(root)),'crop':rect,'pivot':[round(2+ww*px,2),round(2+hh*py,2)],'gamma':gamma}
legacy=Path(sys.argv[1])if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/goblin.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((52,8),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.6)).point(lambda z:round(z*.22));sh=Image.new('RGBA',(56,12));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'native static goblin silhouette root projection','pivot':[28,6]}
cell=60;cols=8;atlas=Image.new('RGBA',(cell*cols,cell*((len(pack)+cols-1)//cols)+16));parts={}
for i,(n,(pic,x,y))in enumerate(pack.items()):
 assert max(pic.size)<=cell,(n,pic.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(pic,(xx,yy));parts[n]={'x':xx,'y':yy,'width':pic.width,'height':pic.height,'pivotX':x,'pivotY':y}
yy=atlas.height-16;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':56,'height':12,'pivotX':28,'pivotY':6};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow'else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('pelvis','root',0,-10.3,2,'waist');N('chest','pelvis',0,-.9,4,'chest')
 side=v=='right';down=v=='down';N('patch','chest',0,-4.9,5 if not down else 2,'patch')
 N('head','chest',.35 if side else 0,-7.7,10,'head')
 N('earL','head',-2.9 if not side else -1.5,-4.2,9 if down else 8,'ear_far' if side else 'ear',-12,not side)
 N('earR','head',2.6 if not side else .0,-4.0,11 if side else 9,'ear',16 if not side else -27)
 # Pelvis owns legs and chest owns hands. A held blade is child of fist,
 # never an independent body-space weapon location.
 for id,x,z,far,flip in [('L',-1.9 if not side else -1.2,1,side,not side),('R',1.9 if not side else 1.0,3,False,False)]:
  ext='_far'if far else '';N(id+'Thigh','pelvis',x,2.1,z,'thigh'+ext,angle=4 if flip else -4,flip=flip);N(id+'Boot',id+'Thigh',0,3.9,z+.1,'boot'+ext,flip=flip)
 for id,x,z,far,grip,flip in [('L',-3.8 if not side else -.8,-5 if side else 6,side,False,not side),('R',3.8 if not side else 1.7,7,False,True,False)]:
  ext='_far'if far else '';N(id+'Upper','chest',x,-5.6,z,'upperArm'+ext,-9 if flip else 7,flip=flip);N(id+'Fore',id+'Upper',0,4.0,z+.1,'forearm'+ext,angle=-4 if flip else 5,flip=flip);N(id+'Hand',id+'Fore',0,3.65,z+2,'fist'if grip else 'palm'+ext,flip=flip)
 N('blade','RHand',.1,.1,8,'blade',28 if down else 48 if side else -25)
 N('bandana','head',0,-5.0,12,'bandana')
 N('scarf','bandana',-3.6 if side else 3.1,.1,9 if down else 13,'scarf',4 if side else -28)
 N('mantle','chest',-2.8 if not side else -1.4,-5.2,5 if down else 8,'mantle',-9)
 N('guard','blade',0,-1.65,9,'guard')
 return rows
views={v:view(v)for v in bounds};ids=[x['id']for x in views['right']if x['id']!='root'];clips=[]
def pose(v,m,q):
 p={x:(0,0,0)for x in ids};side=v=='right';down=v=='down';d=1 if down else -1
 if m=='idle':
  s=math.sin(q);p['chest']=(0,.25*s,2*s if side else 0);p['head']=(.2*s if side else 0,.3*s,-3*s);p['earL']=(0,0,3*math.sin(q-.2));p['earR']=(0,0,-4*math.sin(q-.6));p['RFore']=(0,0,5*s);p['patch']=(0,0,2*math.sin(q-.7));p['scarf']=(0,.25*math.sin(q-.75),8*math.sin(q-.85));p['mantle']=(0,0,4*math.sin(q-.55));p['RFore']=(0,0,10*s);p['LFore']=(0,0,-7*s)
 elif m=='walk':
  s=math.sin(q);p['pelvis']=(0,-.35*abs(s),0);p['chest']=(0,.22*s,3*s if side else 1.5*s);p['head']=(0,.18*s,-2*s);p['patch']=(0,0,3*math.sin(q-.6));p['scarf']=(0,0,14*math.sin(q-.7));p['mantle']=(0,0,8*math.sin(q-.5))
  for id,phase in [('L',q),('R',q+math.pi)]:
   s=math.sin(phase);lift=max(0,math.cos(phase));p[id+'Thigh']=(0,-.18*lift if side else -.7*lift,15*s if side else 5*s);p[id+'Boot']=(0,-.25*lift,-13*lift-4*s if side else -4*s);p[id+'Upper']=(0,0,-12*s if side else -5*s);p[id+'Fore']=(0,0,8*s)
 elif m in ('ready','swing','return'):
  s=q
  if m=='ready':
   p['chest']=(.25*s if side else 0,.30*s,(-9 if side else 7)*s);p['head']=(0,.3*s,-7*s);p['RUpper']=(0,-.5*s,(-65 if side else -45 if down else 42)*s);p['RFore']=(0,0,(-48 if side else -32 if down else 27)*s);p['RHand']=(0,0,8*s);p['blade']=(0,0,-19*s)
  elif m=='swing':
   p['chest']=(.45*s if side else 0,.3*s,10*s if side else -8*s);p['head']=(.2*s if side else 0,.18*s,6*s);p['RUpper']=(0,0,(50 if side else 36 if down else -35)*s);p['RFore']=(0,0,(25 if side else 27 if down else -26)*s);p['RHand']=(0,0,8*s);p['blade']=(0,0,17*s)
  else:
   p['chest']=(0,.45*s,3*s);p['RUpper']=(0,0,8*s);p['RFore']=(0,0,-11*s);p['RHand']=(0,0,-7*s)
  p['LUpper']=(0,0,-12*s);p['LFore']=(0,0,-15*s);p['LThigh']=(0,-.15*s,4*s);p['RThigh']=(0,-.15*s,-6*s);p['patch']=(0,0,8*s)
 elif m=='elite_raise':
  p['chest']=(.35*q if side else 0,-.35*q,-12*q if side else 4*q);p['RUpper']=(0,-.9*q,-80*q if side else -62*q if down else 60*q);p['RFore']=(0,0,-68*q if side else -50*q if down else 50*q);p['RHand']=(0,0,-11*q);p['blade']=(0,0,-22*q);p['head']=(0,.2*q,-7*q);p['scarf']=(0,0,-15*q);p['mantle']=(0,0,-11*q)
 elif m=='elite_strike':
  p['chest']=(.45*q if side else 0,.9*q,15*q if side else -9*q);p['RUpper']=(0,0,62*q if side else 45*q if down else -42*q);p['RFore']=(0,0,34*q if side else 20*q if down else -20*q);p['RHand']=(0,0,11*q);p['blade']=(0,0,21*q);p['LUpper']=(0,0,-20*q);p['LFore']=(0,0,-25*q);p['head']=(0,.8*q,9*q);p['scarf']=(0,0,21*q);p['mantle']=(0,0,15*q)
 elif m=='hurt':
  p['chest']=(-.3*q if side else 0,.45*q,-8*q);p['head']=(0,-.45*q,13*q);p['LUpper']=(0,0,-15*q);p['LFore']=(0,0,-28*q);p['RUpper']=(0,0,14*q);p['RFore']=(0,0,18*q);p['earR']=(0,0,-12*q);p['scarf']=(0,0,23*q);p['mantle']=(0,0,12*q)
 elif m=='death':
  p['pelvis']=(0,5.3*q,7*q);p['chest']=(0,1.2*q,-14*q);p['head']=(0,.8*q,18*q);p['LThigh']=(0,0,-47*q);p['RThigh']=(0,0,48*q);p['LBoot']=(0,-1.2*q,25*q);p['RBoot']=(0,-1.2*q,-31*q);p['RUpper']=(0,0,37*q);p['RFore']=(0,0,34*q);p['blade']=(0,0,38*q);p['LUpper']=(0,0,-31*q);p['LFore']=(0,0,-18*q);p['scarf']=(0,1.5*q,41*q);p['mantle']=(0,.5*q,18*q)
 elif m=='alert':
  p['chest']=(.5*q if side else 0,-.45*q,6*q if side else 0);p['head']=(.7*q if side else 0,-.35*q,9*q);p['earL']=(0,0,14*q);p['earR']=(0,0,-12*q);p['scarf']=(0,0,23*q);p['mantle']=(0,0,12*q)
 return p
def t(m,q):return {v:pose(v,m,q)for v in views}
def clip(name,frames,fps,loop,poses):
 keys=[]
 for bone in ids:
  tr={v:[(f,tuple(round(z,3)for z in p[v][bone]))for f,p in poses]for v in views};shared=len({tuple(a)for a in tr.values()})==1
  for v,track in({'*':next(iter(tr.values()))}if shared else tr).items():
   if all(x==y==z==0 for _,(x,y,z)in track):continue
   for f,(x,y,a)in track:
    k={'bone':bone,'frame':f,'x':x,'y':y,'angle':a}
    if v!='*':k['view']=v
    keys.append(k)
 assert keys;clips.append({'id':name,'frames':frames,'fps':fps,'loop':loop,'keys':keys})
for name,fps in [('idle',20),('walk',32)]:clip(name,16,fps,True,[(f,t(name,2*math.pi*f/15))for f in(0,4,8,12,15)])
# Basic goblin contact damage remains immediate. The authored short swing
# is visual feedback, not a new telegraph or delayed hit.
clip('windup',17,40,False,[(f,t('ready',q))for f,q in[(0,0),(4,.24),(8,.45),(12,.7),(16,1)]])
clip('attack',17,50,False,[(0,t('ready',.55)),(3,t('swing',.8)),(5,t('swing',1)),(8,t('return',.65)),(12,t('return',.3)),(16,t('return',0))])
clip('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.22),(16,0)]])
clip('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.26),(8,.58),(12,.85),(16,1)]])
clip('alert_peek',17,28,False,[(f,t('alert',q))for f,q in[(0,0),(4,.7),(8,1),(12,.55),(16,0)]])
# Genuine heavier action remains separate candidate until the mainline clock
# identifies the native elite strike, which settles at windup expiration.
clip('elite_windup',17,16/.9,False,[(f,t('elite_raise',q))for f,q in[(0,0),(4,.22),(8,.45),(12,.72),(16,1)]])
clip('elite_attack',17,40,False,[(0,t('elite_strike',1)),(4,t('elite_strike',.8)),(8,t('return',.65)),(12,t('return',.3)),(16,t('return',0))])
clip('elite_interrupted',17,32,False,[(0,t('elite_raise',.7)),(4,t('hurt',.85)),(8,t('hurt',.4)),(12,t('hurt',.2)),(16,t('hurt',0))])
clip('scarf_settle',17,32,False,[(f,t('return',q))for f,q in[(0,0),(4,1),(8,.62),(12,.28),(16,0)]])
(root/'creature.json').write_text(json.dumps({'version':1,'density':4,'parts':parts,'views':views,'clips':clips},indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'three original independent bandit material sheets; curved weapon attached to actual fist, secondary scarf movement, separate elite strike candidate','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*-atlas.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 known=set()
 for b in rows:assert b['id']not in known and(b['parent']in known or b['id']=='root');known.add(b['id'])
 assert all(k['bone']in known and k['bone']!='root'for c in clips for k in c['keys']if k.get('view')in[None,v]);assert next(b for b in rows if b['id']=='blade')['parent']=='RHand'
print('bandit leader candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
