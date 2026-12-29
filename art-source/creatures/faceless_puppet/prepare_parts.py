"""Original faceless marionette material and authored imitation/false-vs-true poses."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['mask','bar','collar','chest','waist','upper','lower','fist','palm','thigh','shin','foot','cordL','cordR','mantle','strings','pin']
boxes={
'down':[(98,30,262,279),(388,31,701,278),(802,86,1014,258),(1146,25,1395,287),(38,330,327,536),(459,350,652,527),(787,366,1024,519),(1164,363,1358,497),(69,586,290,788),(480,574,598,800),(865,578,945,794),(1156,584,1350,776),(99,839,221,1050),(383,839,463,1051),(576,855,845,1045),(939,830,1051,1049),(1227,889,1374,999)],
'right':[(147,27,254,276),(422,17,607,276),(801,82,975,252),(1178,14,1335,288),(75,324,300,542),(432,350,656,517),(773,364,1015,515),(1148,356,1352,494),(60,580,305,775),(479,576,594,797),(798,579,1004,726),(798,710,1004,798),(1188,566,1311,795),(148,829,251,1054),(392,844,694,1053),(859,828,953,1055),(1180,880,1347,1004)],
'up':[(95,27,264,282),(378,24,708,283),(798,82,1021,265),(1145,25,1392,285),(37,328,320,545),(460,349,652,525),(788,361,1021,518),(1163,358,1352,504),(90,566,302,791),(484,563,613,804),(858,565,946,799),(1152,580,1331,771),(95,835,212,1054),(383,835,466,1054),(571,852,848,1054),(940,826,1056,1054),(1218,889,1375,1007)]}
spec=[(6.4,9.5,.5,.83),(13.4,10.5,.5,.22),(7.3,4.1,.5,.48),(8.7,10.6,.5,.78),(8.2,5.8,.5,.35),(3.4,6.3,.52,.11),(3.0,5.9,.52,.13),(2.8,2.9,.49,.31),(3.6,4.0,.48,.26),(3.2,6.5,.5,.12),(2.6,5.3,.51,.12),(3.2,3.6,.45,.18),(4.0,8.6,.60,.86),(4.0,8.6,.38,.86),(8.6,4.8,.5,.35),(5.5,8.0,.5,.13),(2.4,2.2,.5,.5)]
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,s in zip(names,boxes[v],spec):
  x0,y0,x1,y1=bb;rect=(max(0,x0-4),max(0,y0-4),min(im.width,x1+4),min(im.height,y1+4));raw=im.crop(rect)
  # Segments drawn diagonally in their source sheet are rotated into native
  # longitudinal limb axes, not redrawn.
  if n in ('upper','lower'):
   raw=raw.rotate(40,Image.Resampling.BICUBIC,expand=True)
   alpha=raw.getchannel('A');bb2=alpha.point(lambda z:255 if z>=50 else 0).getbbox()
   if bb2:raw=raw.crop(bb2)
  raw.putalpha(raw.getchannel('A').point(lambda z:0 if z<=14 else round((z-14)*255/241)));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=s
  if v=='right'and n in ('mask','chest','waist'):w*=.78
  if v=='right'and n=='bar':w*=.70
  if v=='right'and n=='foot':w=4.0
  for far in (False,True)if v=='right'and n in('upper','lower','palm','thigh','shin','foot','cordL')else(False,):
   scale=.84 if far else 1;ww,hh=round(w*D*scale),round(h*D*scale);pic=Image.new('RGBA',(ww+4,hh+4));r,g,b,a=raw.resize((ww,hh),Image.Resampling.LANCZOS).split();gamma=.93 if far else .83;lut=[round(255*(x/255)**gamma)for x in range(256)];factor=.83 if n in('cordL','cordR','strings')else 1;a=a.point(lambda z:round(z*factor));pic.alpha_composite(Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a)),(2,2));key=v+'_'+n+('_far'if far else '');pack[key]=(pic,round(2+ww*px,2),round(2+hh*py,2));prov[key]={'source':str(f.relative_to(root)),'crop':rect,'pivot':[round(2+ww*px,2),round(2+hh*py,2)],'gamma':gamma,'opacity':factor,'sourceRotation':40 if n in('upper','lower')else 0}
a=Image.open(pieces/'down-waist.png').convert('RGBA').getchannel('A');a=a.crop(a.getbbox()).resize((52,7),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.6)).point(lambda z:round(z*.18));sh=Image.new('RGBA',(56,11));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'original waist silhouette static ground projection','pivot':[28,5.5]}
cell=64;cols=8;atlas=Image.new('RGBA',(cell*cols,cell*((len(pack)+cols-1)//cols)+15));parts={}
for i,(n,(pic,x,y))in enumerate(pack.items()):
 assert max(pic.size)<=cell,(n,pic.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(pic,(xx,yy));parts[n]={'x':xx,'y':yy,'width':pic.width,'height':pic.height,'pivotX':x,'pivotY':y}
yy=atlas.height-15;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':56,'height':11,'pivotX':28,'pivotY':5.5};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[];side=v=='right';down=v=='down'
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow'else v+'_'+part
  rows.append(d)
 N('root',None,z=-30,part='shadow');N('pelvis','root',0,-14.2,2,'waist');N('chest','pelvis',0,-1.3,4,'chest');N('collar','chest',0,-7.5,8,'collar');N('mask','collar',0,-.5,10,'mask')
 N('bar','chest',0,-19.1,11,'bar');N('strings','bar',0,3.8,0,'strings');N('mantle','chest',0,-4.9,3 if down else 7,'mantle')
 for id,x,z,far,flip in [('L',-2.2 if not side else -1.0,1,side,not side),('R',2.2 if not side else 1.4,3,False,False)]:
  ext='_far'if far else'';N(id+'Thigh','pelvis',x,1.4,z,'thigh'+ext,angle=4 if flip else -4,flip=flip);N(id+'Shin',id+'Thigh',0,5.5,z+.1,'shin'+ext,flip=flip);N(id+'Foot',id+'Shin',0,4.7,z+.2,'foot'+ext,flip=flip)
 for id,x,z,far,flip in [('L',-3.7 if not side else -.9,2 if side else 6,side,not side),('R',3.7 if not side else 1.6,7,False,False)]:
  ext='_far'if far else'';N(id+'Upper','chest',x,-6.1,z,'upper'+ext,-8 if flip else 8,flip=flip);N(id+'Lower',id+'Upper',0,5.15,z+.1,'lower'+ext,angle=-4 if flip else 4,flip=flip);N(id+'Hand',id+'Lower',0,4.7,z+1,'palm'+ext,flip=flip);N(id+'Cord',id+'Hand',0,-.8,z-.1,('cordL_far' if far else 'cord'+id),-8 if flip else 8);N(id+'Pin',id+'Lower',0,1.4,z+.15,'pin')
 return rows
views={v:view(v)for v in boxes};ids=[x['id']for x in views['right']if x['id']!='root'];clips=[]
def pose(v,m,q):
 p={x:(0,0,0)for x in ids};side=v=='right';down=v=='down'
 if m in('idle','walk'):
  s=math.sin(q);p['pelvis']=(0,-.45*s,0);p['chest']=(0,.2*s,2*s if side else 0);p['mask']=(0,.15*s,-3*s);p['bar']=(0,-.6*s,3*s);p['strings']=(0,0,-5*s);p['mantle']=(0,0,6*math.sin(q-.6))
  if m=='walk':
   for id,t in [('L',q),('R',q+math.pi)]:
    x=math.sin(t);lift=max(0,math.cos(t));p[id+'Thigh']=(0,-.8*lift,17*x if side else 5*x);p[id+'Shin']=(0,-.55*lift,-15*lift-6*x);p[id+'Foot']=(0,0,8*x);p[id+'Upper']=(0,-.35*lift,-12*x);p[id+'Lower']=(0,0,9*x);p[id+'Hand']=(0,-.2*lift,6*x);p[id+'Cord']=(0,0,15*math.sin(t-.6))
 elif m in('observe','copy_ready'):
  p['mask']=(.25*q if side else 0,-.2*q,9*q if m=='observe'else-6*q);p['bar']=(0,-.4*q,7*q);p['mantle']=(0,0,-5*q)
  for id in('L','R'):
   s=1 if id=='R'else-1;p[id+'Upper']=(0,-.3*q,-35*s*q if m=='observe'else(-47 if side else 28*s)*q);p[id+'Lower']=(0,0,-26*s*q if m=='observe'else(-38 if side else 30*s)*q);p[id+'Cord']=(0,-.4*q,12*s*q)
 elif m=='copy_swing':
  p['chest']=(.45*q if side else 0,.25*q,8*q if side else -5*q);p['mask']=(0,.1*q,7*q);p['bar']=(0,.3*q,-10*q);p['mantle']=(0,0,10*q)
  for id in('L','R'):
   s=1 if id=='R'else -1;p[id+'Upper']=(0,0,((-65 if id=='R'else-24)if side else 35*s)*q);p[id+'Lower']=(0,-.1*q,(-25 if side else 19*s)*q);p[id+'Hand']=(0,0,8*s*q);p[id+'Cord']=(0,.3*q,-18*s*q)
 elif m=='true_pause':
  p['pelvis']=(0,.35*q,0);p['mask']=(0,0,-2*q);p['bar']=(0,-.15*q,1*q);p['strings']=(0,0,-2*q);p['LCord']=(0,0,2*q);p['RCord']=(0,0,-2*q)
 elif m=='false_slack':
  p['chest']=(0,.8*q,-11*q);p['mask']=(0,1.1*q,24*q);p['bar']=(0,-1.7*q,28*q);p['strings']=(0,1.25*q,24*q);p['mantle']=(0,1.0*q,14*q)
  for id in('L','R'):
   s=1 if id=='R'else -1;p[id+'Upper']=(0,.6*q,29*s*q);p[id+'Lower']=(0,.7*q,35*s*q);p[id+'Hand']=(0,.55*q,15*s*q);p[id+'Cord']=(1.1*s*q,1.2*q,36*s*q)
 elif m=='hurt':
  p['chest']=(-.5*q if side else 0,.6*q,-8*q);p['mask']=(0,-.35*q,12*q);p['bar']=(0,-.3*q,13*q);p['strings']=(0,0,16*q);p['mantle']=(0,0,-8*q);p['LCord']=(0,.5*q,19*q);p['RCord']=(0,.5*q,-20*q)
  for id in('L','R'):p[id+'Upper']=(0,0,11*q);p[id+'Lower']=(0,0,-13*q)
 elif m=='death':
  p['pelvis']=(0,5.2*q,8*q);p['chest']=(0,1.1*q,-14*q);p['mask']=(0,1.4*q,23*q);p['bar']=(0,-1.4*q,38*q);p['strings']=(0,2*q,35*q);p['mantle']=(0,1.2*q,23*q)
  for id in('L','R'):
   s=1 if id=='R'else-1;p[id+'Upper']=(0,1*q,36*s*q);p[id+'Lower']=(0,1.1*q,26*s*q);p[id+'Cord']=(.9*s*q,2*q,43*s*q);p[id+'Thigh']=(0,.5*q,31*s*q);p[id+'Shin']=(0,-1*q,-23*s*q);p[id+'Foot']=(0,0,12*s*q)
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
for n,fps in [('idle',20),('walk',28)]:clip(n,16,fps,True,[(f,t(n,2*math.pi*f/15))for f in(0,4,8,12,15)])
# Optional author timing remains provisional while actual encounter/imitations
# are awaiting integration. No fake target clone, hit, or damage.
clip('windup',17,24,False,[(f,t('copy_ready',q))for f,q in[(0,0),(4,.25),(8,.55),(12,.82),(16,1)]])
clip('attack',17,40,False,[(0,t('copy_ready',1)),(4,t('copy_swing',.34)),(8,t('copy_swing',.67)),(12,t('copy_swing',1)),(16,t('copy_swing',0))])
clip('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.22),(16,0)]])
clip('death',17,21,False,[(f,t('death',q))for f,q in[(0,0),(4,.25),(8,.56),(12,.83),(16,1)]])
for n,m in [('observe','observe'),('copy_prepare','copy_ready'),('copy_strike','copy_swing'),('true_pause','true_pause'),('false_dissolve','false_slack')]:
 clip(n,17,28,False,[(f,t(m,q))for f,q in[(0,0),(4,.45),(8,1),(12,.62),(16,0)]])
(root/'creature.json').write_text(json.dumps({'version':1,'density':4,'parts':parts,'views':views,'clips':clips},indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'three original porcelain/wood/cloth sheets, real wrist cords, true/false posture author-only','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 known=set()
 for b in rows:assert b['id']not in known and(b['parent']in known or b['id']=='root');known.add(b['id'])
 assert all(k['bone']in known and k['bone']!='root'for c in clips for k in c['keys']if k.get('view')in[None,v])
print('faceless puppet candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
