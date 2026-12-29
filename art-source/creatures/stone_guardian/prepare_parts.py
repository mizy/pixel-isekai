"""Original ancient stone guardian, fixed stone joints and separate author slam/ring."""
from PIL import Image,ImageFilter
from pathlib import Path
import json,math,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','collar','chest','waist','upperArm','forearm','fist','palm','thigh','boot','core','plaque','padL','padR','fragment','back']
boxes={
'down':[(19,6,321,271),(370,93,695,264),(736,4,1068,273),(1095,74,1430,253),(20,287,330,544),(374,310,704,535),(746,302,1051,526),(1103,282,1424,546),(59,553,292,811),(397,554,643,812),(767,607,1020,796),(1100,567,1413,801),(18,822,308,1077),(405,822,709,1081),(815,865,971,1045),(1074,821,1441,1077)],
'right':[(85,58,306,260),(421,142,665,258),(777,56,1015,264),(1115,118,1345,258),(84,312,314,520),(412,339,669,513),(775,330,1013,518),(1125,319,1370,528),(99,559,279,782),(468,562,663,775),(795,605,990,770),(1118,577,1356,777),(80,830,314,1029),(432,831,671,1032),(819,857,960,1000),(1107,833,1366,1023)],
'up':[(24,7,329,272),(374,90,695,269),(739,4,1073,273),(1100,72,1432,256),(21,287,326,545),(376,308,704,535),(746,303,1051,531),(1106,282,1426,544),(57,555,292,814),(400,551,644,813),(761,600,1023,802),(1102,567,1417,805),(19,825,307,1079),(406,825,709,1081),(814,868,978,1047),(1072,822,1441,1078)]}
spec=[(8.9,8.6,.50,.77),(10.7,4.0,.5,.44),(14.4,11.2,.5,.79),(12.5,5.8,.5,.34),(6.8,6.7,.48,.17),(6.9,6.5,.53,.14),(6.5,5.8,.48,.29),(6.4,6.0,.48,.24),(5.4,5.8,.5,.15),(5.5,5.8,.50,.12),(5.5,4.4,.5,.5),(5.1,3.7,.5,.41),(6.4,5.4,.5,.38),(6.4,5.4,.5,.38),(3.2,3.8,.5,.5),(11.7,9.5,.5,.55)]
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,s in zip(names,boxes[v],spec):
  x0,y0,x1,y1=bb;pad=3 if n in('head','chest','forearm','upperArm','thigh','boot')else 4;rect=(max(0,x0-pad),max(0,y0-pad),min(im.width,x1+pad),min(im.height,y1+pad));raw=im.crop(rect);raw.putalpha(raw.getchannel('A').point(lambda z:0 if z<=15 else round((z-15)*255/240)));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=s
  if v=='right'and n in ('chest','waist','collar'):w*=.79
  if v=='right'and n=='forearm':
   # Original rightward forearm is horizontal; rotate to canonical downward limb axis.
   raw=raw.transpose(Image.Transpose.ROTATE_270);f=pieces/f'{v}-{n}-vertical.png';raw.save(f,optimize=True)
  if v!='right' and n=='forearm':
   raw=raw.transpose(Image.Transpose.ROTATE_270);f=pieces/f'{v}-{n}-vertical.png';raw.save(f,optimize=True)
  for far in (False,True)if v=='right'and n in('upperArm','forearm','fist','thigh','boot','padL','padR')else(False,):
   scale=.85 if far else 1;ww,hh=round(w*D*scale),round(h*D*scale);pic=Image.new('RGBA',(ww+4,hh+4));r,g,b,a=raw.resize((ww,hh),Image.Resampling.LANCZOS).split();gamma=.92 if far else .81;lut=[round(255*(x/255)**gamma)for x in range(256)];pic.alpha_composite(Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a)),(2,2));key=v+'_'+n+('_far'if far else '');pack[key]=(pic,round(2+ww*px,2),round(2+hh*py,2));prov[key]={'source':str(f.relative_to(root)),'crop':rect,'pivot':[round(2+ww*px,2),round(2+hh*py,2)],'gamma':gamma}
legacy=Path(sys.argv[1])if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/stone_guardian.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((75,11),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.7)).point(lambda z:round(z*.26));sh=Image.new('RGBA',(79,15));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'native stone guardian static silhouette projection','pivot':[39.5,7.5]}
cell=68;cols=8;atlas=Image.new('RGBA',(cell*cols,cell*((len(pack)+cols-1)//cols)+18));parts={}
for i,(n,(pic,x,y))in enumerate(pack.items()):
 assert max(pic.size)<=cell,(n,pic.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(pic,(xx,yy));parts[n]={'x':xx,'y':yy,'width':pic.width,'height':pic.height,'pivotX':x,'pivotY':y}
yy=atlas.height-18;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':79,'height':15,'pivotX':39.5,'pivotY':7.5};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[];side=v=='right';down=v=='down'
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow'else v+'_'+part
  rows.append(d)
 N('root',None,z=-30,part='shadow');N('pelvis','root',0,-10.8,2,'waist');N('chest','pelvis',0,-1.0,4,'chest')
 N('collar','chest',0,-8.4,7,'collar');N('head','collar',0,-1.0,10,'head');N('core','chest',1.3 if side else 0,-4.6,8,'core'if down or side else None);N('back','chest',0,-4.4,8,'back'if v=='up'else None)
 for id,x,z,far,flip in [('L',-3.4 if not side else -1.6,1,side,not side),('R',3.4 if not side else 1.6,3,False,False)]:
  ext='_far'if far else '';N(id+'Thigh','pelvis',x,1.6,z,'thigh'+ext,angle=5 if flip else -5,flip=flip);N(id+'Boot',id+'Thigh',0,4.6,z+.1,'boot'+ext,flip=flip)
 for id,x,z,far,flip in [('L',-6.4 if not side else -1.8,-5 if side else 6,side,not side),('R',6.4 if not side else 2.2,8,False,False)]:
  ext='_far'if far else '';pad='pad'+id+ext;N(id+'Upper','chest',x,-7.5,z,'upperArm'+ext,-7 if flip else 7,flip=flip);N(id+'Fore',id+'Upper',0,5.4,z+.2,'forearm'+ext,-4 if flip else 4,flip=flip);N(id+'Fist',id+'Fore',0,5.1,z+1,'fist'+ext,flip=flip);N(id+'Pad',id+'Upper',0,.5,z+2,pad,flip=flip);N(id+'Fragment',id+'Fore',-.75 if flip else .75,1.4,z+1.2,'fragment',flip=flip)
 N('plaque','chest',-4.0 if not side else -1.8,-6.6,6,'plaque',-8 if down else 0)
 return rows
views={v:view(v)for v in boxes};ids=[x['id']for x in views['right']if x['id']!='root'];clips=[]
def pose(v,m,q):
 p={x:(0,0,0)for x in ids};side=v=='right';down=v=='down'
 if m in ('idle','walk'):
  s=math.sin(q);p['chest']=(0,.2*s,2*s if side else 0);p['head']=(0,.2*s,-2*s);p['core']=(0,.15*math.sin(q-.5),1*s)
  if m=='walk':
   p['pelvis']=(0,-.5*abs(s),0)
   for id,t in [('L',q),('R',q+math.pi)]:
    a=math.sin(t);lift=max(0,math.cos(t));p[id+'Thigh']=(0,-.4*lift,10*a if side else 5*a);p[id+'Boot']=(0,-.3*lift,-8*lift-4*a if side else -4*a);p[id+'Upper']=(0,0,-7*a);p[id+'Fore']=(0,0,5*a);p[id+'Pad']=(0,0,4*math.sin(t-.4))
 elif m in ('slam_ready','ring_ready'):
  ring=m=='ring_ready';p['chest']=(0,-.75*q,-4*q if side else 0);p['head']=(0,-.35*q,-5*q);p['core']=(0,-.25*q,0)
  for id in ('L','R'):
   sign=1 if id=='R'else -1
   p[id+'Upper']=(0,-.5*q,(-70 if side else sign*118)*q if not ring else (-100 if side else sign*77)*q);p[id+'Fore']=(0,-.1*q,(-45 if side else sign*42)*q if not ring else (-23 if side else sign*22)*q);p[id+'Fist']=(0,0,8*sign*q);p[id+'Pad']=(0,-.35*q,6*sign*q)
 elif m in ('slam','ring'):
  ring=m=='ring';p['pelvis']=(0,.65*q,0);p['chest']=(0,1.1*q,7*q if side else 0);p['head']=(0,.5*q,6*q);p['core']=(0,.5*q,1*q)
  for id in ('L','R'):
   sign=1 if id=='R'else-1;p[id+'Upper']=(0,.3*q,(-8 if side else sign*9)*q if not ring else (-41 if side else sign*72)*q);p[id+'Fore']=(0,.1*q,(13 if side else sign*11)*q if not ring else(-10 if side else sign*18)*q);p[id+'Fist']=(0,.25*q,5*sign*q);p[id+'Fragment']=(0,.2*q,5*sign*q);p[id+'Pad']=(0,.2*q,8*sign*q)
 elif m=='return':
  p['pelvis']=(0,.45*q,0);p['chest']=(0,.6*q,2*q);p['head']=(0,.25*q,-4*q);p['core']=(0,.17*q,0)
  for id in('L','R'):p[id+'Upper']=(0,0,5*q);p[id+'Fore']=(0,0,-9*q);p[id+'Fist']=(0,0,5*q)
 elif m=='hurt':
  p['chest']=(-.6*q if side else 0,.45*q,-9*q);p['head']=(0,-.55*q,12*q);p['core']=(0,.45*q,5*q)
  for id in('L','R'):
   s=1 if id=='R'else -1;p[id+'Pad']=(0,0,10*s*q);p[id+'Fragment']=(.65*s*q,.25*q,17*s*q);p[id+'Upper']=(0,0,14*s*q);p[id+'Fore']=(0,0,-9*s*q)
 elif m=='death':
  p['pelvis']=(0,5.0*q,3*q);p['chest']=(0,1.4*q,12*q);p['head']=(0,1.2*q,-13*q);p['core']=(0,1.3*q,8*q);p['back']=(0,1.4*q,7*q)
  for id in('L','R'):
   s=1 if id=='R'else -1;p[id+'Upper']=(1.3*s*q,1.6*q,27*s*q);p[id+'Fore']=(.7*s*q,1.2*q,31*s*q);p[id+'Fist']=(.7*s*q,1.2*q,20*s*q);p[id+'Pad']=(.5*s*q,1.0*q,17*s*q);p[id+'Fragment']=(1.3*s*q,1.5*q,21*s*q);p[id+'Thigh']=(.4*s*q,.55*q,20*s*q);p[id+'Boot']=(.55*s*q,-.45*q,-16*s*q)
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
for n,fps in [('idle',16),('walk',23)]:clip(n,16,fps,True,[(f,t(n,2*math.pi*f/15))for f in(0,4,8,12,15)])
for n,m in [('windup','slam_ready'),('ring_windup','ring_ready')]:clip(n,17,16/1.0,False,[(f,t(m,q))for f,q in[(0,0),(4,.22),(8,.48),(12,.78),(16,1)]])
for n,ready,hit in [('attack','slam_ready','slam'),('ring_attack','ring_ready','ring')]:clip(n,17,40,False,[(0,t(ready,1)),(4,t(hit,.28)),(8,t(hit,.65)),(11,t(hit,.92)),(12,t(hit,1)),(14,t('return',.55)),(16,t('return',0))])
clip('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.22),(16,0)]])
clip('death',17,21,False,[(f,t('death',q))for f,q in[(0,0),(4,.26),(8,.55),(12,.82),(16,1)]])
clip('stone_recover',23,16,False,[(f,t('return',q))for f,q in[(0,1),(6,.8),(12,.5),(18,.2),(22,0)]])
(root/'creature.json').write_text(json.dumps({'version':1,'density':4,'parts':parts,'views':views,'clips':clips},indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'original stone textures, fixed root, two author variants reflect native radius rule, no duplicate ring effects','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 known=set()
 for b in rows:assert b['id']not in known and(b['parent']in known or b['id']=='root');known.add(b['id'])
 assert all(k['bone']in known and k['bone']!='root'for c in clips for k in c['keys']if k.get('view')in[None,v])
print('stone guardian candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
