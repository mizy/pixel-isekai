"""Original Moon Water Demon painted fins, three fabric/water layers, mirrored tide gesture."""
from PIL import Image,ImageFilter
from pathlib import Path
import json,math,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','crown','collar','chest','upper','lower','fist','palm','finL','finR','skirtTop','skirtMid','skirtTail','tailFin','clasp','ribbon']
boxes={
'down':[(13,12,360,271),(390,25,698,252),(753,60,1058,236),(1168,8,1366,271),(34,301,273,530),(643,292,877,535),(949,357,1052,479),(1149,336,1409,528),(17,552,239,799),(349,552,571,799),(611,559,996,781),(1047,554,1425,781),(9,804,400,1076),(426,806,671,1072),(748,878,938,1000),(959,802,1407,1070)],
'right':[(25,17,311,275),(402,27,621,261),(740,65,1044,249),(1162,7,1367,278),(58,298,321,535),(446,300,685,533),(852,354,965,479),(1121,335,1399,531),(37,550,281,798),(360,553,606,787),(641,557,1026,774),(1055,557,1421,776),(19,804,390,1075),(429,799,689,1073),(746,874,948,1010),(966,803,1408,1062)],
'up':[(15,11,359,272),(392,24,695,248),(754,58,1059,242),(1168,11,1370,272),(40,299,274,535),(643,292,879,534),(948,348,1050,480),(1146,331,1407,533),(23,551,241,793),(350,551,566,792),(610,558,999,779),(1044,553,1426,784),(11,804,400,1076),(422,807,674,1072),(748,878,936,1000),(950,810,1408,1072)]}
spec=[(10.4,8.9,.5,.72),(10.5,7.4,.5,.82),(9.3,4.6,.5,.44),(8.6,9.9,.5,.80),(5.4,6.0,.5,.15),(5.5,5.9,.5,.16),(2.6,3.0,.5,.37),(4.0,3.2,.23,.55),(9.4,10.6,.81,.24),(9.4,10.6,.19,.24),(13.2,8.1,.5,.18),(15.9,8.6,.5,.18),(13.9,9.3,.5,.18),(8.0,9.1,.5,.16),(3.6,2.7,.5,.28),(9.4,5.0,.15,.36)]
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,s in zip(names,boxes[v],spec):
  x0,y0,x1,y1=bb;rect=(max(0,x0-4),max(0,y0-4),min(im.width,x1+4),min(im.height,y1+4));raw=im.crop(rect);raw.putalpha(raw.getchannel('A').point(lambda z:0 if z<=18 else round((z-18)*255/237)));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=s
  if v=='right'and n in ('head','chest','collar'):w*=.83
  if v=='right'and n=='crown':w*=.78
  if v=='right'and n=='tailFin':px=.70
  for far in (False,True)if v=='right'and n in ('upper','lower','palm','fist','finR')else(False,):
   scale=.84 if far else 1;ww,hh=round(w*D*scale),round(h*D*scale);pic=Image.new('RGBA',(ww+4,hh+4));r,g,b,a=raw.resize((ww,hh),Image.Resampling.LANCZOS).split();factor=.74 if n in ('finL','finR','ribbon','tailFin')else .91 if n.startswith('skirt')else 1;gamma=.94 if far else .86;lut=[round(255*(x/255)**gamma)for x in range(256)];a=a.point(lambda z:round(z*factor));pic.alpha_composite(Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a)),(2,2));key=v+'_'+n+('_far'if far else '');pack[key]=(pic,round(2+ww*px,2),round(2+hh*py,2));prov[key]={'source':str(f.relative_to(root)),'crop':rect,'pivot':[round(2+ww*px,2),round(2+hh*py,2)],'opacity':factor,'gamma':gamma}
 for bb in ([(314,301,551,530)] if v=='down'else[(316,300,549,535)]if v=='up'else[]):
  im.crop(bb).save(pieces/f'{v}-alternate-upper-sleeve.png',optimize=True)
legacy=Path(sys.argv[1])if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/moon_water_demon.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((61,8),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.7)).point(lambda z:round(z*.20));sh=Image.new('RGBA',(65,12));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'native static silhouette projection','pivot':[32.5,6]}
cell=72;cols=8;atlas=Image.new('RGBA',(cell*cols,cell*((len(pack)+cols-1)//cols)+16));parts={}
for i,(n,(pic,x,y))in enumerate(pack.items()):
 assert max(pic.size)<=cell,(n,pic.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(pic,(xx,yy));parts[n]={'x':xx,'y':yy,'width':pic.width,'height':pic.height,'pivotX':x,'pivotY':y}
yy=atlas.height-16;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':65,'height':12,'pivotX':32.5,'pivotY':6};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[];side=v=='right';down=v=='down'
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow'else v+'_'+part
  rows.append(d)
 N('root',None,z=-30,part='shadow');N('body','root',0,-10.7)
 # Three actual skirt surfaces follow a parent chain, tail lags behind.
 N('skirtTop','body',0,2,2,'skirtTop');N('skirtMid','skirtTop',0,3.3,1,'skirtMid');N('skirtTail','skirtMid',-.8 if side else 0,4.1,0,'skirtTail');N('tailFin','skirtTail',-2.2 if side else 0,3.3,-2,'tailFin',-17 if side else 0)
 N('chest','body',0,-.5,5,'chest');N('collar','chest',0,-6.9,7,'collar');N('head','collar',0,-1.5,10,'head');N('crown','head',0,-5.7,11,'crown');N('clasp','chest',0,-4.1,8,'clasp')
 N('finL','chest',-3.6 if not side else -1.5,-5.2,3 if down or side else 8,'finL',-14)
 N('finR','chest',3.6 if not side else 1.7,-5.2,4 if down or side else 9,'finR_far'if side else 'finR',14)
 for id,x,z,far,flip in [('L',-3.5 if not side else -.9,3 if side else 7,side,not side),('R',3.5 if not side else 1.3,8,False,False)]:
  ext='_far'if far else '';N(id+'Upper','chest',x,-5.1,z,'upper'+ext,-11 if flip else 11,flip=flip);N(id+'Fore',id+'Upper',0,4.2,z+.2,'lower'+ext,-6 if flip else 6,flip=flip);N(id+'Hand',id+'Fore',0,4.2,z+1,'palm'+ext,flip=flip);N(id+'Ribbon',id+'Fore',0,1.6,z-.1,'ribbon',-22 if flip else 22,flip=flip)
 return rows
views={v:view(v)for v in boxes};ids=[x['id']for x in views['right']if x['id']!='root'];clips=[]
def pose(v,m,q):
 p={x:(0,0,0)for x in ids};side=v=='right'
 if m in ('idle','walk'):
  s=math.sin(q);w=1 if m=='walk'else .65;p['body']=(.18*s if side else 0,-.75*s*w,0);p['head']=(0,.2*s,-2*s);p['crown']=(0,.23*math.sin(q-.6),3*math.sin(q-.7));p['skirtTop']=(0,0,3*s*w);p['skirtMid']=(0,.25*s,8*math.sin(q-.6)*w);p['skirtTail']=(0,.21*math.sin(q-1),12*math.sin(q-1.1)*w);p['tailFin']=(0,0,17*math.sin(q-1.3)*w);p['finL']=(0,0,6*math.sin(q-.5)*w);p['finR']=(0,0,-6*math.sin(q-.8)*w)
  for n in('L','R'):p[n+'Upper']=(0,0,3*s);p[n+'Fore']=(0,0,-3*s);p[n+'Ribbon']=(0,0,12*math.sin(q-.5)*w)
 elif m=='draw':
  p['body']=(0,-.55*q,0);p['chest']=(0,.2*q,-3*q if side else 0);p['head']=(0,-.1*q,-4*q);p['finL']=(1.0*q,0,14*q);p['finR']=(-1.0*q,0,-14*q);p['skirtMid']=(0,.4*q,-6*q);p['skirtTail']=(0,.2*q,9*q);p['tailFin']=(0,0,-11*q);p['crown']=(0,.25*q,-5*q)
  for n in('L','R'):
   sign=1 if n=='R'else -1;p[n+'Upper']=(0,-.35*q,sign*35*q if not side else(-32 if n=='R'else 27)*q);p[n+'Fore']=(0,0,sign*32*q if not side else(-22 if n=='R'else 22)*q);p[n+'Hand']=(0,0,sign*8*q);p[n+'Ribbon']=(0,0,-sign*19*q)
 elif m=='release':
  p['body']=(0,-.15*q,0);p['chest']=(0,.3*q,3*q if side else 0);p['head']=(0,.15*q,3*q);p['finL']=(-.7*q,0,-24*q);p['finR']=(.7*q,0,24*q);p['skirtTop']=(0,.15*q,4*q);p['skirtMid']=(0,.25*q,-9*q);p['skirtTail']=(0,.4*q,13*q);p['tailFin']=(0,0,-18*q);p['crown']=(0,-.4*q,8*q)
  for n in('L','R'):
   sign=1 if n=='R'else -1;p[n+'Upper']=(0,-.2*q,-sign*63*q if not side else(-56 if n=='R'else 31)*q);p[n+'Fore']=(0,0,-sign*21*q if not side else(-16 if n=='R'else 16)*q);p[n+'Hand']=(0,0,-sign*8*q);p[n+'Ribbon']=(0,0,sign*24*q)
 elif m=='return':
  p['body']=(0,.4*q,0);p['head']=(0,.15*q,-2*q);p['finL']=(0,0,7*q);p['finR']=(0,0,-7*q);p['skirtTop']=(0,.35*q,3*q);p['skirtMid']=(0,.4*q,-6*q);p['skirtTail']=(0,.4*q,10*q);p['tailFin']=(0,0,-12*q);p['crown']=(0,-.3*q,4*q)
  for n in('L','R'):p[n+'Upper']=(0,0,6*q);p[n+'Fore']=(0,0,-6*q);p[n+'Ribbon']=(0,0,11*q)
 elif m=='hurt':
  p['body']=(-.4*q if side else 0,.5*q,-5*q);p['head']=(0,-.35*q,7*q);p['finL']=(.5*q,0,15*q);p['finR']=(-.5*q,0,-15*q);p['skirtMid']=(0,.3*q,-8*q);p['skirtTail']=(0,.4*q,11*q);p['tailFin']=(0,0,13*q);p['crown']=(0,.2*q,-9*q)
  for n in('L','R'):p[n+'Upper']=(0,0,11*q);p[n+'Fore']=(0,0,-9*q);p[n+'Ribbon']=(0,0,14*q)
 elif m=='death':
  p['body']=(0,6.3*q,6*q);p['head']=(0,2.1*q,13*q);p['crown']=(0,1.4*q,18*q);p['finL']=(1.2*q,1.3*q,32*q);p['finR']=(-1.2*q,1.3*q,-32*q);p['skirtTop']=(0,1.5*q,6*q);p['skirtMid']=(0,1.2*q,20*q);p['skirtTail']=(0,1.1*q,-32*q);p['tailFin']=(0,1*q,35*q)
  for n in('L','R'):p[n+'Upper']=(0,1.2*q,23*q);p[n+'Fore']=(0,1.0*q,-21*q);p[n+'Ribbon']=(0,1.2*q,24*q)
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
for n,fps in [('idle',20),('walk',27)]:clip(n,16,fps,True,[(f,t(n,2*math.pi*f/15))for f in(0,4,8,12,15)])
clip('windup',17,16/.9,False,[(f,t('draw',q))for f,q in[(0,0),(4,.25),(8,.53),(12,.80),(16,1)]])
release=[(0,t('draw',1)),(4,t('release',.28)),(8,t('release',.65)),(11,t('release',.92)),(12,t('release',1)),(14,t('return',.65)),(16,t('return',0))]
clip('attack',17,40,False,release)
def mirrored(q):
 p=t('release',q)
 for v,x in p.items():
  # Alternate review gesture: same one release, only stronger symmetric fins
  # and delayed sleeve fabric, no second actual hit.
  x['finL']=(-.95*q,0,-31*q);x['finR']=(.95*q,0,31*q)
  x['LRibbon']=(0,0,-32*q);x['RRibbon']=(0,0,32*q);x['crown']=(0,-.6*q,-5*q)
 return p
clip('mirror_tide',17,40,False,[(0,t('draw',1)),(4,mirrored(.2)),(8,mirrored(.55)),(11,mirrored(.90)),(12,mirrored(1)),(14,t('return',.6)),(16,t('return',0))])
clip('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.22),(16,0)]])
clip('death',17,22,False,[(f,t('death',q))for f,q in[(0,0),(4,.25),(8,.56),(12,.82),(16,1)]])
clip('ebb_recoil',25,16,False,[(f,t('return',q))for f,q in[(0,1),(6,.82),(12,.52),(18,.22),(24,0)]])
(root/'creature.json').write_text(json.dumps({'version':1,'density':4,'parts':parts,'views':views,'clips':clips},indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'independently painted moon water spirit shards/fins and cloth, symmetry gesture only; no actual mirror damage field generated','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 known=set()
 for b in rows:assert b['id']not in known and(b['parent']in known or b['id']=='root');known.add(b['id'])
 assert all(k['bone']in known and k['bone']!='root'for c in clips for k in c['keys']if k.get('view')in[None,v])
print('moon water demon candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
