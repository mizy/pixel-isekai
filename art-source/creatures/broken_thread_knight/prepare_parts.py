"""Original Broken Thread Knight rig, split real blade/hilt and three cloth layers."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','collar','chest','waist','upperArm','forearm','fist','palm','thigh','boot','hilt','blade','capeTop','capeMid','capeTail','pauldron']
boxes={
'down':[(125,5,257,271),(398,83,693,261),(799,10,1010,272),(1122,20,1402,273),(99,282,276,534),(484,288,612,534),(789,322,994,519),(1129,309,1407,516),(117,547,255,810),(469,545,589,810),(781,552,1031,805),(1245,545,1301,809),(9,833,356,1059),(378,825,714,1079),(736,826,1076,1077),(1095,880,1250,998)],
'right':[(129,7,267,273),(404,84,650,257),(810,13,987,265),(1129,26,1369,273),(122,288,271,530),(491,293,600,530),(794,323,993,514),(1139,310,1397,514),(117,548,263,811),(474,545,588,810),(783,550,1025,806),(1242,545,1305,810),(13,837,346,1058),(379,826,711,1073),(748,827,1076,1073),(1175,875,1358,1001)],
'up':[(156,56,248,260),(455,122,634,251),(831,74,963,262),(1163,96,1334,261),(147,324,256,505),(511,330,582,500),(839,345,941,491),(1169,338,1311,492),(155,573,250,759),(513,572,575,758),(815,570,979,758),(1225,562,1277,764),(99,857,302,1002),(465,850,645,1009),(800,851,990,1008),(1178,881,1317,965)]}
spec=[(5.3,10.0,.5,.82),(8.0,4.1,.5,.43),(9.8,10.7,.5,.83),(9.8,6.5,.5,.35),(4.1,6.1,.5,.16),(3.4,5.8,.5,.13),(3.0,3.4,.51,.38),(3.6,3.9,.5,.25),(4.2,6.1,.5,.16),(3.6,6.2,.49,.14),(5.0,6.1,.5,.81),(2.7,13.2,.5,.95),(11.0,6.4,.5,.32),(11.4,9.6,.5,.18),(9.6,7.8,.2,.17),(4.7,3.1,.5,.40)]
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,s in zip(names,boxes[v],spec):
  x0,y0,x1,y1=bb;pad=3 if n in ('head','upperArm','forearm','thigh','boot')else 5;rect=(max(0,x0-pad),max(0,y0-pad),min(im.width,x1+pad),min(im.height,y1+pad));raw=im.crop(rect);raw.putalpha(raw.getchannel('A').point(lambda z:0 if z<=14 else round((z-14)*255/241)));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=s
  if v=='right' and n in('chest','waist','collar'):w*=.77
  if v=='right' and n=='boot':w=4.3;px=.40
  if v=='right' and n=='capeTop':px=.66
  if v=='right' and n=='capeMid':px=.78
  if v=='right' and n=='capeTail':px=.86
  for far in (False,True)if v=='right'and n in('upperArm','forearm','palm','thigh','boot','pauldron')else(False,):
   scale=.85 if far else 1;ww,hh=round(w*D*scale),round(h*D*scale);pic=Image.new('RGBA',(ww+4,hh+4));r,g,b,a=raw.resize((ww,hh),Image.Resampling.LANCZOS).split();gamma=.75 if far else (.67 if n.startswith('cape') else .58);lut=[round(255*(x/255)**gamma)for x in range(256)];pic.alpha_composite(Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a)),(2,2));key=v+'_'+n+('_far'if far else '');pack[key]=(pic,round(2+ww*px,2),round(2+hh*py,2));prov[key]={'source':str(f.relative_to(root)),'crop':rect,'pivot':[round(2+ww*px,2),round(2+hh*py,2)],'gamma':gamma}
# Retain the other full front-mirrored pauldron from the original, even though
# canonical left/right uses one independently authored part in the rig.
im=Image.open(src/'down-atlas.png').convert('RGBA');im.crop((1274,875,1443,1004)).save(pieces/'down-other-pauldron.png',optimize=True)
legacy=Path(sys.argv[1])if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/broken_thread_knight.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((60,8),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.6)).point(lambda z:round(z*.24));sh=Image.new('RGBA',(64,12));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'native knight old first frame static root silhouette','pivot':[32,6]}
cell=64;cols=8;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+15));parts={}
for i,(n,(pic,x,y))in enumerate(pack.items()):
 assert max(pic.size)<=cell,(n,pic.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(pic,(xx,yy));parts[n]={'x':xx,'y':yy,'width':pic.width,'height':pic.height,'pivotX':x,'pivotY':y}
yy=atlas.height-15;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':64,'height':12,'pivotX':32,'pivotY':6};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[];down=v=='down';side=v=='right'
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow'else v+'_'+part
  rows.append(d)
 N('root',None,z=-30,part='shadow');N('pelvis','root',0,-11.9,2,'waist');N('chest','pelvis',0,-1.2,4,'chest')
 N('capeTop','chest',-1.5 if side else 0,-8.2,3 if down else 5 if side else 7,'capeTop',-4 if side else 0)
 N('capeMid','capeTop',-1.9 if side else 0,3.8,1 if down or side else 7,'capeMid',14 if side else 0)
 N('capeTail','capeMid',-1.7 if side else 0,7.1,0 if down or side else 7,'capeTail',9 if side else 0)
 N('collar','chest',0,-8.6,8,'collar');N('head','collar',0,-.4,11,'head')
 for id,x,z,far,flip in [('L',-2.1 if not side else -1.0,1,side,not side),('R',2.1 if not side else 1.4,3,False,False)]:
  ext='_far'if far else '';N(id+'Thigh','pelvis',x,1.9,z,'thigh'+ext,angle=3 if flip else -3,flip=flip);N(id+'Boot',id+'Thigh',0,4.8,z+.1,'boot'+ext,flip=flip)
 for id,x,z,far,grip,flip in [('L',-4.0 if not side else -.9,-5 if side else 5,side,False,not side),('R',4.0 if not side else 1.9,8,False,True,False)]:
  ext='_far'if far else '';N(id+'Upper','chest',x,-7.3,z,'upperArm'+ext,angle=-7 if flip else 7,flip=flip);N(id+'Fore',id+'Upper',0,4.8,z+.1,'forearm'+ext,angle=-4 if flip else 5,flip=flip);N(id+'Hand',id+'Fore',0,4.7,z+1.5,'fist'if grip else 'palm'+ext,flip=flip)
  N(id+'Pad',id+'Upper',0,.4,z+2,'pauldron'+ext,flip=flip)
 N('hilt','RHand',0,.05,9 if down or side else 4,'hilt',142 if side else 170 if down else -150)
 N('blade','hilt',0,-4.45,8.9 if down or side else 3.9,'blade')
 return rows
views={v:view(v)for v in boxes};ids=[x['id']for x in views['right']if x['id']!='root'];clips=[]
def orient(v,p,target):
 # Set the actual held hilt orientation relative to the three authored arm joints
 # and chest. The real 108-unit lane VFX/damage is owned by the game, not redrawn.
 byid={b['id']:b for b in views[v]};chain=['pelvis','chest','RUpper','RFore','RHand','hilt'];cur=sum(byid[k]['angle']+p[k][2]for k in chain)
 x,y,a=p['hilt'];p['hilt']=(x,y,a+target-cur);return p
def pose(v,m,q):
 p={x:(0,0,0)for x in ids};side=v=='right';down=v=='down'
 if m in ('idle','walk'):
  s=math.sin(q);p['chest']=(0,.23*s,3*s if side else 1.4*s);p['head']=(0,.18*s,-2*s);p['capeTop']=(0,0,2*math.sin(q-.3));p['capeMid']=(0,0,7*math.sin(q-.7));p['capeTail']=(0,.22*math.sin(q-.9),12*math.sin(q-1.1));p['RFore']=(0,0,4*s)
  if m=='walk':
   p['pelvis']=(0,-.36*abs(s),0)
   for id,t in [('L',q),('R',q+math.pi)]:
    a=math.sin(t);lift=max(0,math.cos(t));p[id+'Thigh']=(0,-.45*lift,12*a if side else 5*a);p[id+'Boot']=(0,-.25*lift,-13*a if side else -4*a);p[id+'Upper']=(0,0,-8*a if side else -4*a);p[id+'Fore']=(0,0,6*a)
 elif m=='guard':
  p['chest']=(0,-.25*q,-5*q if side else 1*q);p['head']=(0,-.15*q,-4*q);p['RUpper']=(0,0,(-28 if side else -22 if down else 21)*q);p['RFore']=(0,0,(-40 if side else -35 if down else 31)*q);p['LUpper']=(0,0,-18*q);p['LFore']=(0,0,-22*q);p['capeTop']=(0,0,-6*q);p['capeMid']=(0,0,-9*q);p['capeTail']=(0,0,-13*q)
  target=(142 if side else 170 if down else -150)*(1-q)+(42 if side else 132 if down else -34)*q;orient(v,p,target)
 elif m=='thrust':
  p['pelvis']=(0,.25*q,0);p['chest']=(.55*q if side else 0,.15*q,6*q if side else 0);p['RUpper']=(.25*q if side else 0,-.2*q,(-97 if side else -7 if down else -152)*q);p['RFore']=(0,-.15*q,(-5 if side else -4 if down else -18)*q);p['RHand']=(0,0,3*q);p['LUpper']=(0,0,-16*q);p['LFore']=(0,0,-12*q);p['head']=(0,.2*q,3*q);p['capeTop']=(0,0,6*q);p['capeMid']=(0,0,15*q);p['capeTail']=(0,0,22*q)
  target=(42 if side else 132 if down else -34)*(1-q)+(90 if side else 180 if down else 0)*q;orient(v,p,target)
 elif m=='withdraw':
  p['chest']=(0,.52*q,4*q);p['RUpper']=(0,0,-12*q);p['RFore']=(0,0,-14*q);p['head']=(0,.35*q,-5*q);p['capeTop']=(0,0,4*q);p['capeMid']=(0,0,-8*q);p['capeTail']=(0,0,-12*q)
 elif m=='parried':
  p['pelvis']=(0,.65*q,-2*q);p['chest']=(-.7*q if side else 0,.4*q,-13*q);p['head']=(0,-.45*q,14*q);p['RUpper']=(0,0,19*q);p['RFore']=(0,0,31*q);p['hilt']=(0,0,-37*q);p['LUpper']=(0,0,-27*q);p['LFore']=(0,0,-22*q);p['capeTop']=(0,0,9*q);p['capeMid']=(0,0,17*q);p['capeTail']=(0,0,29*q)
 elif m=='hurt':
  p['chest']=(-.4*q if side else 0,.4*q,-8*q);p['head']=(0,-.3*q,8*q);p['RFore']=(0,0,13*q);p['LUpper']=(0,0,-13*q);p['capeTop']=(0,0,8*q);p['capeMid']=(0,0,12*q);p['capeTail']=(0,0,21*q)
 elif m=='death':
  p['pelvis']=(0,5.4*q,6*q);p['chest']=(0,1.0*q,-12*q);p['head']=(0,1.0*q,14*q);p['RUpper']=(0,0,-13*q);p['RFore']=(0,0,-21*q);p['RHand']=(0,0,2*q);p['LThigh']=(0,0,-41*q);p['RThigh']=(0,0,29*q);p['LBoot']=(0,-1.3*q,38*q);p['RBoot']=(0,-1.1*q,-23*q);p['capeTop']=(0,0,4*q);p['capeMid']=(0,.8*q,21*q);p['capeTail']=(0,1.0*q,25*q);orient(v,p,180 if down or side else -180)
 return p
def t(m,q):return {v:pose(v,m,q)for v in views}
def clip(name,frames,fps,loop,poses):
 keys=[]
 for bone in ids:
  tr={v:[(f,tuple(round(z,3)for z in p[v][bone]))for f,p in poses]for v in views}
  # Angle values author-unwrapped, avoiding linear interpolation through 360.
  for v,track in tr.items():
   prev=track[0][1][2];out=[]
   for f,(x,y,a) in track:
    while a-prev>180:a-=360
    while a-prev<-180:a+=360
    out.append((f,(x,y,a)));prev=a
   tr[v]=out
  shared=len({tuple(a)for a in tr.values()})==1
  for v,track in({'*':next(iter(tr.values()))}if shared else tr).items():
   if all(x==y==z==0 for _,(x,y,z)in track):continue
   for f,(x,y,a)in track:
    k={'bone':bone,'frame':f,'x':x,'y':y,'angle':a}
    if v!='*':k['view']=v
    keys.append(k)
 assert keys;clips.append({'id':name,'frames':frames,'fps':fps,'loop':loop,'keys':keys})
for name,fps in [('idle',20),('walk',24)]:clip(name,16,fps,True,[(f,t(name,2*math.pi*f/15))for f in(0,4,8,12,15)])
clip('windup',17,16/.65,False,[(f,t('guard',q))for f,q in[(0,0),(4,.24),(8,.53),(12,.8),(16,1)]])
clip('attack',17,40,False,[(0,t('guard',1)),(4,t('thrust',.25)),(8,t('thrust',.62)),(11,t('thrust',.92)),(12,t('thrust',1)),(14,t('withdraw',.65)),(16,t('withdraw',0))])
clip('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.22),(16,0)]])
clip('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.25),(8,.56),(12,.84),(16,1)]])
# Public native clock supports thrustResult='miss' and 'parried' in recovery.
clip('miss',21,16,False,[(0,t('withdraw',.85)),(4,t('withdraw',1)),(10,t('withdraw',.6)),(16,t('withdraw',.25)),(20,t('withdraw',0))])
clip('parried',25,16,False,[(0,t('parried',1)),(4,t('parried',.85)),(8,t('parried',.62)),(16,t('parried',.27)),(24,t('parried',0))])
clip('front_guard',17,32,False,[(f,t('guard',q))for f,q in[(0,0),(4,.7),(8,1),(12,.55),(16,0)]])
clip('rear_hit',17,32,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,.5),(12,.25),(16,0)]])
(root/'creature.json').write_text(json.dumps({'version':1,'density':4,'parts':parts,'views':views,'clips':clips},indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'original three reference-separated knight sheets, real attached hilt/blade, three sewn cape textures, 0.65 windup and real attack f12, no generated lane effects','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 known=set()
 for b in rows:assert b['id']not in known and(b['parent']in known or b['id']=='root');known.add(b['id'])
 assert all(k['bone']in known and k['bone']!='root'for c in clips for k in c['keys'] if k.get('view')in[None,v])
 assert next(b for b in rows if b['id']=='hilt')['parent']=='RHand';assert next(b for b in rows if b['id']=='blade')['parent']=='hilt'
print('knight source candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
