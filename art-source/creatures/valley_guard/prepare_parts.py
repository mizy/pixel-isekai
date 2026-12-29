"""Original independent residual thread guard, closed hood, short haft and seam/cord secondary motion."""
from PIL import Image,ImageFilter
from pathlib import Path
import json,math,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','hood','chest','waist','upperArm','forearm','fist','palm','thigh','boot','blade','patch','cord','shoulderPad','spool','charm']
bounds={
'down':[(65,13,333,295),(435,33,648,297),(779,7,1040,297),(1122,49,1416,287),(91,327,298,564),(433,322,669,557),(794,358,1022,547),(1156,322,1387,556),(74,584,294,847),(473,580,649,847),(821,578,983,843),(1143,602,1370,831),(60,877,322,1066),(449,884,665,1061),(814,900,974,1061),(1225,889,1314,1052)],
'right':[(71,15,306,299),(436,34,656,301),(790,14,1014,297),(1121,50,1397,283),(104,324,284,560),(443,322,662,562),(791,360,1028,547),(1142,341,1394,560),(79,583,283,844),(465,584,679,843),(824,580,989,842),(1130,603,1380,835),(69,887,309,1057),(444,888,668,1056),(805,900,970,1059),(1222,887,1316,1056)],
'up':[(74,11,321,297),(434,32,650,300),(779,11,1037,299),(1125,46,1415,288),(91,329,299,561),(433,323,669,560),(792,358,1022,548),(1156,322,1389,560),(73,588,295,854),(471,581,649,850),(819,578,988,842),(1140,606,1378,834),(56,877,318,1066),(450,887,668,1067),(812,899,976,1058),(1222,891,1317,1054)]}
base=[(8.2,8.9,.5,.77),(5,3.6,.2,.79),(8.5,9.2,.5,.8),(8.3,5.5,.5,.3),(3.4,5.4,.48,.18),(2.8,4.5,.5,.15),(2.7,2.9,.5,.38),(3.2,3.4,.5,.23),(3.2,5.1,.52,.17),(3.0,4.8,.5,.16),(3.6,11.8,.45,.86),(6.7,4.6,.5,.35)]
sizes={v:list(base)for v in bounds}
for v in sizes:
 sizes[v][0]=(8.0,9.8,.5,.78);sizes[v][1]=(3.1,5.8,.62,.22)
 sizes[v][2]=(8.9,9.4,.5,.8);sizes[v][3]=(8.0,5.4,.5,.3)
 sizes[v][10]=(5.5,10.5,.5,.86)
 sizes[v]+=[(5.0,4.3,.12,.17),(4.4,3.1,.51,.38),(3.4,3.8,.5,.25),(1.7,2.8,.5,.22)]
sizes['right'][0]=(7.5,9.6,.48,.78);sizes['right'][2]=(7.3,9.4,.5,.8);sizes['right'][3]=(6.8,5.4,.5,.3);sizes['right'][9]=(3.6,4.7,.36,.16)

pack={};prov={}
for v in bounds:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,s in zip(names,bounds[v],sizes[v]):
  x0,y0,x1,y1=bb;rect=(max(0,x0-6),max(0,y0-6),min(im.width,x1+6),min(im.height,y1+6));raw=im.crop(rect);raw.putalpha(raw.getchannel('A').point(lambda z:0 if z<=13 else round((z-13)*255/242)));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=s
  for far in (False,True)if v=='right' and n in ('upperArm','forearm','palm','thigh','boot','hood')else(False,):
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
 N('earL','head',-2.9 if not side else -1.8,-4.8,9 if down else 11,'hood_far' if side else 'hood',-8,not side)
 N('earR','head',2.6 if not side else .7,-4.8,11 if side else 9,'hood',9 if not side else -13)
 # Pelvis owns legs and chest owns hands. A held blade is child of fist,
 # never an independent body-space weapon location.
 for id,x,z,far,flip in [('L',-1.9 if not side else -1.2,1,side,not side),('R',1.9 if not side else 1.0,3,False,False)]:
  ext='_far'if far else '';N(id+'Thigh','pelvis',x,2.1,z,'thigh'+ext,angle=4 if flip else -4,flip=flip);N(id+'Boot',id+'Thigh',0,3.9,z+.1,'boot'+ext,flip=flip)
 for id,x,z,far,grip,flip in [('L',-3.8 if not side else -.8,-5 if side else 6,side,False,not side),('R',3.8 if not side else 1.7,7,False,True,False)]:
  ext='_far'if far else '';N(id+'Upper','chest',x,-5.6,z,'upperArm'+ext,-9 if flip else 7,flip=flip);N(id+'Fore',id+'Upper',0,4.0,z+.1,'forearm'+ext,angle=-4 if flip else 5,flip=flip);N(id+'Hand',id+'Fore',0,3.65,z+2,'fist'if grip else 'palm'+ext,flip=flip)
 N('blade','RHand',.1,.1,8,'blade',28 if down else 48 if side else -25)
 # Arms carry a compact haft, not the Knight's long straight thrust weapon.
 N('cord','chest',-3.5 if side else -2.7,-4.8,3 if down else 10,'cord',-16 if side else 15)
 N('shoulderPad','chest',-3.4 if not side else -.9,-5.4,8,'shoulderPad',-7)
 N('spool','chest',-.5 if side else 0,-1.5,2 if down else 8,'spool')
 N('charm','pelvis',2.1,.9,5,'charm')
 return rows
views={v:view(v)for v in bounds};ids=[x['id']for x in views['right']if x['id']!='root'];clips=[]
def pose(v,m,q):
 p={x:(0,0,0)for x in ids};side=v=='right';down=v=='down';d=1 if down else -1
 if m=='idle':
  s=math.sin(q);p['chest']=(0,.25*s,2*s if side else 0);p['head']=(.2*s if side else 0,.3*s,-3*s);p['earL']=(0,0,3*math.sin(q-.2));p['earR']=(0,0,-4*math.sin(q-.6));p['RFore']=(0,0,5*s);p['patch']=(0,0,2*math.sin(q-.7));p['cord']=(0,0,6*math.sin(q-.7));p['charm']=(0,0,5*math.sin(q-.8));p['RFore']=(0,0,2*s)
 elif m=='walk':
  s=math.sin(q);p['pelvis']=(0,-.35*abs(s),0);p['chest']=(0,.22*s,3*s if side else 1.5*s);p['head']=(0,.18*s,-2*s);p['patch']=(0,0,3*math.sin(q-.6));p['cord']=(0,0,13*math.sin(q-.8));p['spool']=(0,.3*s,3*math.sin(q-.6));p['charm']=(0,0,10*math.sin(q-.5))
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
  p['chest']=(0,-.45*q,-9*q if side else 3*q);p['RUpper']=(0,-.55*q,-56*q if side else -46*q if down else 44*q);p['RFore']=(0,0,-48*q if side else -37*q if down else 36*q);p['RHand']=(0,0,-8*q);p['blade']=(0,0,-19*q);p['head']=(0,-.25*q,-7*q);p['cord']=(0,-.5*q,-15*q);p['shoulderPad']=(0,-.4*q,-10*q);p['charm']=(0,0,-12*q)
 elif m=='elite_hit':
  p['chest']=(0,.55*q,9*q if side else -5*q);p['RUpper']=(0,0,45*q if side else 36*q if down else -34*q);p['RFore']=(0,0,23*q if side else 17*q if down else -17*q);p['RHand']=(0,0,8*q);p['blade']=(0,0,13*q);p['LUpper']=(0,0,-10*q);p['head']=(0,.3*q,6*q);p['cord']=(0,.4*q,18*q);p['shoulderPad']=(0,.3*q,10*q);p['charm']=(0,0,14*q)
 elif m=='guard_return':
  p['chest']=(0,.3*q,2*q);p['head']=(0,.1*q,-5*q);p['RUpper']=(0,0,-11*q);p['RFore']=(0,0,16*q);p['cord']=(0,.18*q,-9*q);p['charm']=(0,0,6*q)
 elif m=='hurt':
  p['chest']=(-.3*q if side else 0,.45*q,-8*q);p['head']=(0,-.45*q,13*q);p['LUpper']=(0,0,-15*q);p['LFore']=(0,0,-28*q);p['RUpper']=(0,0,14*q);p['RFore']=(0,0,18*q);p['earR']=(0,0,-8*q);p['cord']=(0,.6*q,19*q);p['shoulderPad']=(0,.2*q,8*q)
 elif m=='death':
  p['pelvis']=(0,5.3*q,7*q);p['chest']=(0,1.2*q,-14*q);p['head']=(0,.8*q,18*q);p['LThigh']=(0,0,-47*q);p['RThigh']=(0,0,48*q);p['LBoot']=(0,-1.2*q,25*q);p['RBoot']=(0,-1.2*q,-31*q);p['RUpper']=(0,0,37*q);p['RFore']=(0,0,34*q);p['blade']=(0,0,38*q);p['LUpper']=(0,0,-31*q);p['LFore']=(0,0,-18*q);p['cord']=(0,1.2*q,31*q);p['shoulderPad']=(0,1*q,14*q);p['spool']=(0,.6*q,13*q);p['charm']=(0,.3*q,17*q)
 elif m=='alert':
  p['chest']=(.5*q if side else 0,-.45*q,6*q if side else 0);p['head']=(.7*q if side else 0,-.35*q,9*q);p['earL']=(0,0,14*q);p['earR']=(0,0,-8*q);p['cord']=(0,.6*q,19*q);p['shoulderPad']=(0,.2*q,8*q)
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
# Only a distinct optional author pose until native public elite clock
# and actual combat/input acceptance confirm it. No long knight thrust.
clip('elite_windup',17,16/.9,False,[(f,t('elite_raise',q))for f,q in[(0,0),(4,.24),(8,.52),(12,.8),(16,1)]])
clip('elite_attack',17,40,False,[(0,t('elite_hit',1)),(4,t('elite_hit',.8)),(8,t('guard_return',.65)),(12,t('guard_return',.3)),(16,t('guard_return',0))])
clip('elite_interrupted',17,32,False,[(0,t('elite_raise',.6)),(4,t('hurt',.85)),(8,t('hurt',.4)),(12,t('hurt',.15)),(16,t('hurt',0))])
clip('guard_return',17,28,False,[(f,t('guard_return',q))for f,q in[(0,0),(4,.75),(8,1),(12,.4),(16,0)]])
(root/'creature.json').write_text(json.dumps({'version':1,'density':4,'parts':parts,'views':views,'clips':clips},indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'three original independent quilt guard sheets; compact held axe and shoulder cord; native public elite event pending','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*-atlas.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 known=set()
 for b in rows:assert b['id']not in known and(b['parent']in known or b['id']=='root');known.add(b['id'])
 assert all(k['bone']in known and k['bone']!='root'for c in clips for k in c['keys']if k.get('view')in[None,v]);assert next(b for b in rows if b['id']=='blade')['parent']=='RHand'
print('valley guard candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
