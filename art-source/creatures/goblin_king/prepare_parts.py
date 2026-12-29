"""Original independently painted royal goblin king. Two grip anchors on a split hammer transform;
author-time arm keys use existing ordinary FK, no runtime renderer modification."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','ear','crown','chest','waist','upperArm','forearm','fist','palm','thigh','boot','shaft','hammerHead','pad','mantle','medallion']
boxes={
'down':[(72,21,318,263),(431,32,633,241),(705,19,1023,218),(1097,17,1403,270),(36,285,374,548),(443,288,705,517),(794,301,1027,521),(1147,303,1370,506),(54,567,336,790),(415,547,640,804),(829,548,1026,803),(1239,521,1291,816),(29,832,376,1061),(452,856,657,1042),(673,827,1109,1076),(1167,829,1377,1062)],
'right':[(64,22,340,263),(445,39,616,241),(726,14,1032,219),(1147,13,1370,263),(74,289,303,545),(426,284,674,515),(800,298,1002,524),(1150,303,1375,509),(65,563,307,788),(426,550,647,808),(809,552,1020,799),(1241,527,1292,811),(44,835,366,1059),(443,860,645,1037),(672,833,1076,1073),(1172,825,1383,1061)],
'up':[(74,11,320,258),(425,20,628,245),(701,10,1033,218),(1098,11,1411,265),(34,278,379,549),(438,281,704,518),(820,280,1014,530),(1145,291,1371,514),(50,556,337,796),(412,542,646,807),(816,544,977,804),(1230,521,1288,822),(29,827,381,1071),(438,853,661,1048),(659,824,1115,1077),(1161,828,1380,1063)]}
spec=[(10.0,9.4,.5,.76),(4.9,4.2,.17,.75),(11.1,6.5,.5,.80),(13.0,11.5,.5,.83),(12.1,6.0,.5,.35),(5.2,7.0,.52,.17),(4.6,6.6,.5,.13),(3.9,4,.5,.44),(4.1,4.5,.5,.37),(4.7,5.2,.51,.16),(4.1,4.6,.44,.12),(2.6,18.2,.5,.80),(11.7,7.8,.5,.92),(5.8,4.8,.5,.38),(11.0,6.5,.5,.23),(3.9,4.5,.5,.5)]
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,s in zip(names,boxes[v],spec):
  x0,y0,x1,y1=bb;pad=2 if n in ('head','upperArm','forearm','thigh','boot','chest','waist','crown')else 4;rect=(max(0,x0-pad),max(0,y0-pad),min(im.width,x1+pad),min(im.height,y1+pad));raw=im.crop(rect)
  original=f'{v}-atlas.png';rotation=0
  raw.putalpha(raw.getchannel('A').point(lambda z:0 if z<=15 else round((z-15)*255/240)));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=s
  if v=='right'and n=='chest':w=10.6
  if v=='right'and n=='waist':w=10.5
  if v=='right'and n=='boot':w=4.7
  # Weapon grip center: authored along the long shaft, not its silhouette center.
  for far in (False,True)if v=='right'and n in ('upperArm','forearm','fist','thigh','boot','ear','pad')else(False,):
   scale=.87 if far and n not in('upperArm','forearm','fist')else 1;ww,hh=round(w*D*scale),round(h*D*scale);pic=Image.new('RGBA',(ww+4,hh+4));r,g,b,a=raw.resize((ww,hh),Image.Resampling.LANCZOS).split();gamma=.93 if far else .80;lut=[round(255*(x/255)**gamma)for x in range(256)];pic.alpha_composite(Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a)),(2,2));key=v+'_'+n+('_far'if far else '');pack[key]=(pic,round(2+ww*px,2),round(2+hh*py,2));prov[key]={'source':str(f.relative_to(root)),'original':original,'crop':rect,'sourceRotation':rotation,'pivot':[round(2+ww*px,2),round(2+hh*py,2)],'gamma':gamma}
legacy=Path(sys.argv[1])if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/goblin.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((72,10),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(2)).point(lambda z:round(z*.24));sh=Image.new('RGBA',(76,14));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'legacy static root projection','pivot':[38,7]}
cell=88;cols=7;atlas=Image.new('RGBA',(cell*cols,cell*((len(pack)+cols-1)//cols)+18));parts={}
for i,(n,(pic,x,y))in enumerate(pack.items()):
 assert max(pic.size)<=cell,(n,pic.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(pic,(xx,yy));parts[n]={'x':xx,'y':yy,'width':pic.width,'height':pic.height,'pivotX':x,'pivotY':y}
yy=atlas.height-18;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':76,'height':14,'pivotX':38,'pivotY':7};atlas.save(root/'parts.png',optimize=True)
shoulders={'down':{'L':(-5.1,-7.4),'R':(5.1,-7.4)},'right':{'L':(-1.6,-7.4),'R':(2.2,-7.5)},'up':{'L':(-5.1,-7.3),'R':(5.1,-7.3)}}
grips={'down':(1.1,-3.6,15),'right':(4.8,-3.6,30),'up':(-.8,-3.8,-15)}
L1=6.1;L2=5.6
# Grip points are fixed child joints on the actual mallet handle.
slots={'L':(0,-2.0),'R':(0,2.0)}
def view(v):
 rows=[];side=v=='right';down=v=='down'
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow'else v+'_'+part
  rows.append(d)
 N('root',None,z=-30,part='shadow');N('pelvis','root',0,-9.6,2,'waist');N('chest','pelvis',0,-1.3,4,'chest')
 N('mantle','chest',0,-7.4,3 if down else 5 if side else 8,'mantle')
 N('head','chest',.2 if side else 0,-9.4,11,'head')
 N('earL','head',-3.2 if not side else -1.6,-3.5,9,'ear_far'if side else'ear',-14,not side)
 N('earR','head',3.2 if not side else .3,-3.4,10,'ear',15 if not side else -24)
 N('crown','head',0,-6.1,12,'crown')
 N('medallion','chest',0,-4.4,8,'medallion'if down or side else None)
 for id,x,z,far,flip in [('L',-2.8 if not side else -1.3,1,side,not side),('R',2.8 if not side else 1.4,3,False,False)]:
  ext='_far'if far else '';N(id+'Thigh','pelvis',x,1.8,z,'thigh'+ext,angle=4 if flip else -4,flip=flip);N(id+'Boot',id+'Thigh',0,3.8,z+.1,'boot'+ext,flip=flip)
 for id in ('L','R'):
  far=side and id=='L';ext='_far'if far else '';z=-4 if far else 7
  N(id+'Upper','chest',*shoulders[v][id],z,'upperArm'+ext,flip=not side and id=='L');N(id+'Fore',id+'Upper',0,L1,z+.1,'forearm'+ext,flip=not side and id=='L');N(id+'Pad',id+'Upper',0,.6,z+2,'pad'+ext,flip=not side and id=='L')
 N('hammer','chest',*grips[v][:2],9 if down or side else 3,'shaft',grips[v][2]);N('hammerHead','hammer',0,-13.7,9.1 if down or side else 3.1,'hammerHead')
 N('LHand','hammer',*slots['L'],10 if down or side else 4,'fist_far'if side else 'fist',0,not side)
 N('RHand','hammer',*slots['R'],10.1 if down or side else 4.1,'fist')
 return rows
views={v:view(v)for v in boxes};ids=[x['id']for x in views['right']if x['id']!='root'];clips=[]
def rot(x,y,a):
 c=math.cos(a);s=math.sin(a);return (x*c-y*s,x*s+y*c)
def ang(x,y):return math.degrees(math.atan2(-x,y))
def arms(v,p):
 ox,oy,oa=grips[v];hx,hy,ha=p['hammer'];cx,cy,a=ox+hx,oy+hy,math.radians(oa+ha)
 # Both forearm endpoints are solved from actual fixed grip slots at author time.
 for id in ('L','R'):
  sx,sy=shoulders[v][id];sl=slots[id];hk=p[id+'Hand'];tx,ty=rot(sl[0]+hk[0],sl[1]+hk[1],a);tx+=cx;ty+=cy;dx,dy=tx-sx,ty-sy;dist=math.hypot(dx,dy)
  if dist>L1+L2-.02:
   # modest author-local extension only for long downstroke, never gameplay root
   l2=dist-L1+.03
   assert l2<=L2+1.3,(v,id,dist,p)
  else:l2=L2
  assert dist>abs(L1-l2)+.01,(v,id,dist)
  u=(dx/dist,dy/dist);along=(L1*L1-l2*l2+dist*dist)/(2*dist);b=math.sqrt(max(0,L1*L1-along*along))
  sign=1 if id=='L' else -1
  ex=sx+u[0]*along-u[1]*b*sign;ey=sy+u[1]*along+u[0]*b*sign;au=ang(ex-sx,ey-sy);af=ang(tx-ex,ty-ey)
  p[id+'Upper']=(0,0,au);p[id+'Fore']=(0,0,((af-au+180)%360)-180)
 return p
def pose(v,m,q):
 p={id:(0,0,0)for id in ids};side=v=='right';down=v=='down'
 if m in ('idle','walk'):
  s=math.sin(q);p['pelvis']=(0,-.42*abs(s)if m=='walk'else 0,0);p['chest']=(0,.3*s,4*s if side else 1.5*s);p['head']=(0,.2*s,-3*s);p['mantle']=(0,0,9*math.sin(q-.4));p['crown']=(0,0,3*math.sin(q-.8));p['hammer']=(.25*s,.3*s,5*s)
  if m=='walk':
   for id,k in [('L',q),('R',q+math.pi)]:
    x=math.sin(k);lift=max(0,math.cos(k));p[id+'Thigh']=(0,-.35*lift,10*x if side else 4*x);p[id+'Boot']=(0,-.25*lift,-11*lift-4*x if side else -4*x)
 elif m=='ready':
  p['chest']=(0,-.45*q,-7*q if side else 3*q);p['head']=(0,-.2*q,-6*q);p['hammer']=(-1.0*q,-2.6*q,-48*q if side else -37*q if down else 37*q);p['mantle']=(0,0,-11*q)
 elif m=='hit':
  p['chest']=(0,.5*q,7*q if side else -3*q);p['head']=(0,.3*q,6*q);p['hammer']=(.5*q,1.4*q,52*q if side else 54*q if down else -54*q);p['mantle']=(0,0,11*q)
 elif m=='slam_ready':
  p['chest']=(0,-.6*q,-6*q if side else 0);p['head']=(0,-.25*q,-8*q);p['hammer']=(-1.0*q,-5.8*q,-20*q if side else -12*q if down else 15*q);p['mantle']=(0,0,-4*q);p['mantle']=(0,0,-16*q)
 elif m=='slam_hit':
  p['chest']=(0,1.0*q,10*q if side else -4*q);p['head']=(0,.65*q,10*q);p['hammer']=(.2*q,2.0*q,84*q if side else 78*q if down else -78*q);p['mantle']=(0,0,19*q);p['mantle']=(0,.3*q,8*q)
 elif m=='charge_ready':
  p['chest']=(.4*q if side else 0,-.2*q,-15*q if side else 5*q);p['head']=(0,.35*q,10*q);p['hammer']=(-.5*q,-1.0*q,-30*q if side else -22*q);p['mantle']=(0,0,-14*q);p['crown']=(0,0,-6*q)
 elif m=='charge':
  p['pelvis']=(0,-.35*abs(q),0);p['chest']=(.55*abs(q)if side else 0,.45*abs(q),16*abs(q)if side else 5*abs(q));p['head']=(0,.55*abs(q),12*abs(q));p['hammer']=(.5*abs(q),.35*abs(q),22*abs(q));p['mantle']=(0,0,-24*q);p['crown']=(0,0,-7*q)
  for id,s in [('L',q),('R',-q)]:p[id+'Thigh']=(0,-.25*max(0,s),17*s if side else 7*s);p[id+'Boot']=(0,0,-12*s)
 elif m=='volley_draw':
  p['chest']=(0,-.35*q,-4*q if side else 0);p['head']=(0,-.3*q,-5*q);p['hammer']=(.4*q,-.8*q,-20*q if side else -17*q);p['medallion']=(0,-.2*q,5*q);p['mantle']=(0,0,-9*q);p['crown']=(0,.2*q,-6*q)
 elif m=='volley_release':
  p['chest']=(0,.25*q,6*q if side else 0);p['head']=(0,.1*q,7*q);p['hammer']=(.5*q,.25*q,16*q);p['medallion']=(0,.3*q,-5*q);p['mantle']=(0,0,18*q);p['crown']=(0,-.35*q,8*q)
 elif m=='roar':
  p['chest']=(0,-.65*q,-6*q if side else 0);p['head']=(0,-.55*q,-14*q);p['hammer']=(0,-1.2*q,-24*q);p['mantle']=(0,0,22*q);p['crown']=(0,-.55*q,-8*q);p['medallion']=(0,.2*q,7*q)
 elif m=='recover':
  p['chest']=(0,.5*q,3*q);p['head']=(0,.3*q,-3*q);p['hammer']=(0,1.0*q,18*q if side or down else -18*q);p['mantle']=(0,0,7*q)
 elif m=='hurt':
  p['pelvis']=(0,.65*q,-3*q);p['chest']=(0,.5*q,-12*q);p['head']=(0,-.4*q,13*q);p['hammer']=(0,.3*q,-16*q);p['mantle']=(0,0,15*q)
 elif m=='death':
  # Release both hands before the body slumps; author the offset in the
  # hammer's local space so the old fixed-grip hierarchy remains unchanged.
  drop=min(1,q/.30);fall=max(0,(q-.30)/.70);p['pelvis']=(0,4.8*fall,12*fall);p['chest']=(0,1.2*fall,12*fall);p['head']=(0,.8*fall,-17*fall)
  p['hammer']=(3.8*drop if side or down else -3.8*drop,3.1*drop,58*drop if side or down else -58*drop)
  ox,oy,oa=grips[v];hx,hy,ha=p['hammer'];cx,cy=ox+hx,oy+hy;rad=math.radians(oa+ha)
  for id in ('L','R'):
   gx,gy=rot(*slots[id],math.radians(oa));gx+=ox;gy+=oy
   sx,sy=shoulders[v][id];tx=gx+(sx-gx)*drop;ty=gy+(sy+6.9-gy)*drop;lx,ly=rot(tx-cx,ty-cy,-rad);sl=slots[id];p[id+'Hand']=(lx-sl[0],ly-sl[1],-ha)
  p['LThigh']=(0,0,-40*fall);p['RThigh']=(0,0,40*fall);p['LBoot']=(0,-1.0*fall,17*fall);p['RBoot']=(0,-1.0*fall,-17*fall)
 return arms(v,p)
def t(m,q):return {v:pose(v,m,q)for v in views}
def clip(name,frames,fps,loop,poses):
 keys=[]
 # Sample pose interpolation densely at integer frames. Re-solve arm angles from
 # the single mallet transform and both grip slots, leaving native FK unchanged.
 for bone in ids:
  tracks={}
  for v in views:
   data=[]
   for f in range(frames):
    lo=max((it for it in poses if it[0]<=f),key=lambda it:it[0]);hi=min((it for it in poses if it[0]>=f),key=lambda it:it[0]);q=(f-lo[0])/max(1,hi[0]-lo[0]);p={k:tuple(x+(y-x)*q for x,y in zip(lo[1][v][k],hi[1][v][k]))for k in ids};p=arms(v,p);data.append((f,tuple(round(z,3)for z in p[bone])))
   tracks[v]=data
  shared=len({tuple(x)for x in tracks.values()})==1
  for v,track in({'*':next(iter(tracks.values()))}if shared else tracks).items():
   if all(x==y==z==0 for _,(x,y,z)in track):continue
   for f,(x,y,a)in track:
    k={'bone':bone,'frame':f,'x':x,'y':y,'angle':a}
    if v!='*':k['view']=v
    keys.append(k)
 assert keys;clips.append({'id':name,'frames':frames,'fps':fps,'loop':loop,'keys':keys})
for name,fps in [('idle',20),('walk',24)]:clip(name,16,fps,True,[(f,t(name,2*math.pi*f/15))for f in(0,4,8,12,15)])
clip('windup',17,40,False,[(f,t('ready',q))for f,q in[(0,0),(4,.25),(8,.5),(12,.75),(16,1)]])
clip('attack',17,40,False,[(0,t('hit',1)),(4,t('hit',.7)),(8,t('recover',.6)),(12,t('recover',.3)),(16,t('recover',0))])
clip('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.22),(16,0)]])
clip('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.26),(8,.57),(12,.83),(16,1)]])
# Existing dungeon boss events own their distinct native timing. Current
# generic creaturePose does not yet expose bossMove/bossTelegraph/bossChargeT
# so these are preserved as author-only named variants until integration.
clip('slam_windup',17,16/.62,False,[(f,t('slam_ready',q))for f,q in[(0,0),(4,.25),(8,.51),(12,.8),(16,1)]])
clip('slam',17,40,False,[(0,t('slam_hit',1)),(4,t('slam_hit',.7)),(8,t('recover',.7)),(12,t('recover',.32)),(16,t('recover',0))])
clip('charge_windup',17,16/.45,False,[(f,t('charge_ready',q))for f,q in[(0,0),(4,.25),(8,.53),(12,.8),(16,1)]])
clip('charge',17,16/.42,False,[(0,t('charge',.6)),(4,t('charge',1)),(8,t('charge',-.8)),(12,t('charge',.8)),(16,t('charge',.3))])
clip('charge_stop',17,32,False,[(0,t('charge',.45)),(4,t('recover',1)),(8,t('recover',.65)),(12,t('recover',.3)),(16,t('recover',0))])
clip('volley_windup',17,32,False,[(f,t('volley_draw',q))for f,q in[(0,0),(4,.22),(8,.5),(12,.81),(16,1)]])
clip('volley_release',17,40,False,[(0,t('volley_release',1)),(4,t('volley_release',.8)),(8,t('recover',.65)),(12,t('recover',.27)),(16,t('recover',0))])
clip('summon',21,24,False,[(f,t('roar',q))for f,q in[(0,0),(4,.52),(8,.91),(12,1),(16,.45),(20,0)]])
clip('phase_roar',25,24,False,[(f,t('roar',q))for f,q in[(0,0),(5,.8),(10,1),(15,.75),(20,.35),(24,0)]])
clip('hammer_recover',17,28,False,[(f,t('recover',q))for f,q in[(0,1),(4,.85),(8,.53),(12,.23),(16,0)]])
(root/'creature.json').write_text(json.dumps({'version':1,'density':4,'parts':parts,'views':views,'clips':clips},indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'three independent royal goblin king atlases, split hammer shaft and head, two grips, native move timing preserved as distinct author candidate','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 known=set()
 for b in rows:assert b['id']not in known and(b['parent']in known or b['id']=='root');known.add(b['id'])
 assert all(k['bone']in known and k['bone']!='root'for c in clips for k in c['keys']if k.get('view')in[None,v])
 assert all(next(b for b in rows if b['id']==n)['parent']=='hammer'for n in ('LHand','RHand'))
print('goblin king candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
