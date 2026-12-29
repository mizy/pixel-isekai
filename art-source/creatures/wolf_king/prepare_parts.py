"""Original independently painted silver-mane king, four-foot hierarchy and genuine second-pounce clip candidates."""
from PIL import Image,ImageFilter
from pathlib import Path
import json,math,hashlib,sys
root=Path(__file__).parent;source=root/'source';pieces=source/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','ear','shoulder','pelvis','foreU','foreL','hindU','hindL','tailBase','tailTip','loin','ruff','maneL','maneR','maneCrest','maneChest']
bounds={
'down':[(47,39,325,344),(412,37,622,312),(694,15,1107,348),(1121,39,1426,344),(71,377,294,682),(434,369,583,679),(744,370,1019,679),(1176,369,1343,679),(59,702,295,906),(370,695,590,907),(631,714,1082,904),(1127,695,1421,904),(34,891,321,1074),(385,895,637,1078),(664,890,1103,1078),(1139,898,1401,1083)],
'right':[(127,142,352,308),(469,121,598,301),(746,104,998,325),(1125,117,1319,318),(145,374,318,606),(482,374,580,602),(777,383,973,601),(1157,381,1272,602),(135,655,312,775),(432,648,600,775),(731,651,1027,775),(1171,650,1321,760),(111,831,323,974),(437,836,623,973),(716,822,1035,973),(1137,836,1343,982)],
'up':[(55,36,318,335),(410,36,625,307),(690,13,1107,346),(1123,30,1423,342),(69,366,294,683),(433,367,587,680),(742,367,1016,681),(1175,367,1339,678),(52,697,296,901),(373,689,591,899),(631,710,1085,898),(1128,691,1420,905),(38,893,322,1075),(378,897,632,1076),(661,894,1108,1077),(1138,895,1407,1081)]}
sizes={
'down':[(9,9.1,.5,.43),(3.4,4.9,.62,.82),(9.2,8.4,.5,.58),(8.5,7.1,.5,.58),(3.6,4.7,.52,.18),(2.5,4.3,.52,.12),(4.2,5.1,.52,.20),(2.8,4.5,.51,.12),(4.8,5.5,.51,.15),(3.7,5.4,.53,.13),(8.1,6.6,.5,.5),(7.4,6.1,.5,.3)],
'right':[(9.6,7.6,.30,.65),(3.1,4.8,.58,.82),(8.6,8.4,.49,.52),(8.1,7.4,.52,.54),(3.3,5,.45,.18),(2.5,4.8,.5,.12),(4.4,5,.51,.20),(3.0,4.7,.52,.12),(5.9,4.5,.91,.48),(5.3,3.8,.88,.49),(13.6,6.8,.56,.55),(3.5,5,.70,.28)],
'up':[(8.6,8.7,.5,.60),(3.4,4.9,.62,.82),(9.0,8.2,.5,.55),(8.8,7.3,.5,.58),(3.5,4.7,.5,.18),(2.4,4.3,.5,.12),(4.5,5,.50,.2),(2.9,4.5,.5,.12),(4.7,5.8,.49,.15),(3.7,5.3,.51,.15),(8.5,6.5,.5,.5),(7.3,5.7,.5,.3)]}
for v,ss in sizes.items():
 sizes[v]=[(w*(1.2 if i==2 else 1.15),h*1.15,x,y)for i,(w,h,x,y)in enumerate(ss)]+[(7.6,5.9,.68,.34),(7.6,5.9,.33,.34),(11.1,5.7,.5,.76),(8.4,6.5,.5,.35)]
# When white fur bounding boxes at the bottom narrowly overlap, isolate the
# largest actual alpha component, expanding two pixels only for its anti-alias.
# Preserve all unaltered original atlases, and don't synthesize fur.
def isolate(raw):
 a=raw.getchannel('A');w,h=a.size;pix=bytearray(a.point(lambda z:1 if z>=100 else 0).tobytes());best=[]
 for i in range(len(pix)):
  if not pix[i]:continue
  q=[i];pix[i]=0;seen=[]
  while q:
   j=q.pop();seen.append(j);x=j%w;y=j//w
   for k in (j-1 if x else -1,j+1 if x<w-1 else -1,j-w if y else -1,j+w if y<h-1 else -1):
    if k>=0 and pix[k]:pix[k]=0;q.append(k)
  if len(seen)>len(best):best=seen
 b=bytearray(w*h)
 for i in best:b[i]=255
 mask=Image.frombytes('L',(w,h),bytes(b)).filter(ImageFilter.MaxFilter(5));from PIL import ImageChops
 raw.putalpha(ImageChops.multiply(a,mask));return raw
pack={};prov={}
for v in bounds:
 im=Image.open(source/f'{v}-atlas.png').convert('RGBA')
 for n,bb,s in zip(names,bounds[v],sizes[v]):
  x0,y0,x1,y1=bb;rect=(max(0,x0-6),max(0,y0-6),min(im.width,x1+6),min(im.height,y1+6));raw=isolate(im.crop(rect));raw.putalpha(raw.getchannel('A').point(lambda a:0 if a<=12 else round((a-12)*255/243)));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=s
  for far in (False,True)if v=='right' and n in ('foreU','foreL','hindU','hindL','ear') else (False,):
   scale=.82 if far else 1;ww,hh=round(w*D*scale),round(h*D*scale);pic=Image.new('RGBA',(ww+4,hh+4));r,g,b,a=raw.resize((ww,hh),Image.Resampling.LANCZOS).split();gamma=.92 if far else .79;lut=[round(255*(z/255)**gamma)for z in range(256)];pic.alpha_composite(Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a)),(2,2));key=v+'_'+n+('_far'if far else '');pack[key]=(pic,round(2+ww*px,2),round(2+hh*py,2));prov[key]={'source':str(f.relative_to(root)),'crop':rect,'pivot':[round(2+ww*px,2),round(2+hh*py,2)],'gamma':gamma}
legacy=Path(sys.argv[1])if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/wolf_king.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((82,11),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.8)).point(lambda z:round(z*.22));sh=Image.new('RGBA',(86,15));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'old native static silhouette projection','pivot':[43,7.5]}
cell=80;cols=7;atlas=Image.new('RGBA',(cell*cols,cell*((len(pack)+cols-1)//cols)+16));parts={}
for i,(key,(pic,x,y))in enumerate(pack.items()):
 assert max(pic.size)<=cell,(key,pic.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(pic,(xx,yy));parts[key]={'x':xx,'y':yy,'width':pic.width,'height':pic.height,'pivotX':x,'pivotY':y}
yy=atlas.height-16;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':86,'height':15,'pivotX':43,'pivotY':7.5};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':round(x*1.15,3),'y':round(y*1.15,3),'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow'else v+'_'+part
  rows.append(d)
 N('root',None,z=-30,part='shadow');N('body','root',0,-10.4)
 N('loin','body',0,0,1,'loin')
 if v=='right':
  N('pelvis','body',-4.8,.6,3,'pelvis');N('shoulder','body',3.7,-.7,4,'shoulder')
  N('tailBase','pelvis',-3.3,-.6,2,'tailBase',-14);N('tailTip','tailBase',-4.5,.6,1,'tailTip',-12)
  legs=[('FL','shoulder',1,2.0,-6,True,True),('FR','shoulder',.4,3.1,7,False,True),('HL','pelvis',-1,1.7,-7,True,False),('HR','pelvis',-.7,2.8,6,False,False)]
  for id,parent,x,y,z,far,fore in legs:
   part='fore' if fore else 'hind';ext='_far' if far else '';N(id+'U',parent,x,y,z,part+'U'+ext,angle=-5 if fore else 9);N(id+'L',id+'U',0,3.1 if far else 3.65,z+.1,part+'L'+ext,angle=0 if fore else -7)
  N('ruff','shoulder',2.5,.3,8,'ruff');N('head','shoulder',4.5,-2.3,10,'head');N('earL','head',.7,-2.9,9,'ear_far',-10);N('earR','head',-.6,-3.0,11,'ear',-12)
 else:
  down=v=='down';N('pelvis','body',0,-2.5 if down else 2,2 if down else 6,'pelvis');N('shoulder','body',0,1 if down else -2.9,5 if down else 2,'shoulder')
  N('tailBase','pelvis',0,-2.6 if down else 1.9,-1 if down else 9,'tailBase',172 if down else 15);N('tailTip','tailBase',0,4.1,-2 if down else 10,'tailTip',9 if down else -7)
  for id,parent,x,y,z,fore,flip in [('FL','shoulder',-3.1,2.0,7 if down else -6,True,True),('FR','shoulder',3.1,2.0,7 if down else -6,True,False),('HL','pelvis',-3.15,1.4,-5 if down else 8,False,True),('HR','pelvis',3.15,1.4,-5 if down else 8,False,False)]:
   name='fore'if fore else'hind';N(id+'U',parent,x,y,z,name+'U',angle=5 if flip else -5,flip=flip);N(id+'L',id+'U',0,3.3,z+.1,name+'L',flip=flip)
  N('ruff','shoulder',0,1.0 if down else -1.7,8 if down else 1,'ruff');N('head','shoulder',0,-1.2 if down else -2.5,11 if down else 1,'head')
  N('earL','head',-2.9,-2.4,10 if down else 0,'ear',-20,True);N('earR','head',2.9,-2.4,10 if down else 0,'ear',20)
 # Four original silver mane layers lag independently; use their painted
 # silhouettes, never aura/geometry. Back does not display any front face.
 N('maneL','shoulder',-3.2 if v!='right'else -1.9,-1.8,5 if v!='up'else 8,'maneL',-12)
 N('maneR','shoulder',3.2 if v!='right'else 2.0,-1.7,6 if v!='up'else 8,'maneR',13)
 N('maneCrest','shoulder',0,-4.0,7 if v!='up'else 9,'maneCrest',0)
 N('maneChest','shoulder',0,1.05,8 if v!='up'else 7,'maneChest',0)
 return rows
views={v:view(v)for v in bounds};ids=[x['id']for x in views['right']if x['id']!='root'];legs=['FL','FR','HL','HR'];clips=[]
def pose(v,phase,q,k=0):
 if phase.startswith('second_'):
  base=phase[len('second_'):];p=pose(v,base,q,k)
  p['maneCrest']=(0,-.25*q,(-8 if base=='crouch'else 13)*q)
  p['maneL']=(0,0,(-11 if base=='crouch' else 14)*q);p['maneR']=(0,0,(10 if base=='crouch' else -14)*q)
  hx,hy,ha=p['head'];p['head']=(hx,hy-.25*q,ha-4*q)
  return p
 p={x:(0,0,0)for x in ids};side=v=='right';d=1 if v=='down'else -1
 if phase=='idle':
  s=math.sin(q);p['body']=(0,.18*s,0);p['head']=(.3*s if side else 0,.65*s,7*s if side else 0);p['earL']=(0,0,7*math.sin(q-.3));p['earR']=(0,0,-6*math.sin(q-.7));p['tailBase']=(0,0,9*math.sin(q-.8));p['tailTip']=(0,0,11*math.sin(q-1.15));p['ruff']=(0,.2*s,0);p['maneL']=(0,0,4*math.sin(q-.3));p['maneR']=(0,0,-4*math.sin(q-.7));p['maneCrest']=(0,.2*s,3*math.sin(q-.5));p['maneChest']=(0,.25*math.sin(q-.5),0)
 elif phase in ('walk','run'):
  s=math.sin(q);amp=1 if phase=='walk'else 1.6;p['body']=(0,-.45*abs(s)*amp,0);p['shoulder']=(.3*s if side else 0,-.36*s,4*s if side else 0);p['pelvis']=(-.3*s if side else 0,.3*s,-5*s if side else 0);p['head']=(.2*s if side else 0,.28*s,-4*s if side else 0);p['tailBase']=(0,0,10*math.sin(q-.7));p['tailTip']=(0,0,12*math.sin(q-1));p['maneL']=(0,0,6*math.sin(q-.5));p['maneR']=(0,0,-6*math.sin(q-.8));p['maneCrest']=(0,0,5*math.sin(q-1));p['maneChest']=(0,.4*math.sin(q-.7),0)
  for n in legs:
   t=q+(0 if n in ('FL','HR') else math.pi);s=math.sin(t);lift=max(0,math.cos(t))
   p[n+'U']=(0,-.2*lift*amp if side else -.8*lift*amp,18*s*amp if side else (6 if n.endswith('L')else -6)*s)
   p[n+'L']=(0,-.3*lift*amp,-(23*lift+8*s)*amp if side else -5*s)
 elif phase=='crouch':
  p['body']=(.35*q if side else 0,1.0*q,2*q if side else 0);p['pelvis']=(0,1.1*q,8*q if side else 0);p['shoulder']=(0,.4*q,-4*q if side else 0);p['head']=(.7*q if side else 0,.65*q,12*q if side else 0);p['tailBase']=(0,0,-14*q);p['tailTip']=(0,0,14*q);p['maneL']=(0,0,-16*q);p['maneR']=(0,0,14*q);p['maneCrest']=(0,0,-10*q);p['earL']=(0,0,-12*q);p['earR']=(0,0,13*q);p['maneL']=(0,.1*q,-9*q);p['maneR']=(0,.1*q,10*q);p['maneCrest']=(0,.3*q,-8*q);p['maneChest']=(0,.5*q,0)
  for n in legs:
   f=n.startswith('F');p[n+'U']=(0,-.15*q,(-13 if f else 22)*q if side else (7 if n.endswith('L')else -7)*q);p[n+'L']=(0,-.35*q,(16 if f else -27)*q if side else -7*q)
 elif phase in ('leap','land','slide'):
  # Animation only offsets the pose relative to the native gameplay root.
  s=q;air=phase=='leap';land=phase=='land';p['body']=(.7*s if side else 0,-3.5*s if air else (.85*s if land else .45*s),(-8 if air else 3)*s if side else 0);p['shoulder']=(.4*s if side else 0,-.2*s,5*s if side else 0);p['pelvis']=(-.4*s if side else 0,0,-6*s if side else 0);p['head']=(.65*s if side else 0,.1*s,(-5 if air else 6)*s if side else 0);p['tailBase']=(0,0,21*s if air else -9*s);p['tailTip']=(0,0,16*s if air else -7*s);p['maneL']=(0,0,14*s if air else -5*s);p['maneR']=(0,0,-14*s if air else 5*s);p['maneCrest']=(0,0,11*s if air else -7*s);p['maneChest']=(0,.7*s if land else -.25*s,0)
  for n in legs:
   f=n.startswith('F')
   p[n+'U']=(0,-.3*s if air else 0,((-38 if f else 32) if air else (-8 if f else 14))*s if side else (8 if n.endswith('L')else -8)*s)
   p[n+'L']=(0,-.65*s if air else -.15*s,((28 if f else -24)if air else (15 if f else -18))*s if side else -6*s)
 elif phase=='hurt':
  p['body']=(-.55*q if side else 0,.45*q,-5*q if side else 2*q);p['head']=(-.65*q if side else 0,-.3*q,-12*q);p['shoulder']=(0,.4*q,5*q);p['earL']=(0,0,12*q);p['earR']=(0,0,-12*q);p['tailBase']=(0,0,18*q);p['tailTip']=(0,0,14*q);p['maneL']=(0,0,-16*q);p['maneR']=(0,0,14*q);p['maneCrest']=(0,0,-10*q)
  for n in legs:p[n+'U']=(0,0,(-7 if n.startswith('F')else 8)*q);p[n+'L']=(0,-.3*q,7*q)
 elif phase=='death':
  p['body']=(0,5.1*q,-17*q if side else 13*q);p['head']=(0,1.4*q,18*q if side else -12*q);p['tailBase']=(0,1.2*q,35*q);p['tailTip']=(0,1*q,-20*q);p['maneL']=(0,.7*q,-14*q);p['maneR']=(0,.7*q,14*q);p['maneCrest']=(0,.7*q,8*q);p['maneChest']=(0,.5*q,3*q)
  for n in legs:
   f=n.startswith('F');p[n+'U']=(0,0,(42 if f else -33)*q if side else (14 if n.endswith('L')else-14)*q);p[n+'L']=(0,-1.5*q,(-68 if f else 39)*q if side else -18*q)
 return p
def t(phase,q,k=0):return {v:pose(v,phase,q,k)for v in views}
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
for m,fps in [('idle',20),('walk',32),('run',40)]:clip(m,16,fps,True,[(f,t(m,2*math.pi*f/15))for f in(0,4,8,12,15)])
clip('windup',17,16/.8,False,[(f,t('crouch',q))for f,q in[(0,0),(4,.25),(8,.53),(12,.81),(16,1)]])
clip('attack',17,40,False,[(0,t('crouch',1)),(3,t('leap',.55)),(6,t('leap',1)),(9,t('leap',.65)),(11,t('land',.7)),(12,t('land',1)),(14,t('slide',.5)),(16,t('slide',0))])
clip('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.25),(12,.22),(16,0)]])
clip('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.27),(8,.57),(12,.84),(16,1)]])
clip('landing_slide',17,32,False,[(f,t('slide',q))for f,q in[(0,0),(4,1),(8,.6),(12,.2),(16,0)]])
clip('second_windup',17,16/.8,False,[(f,t('second_crouch',q))for f,q in[(0,0),(4,.25),(8,.53),(12,.81),(16,1)]])
clip('second_attack',17,40,False,[(0,t('second_crouch',1)),(3,t('second_leap',.55)),(6,t('second_leap',1)),(9,t('second_leap',.65)),(11,t('second_land',.7)),(12,t('second_land',1)),(14,t('second_slide',.5)),(16,t('second_slide',0))])
clip('first_recover',17,32,False,[(f,t('slide',q))for f,q in[(0,0),(4,1),(8,.6),(12,.2),(16,0)]])
clip('long_pant',25,16,False,[(f,t('idle',2*math.pi*f/24))for f in(0,6,12,18,24)])
(root/'creature.json').write_text(json.dumps({'version':1,'density':4,'parts':parts,'views':views,'clips':clips},indent=2)+'\n')
(source/'part-provenance.json').write_text(json.dumps({'scope':'three independently painted silver king sources with four mane pieces and actual second-pounce author clips, no root/timing changes','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*source.glob('*-atlas.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 known=set()
 for b in rows:assert b['id'] not in known and(b['parent'] in known or b['id']=='root');known.add(b['id'])
 assert all(k['bone'] in known and k['bone']!='root' for c in clips for k in c['keys'] if k.get('view')in[None,v])
print('wolf king candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
