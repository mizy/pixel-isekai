"""Original independently painted elite claw-wolf atlas; reuses the four-foot skeleton only."""
from PIL import Image,ImageFilter
from pathlib import Path
import json,math,hashlib,sys
root=Path(__file__).parent;source=root/'source';pieces=source/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','ear','shoulder','pelvis','foreU','foreL','hindU','hindL','tailBase','tailTip','loin','ruff','notch','scar','claws','tuft']
bounds={
'down':[(30,30,344,348),(410,39,634,322),(694,9,1096,357),(1130,35,1419,345),(70,384,288,717),(422,377,589,716),(749,380,1012,711),(1176,379,1349,709),(57,738,275,954),(369,730,575,963),(622,761,1083,962),(1131,737,1416,951),(70,959,248,1080),(421,965,578,1080),(722,969,960,1081),(1108,958,1409,1083)],
'right':[(81,78,318,260),(460,73,602,256),(767,73,994,288),(1155,82,1366,285),(113,360,277,614),(461,371,569,608),(788,371,978,611),(1194,371,1319,608),(109,694,253,824),(435,693,577,830),(724,695,1025,826),(1176,687,1362,830),(114,918,243,1032),(442,926,572,1033),(760,938,934,1029),(1146,935,1364,1029)],
'up':[(62,52,318,317),(420,46,624,301),(714,24,1066,331),(1137,40,1405,322),(87,358,288,665),(438,355,582,669),(755,357,999,668),(1181,355,1330,667),(75,700,284,909),(386,700,573,924),(644,723,1052,907),(1128,696,1407,907),(84,930,260,1065),(430,948,565,1056),(725,945,970,1059),(1112,940,1397,1061)]}
sizes={
'down':[(9,9.1,.5,.43),(3.4,4.9,.62,.82),(9.2,8.4,.5,.58),(8.5,7.1,.5,.58),(3.6,4.7,.52,.18),(2.5,4.3,.52,.12),(4.2,5.1,.52,.20),(2.8,4.5,.51,.12),(4.8,5.5,.51,.15),(3.7,5.4,.53,.13),(8.1,6.6,.5,.5),(7.4,6.1,.5,.3)],
'right':[(9.6,7.6,.30,.65),(3.1,4.8,.58,.82),(8.6,8.4,.49,.52),(8.1,7.4,.52,.54),(3.3,5,.45,.18),(2.5,4.8,.5,.12),(4.4,5,.51,.20),(3.0,4.7,.52,.12),(5.9,4.5,.91,.48),(5.3,3.8,.88,.49),(13.6,6.8,.56,.55),(3.5,5,.70,.28)],
'up':[(8.6,8.7,.5,.60),(3.4,4.9,.62,.82),(9.0,8.2,.5,.55),(8.8,7.3,.5,.58),(3.5,4.7,.5,.18),(2.4,4.3,.5,.12),(4.5,5,.50,.2),(2.9,4.5,.5,.12),(4.7,5.8,.49,.15),(3.7,5.3,.51,.15),(8.5,6.5,.5,.5),(7.3,5.7,.5,.3)]}
# Additional unique material overlays, no cloned ordinary textures.
for v in sizes:
 sizes[v]=[tuple(x)for x in sizes[v]]
 for i in (2,4,5):
  w,h,x,y=sizes[v][i];sizes[v][i]=(w*1.15,h*1.02,x,y)
 sizes[v]+=[(3.5,4.0,.62,.82),(2.8,2.3,.57,.5),(2.9,1.6,.5,.50),(6.6,3.7,.5,.65)]
pack={};prov={}
for v in bounds:
 im=Image.open(source/f'{v}-atlas.png').convert('RGBA')
 for n,bb,s in zip(names,bounds[v],sizes[v]):
  x0,y0,x1,y1=bb;pad=2 if v=='down' and n in ('tailBase','tailTip','ruff','notch','scar','tuft','claws') else 6;rect=(max(0,x0-pad),max(0,y0-pad),min(im.width,x1+pad),min(im.height,y1+pad));raw=im.crop(rect);raw.putalpha(raw.getchannel('A').point(lambda a:0 if a<=12 else round((a-12)*255/243)));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=s
  for far in (False,True)if v=='right' and n in ('foreU','foreL','hindU','hindL','ear','notch') else (False,):
   scale=.82 if far else 1;ww,hh=round(w*D*scale),round(h*D*scale);pic=Image.new('RGBA',(ww+4,hh+4));r,g,b,a=raw.resize((ww,hh),Image.Resampling.LANCZOS).split();gamma=.92 if far else .79;lut=[round(255*(z/255)**gamma)for z in range(256)];pic.alpha_composite(Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a)),(2,2));key=v+'_'+n+('_far'if far else '');pack[key]=(pic,round(2+ww*px,2),round(2+hh*py,2));prov[key]={'source':str(f.relative_to(root)),'crop':rect,'pivot':[round(2+ww*px,2),round(2+hh*py,2)],'gamma':gamma}
legacy=Path(sys.argv[1])if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/forest_wolf.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((66,9),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.8)).point(lambda z:round(z*.22));sh=Image.new('RGBA',(70,13));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'old native static silhouette projection','pivot':[35,6.5]}
cell=68;cols=7;atlas=Image.new('RGBA',(cell*cols,cell*((len(pack)+cols-1)//cols)+16));parts={}
for i,(key,(pic,x,y))in enumerate(pack.items()):
 assert max(pic.size)<=cell,(key,pic.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(pic,(xx,yy));parts[key]={'x':xx,'y':yy,'width':pic.width,'height':pic.height,'pivotX':x,'pivotY':y}
yy=atlas.height-16;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':70,'height':13,'pivotX':35,'pivotY':6.5};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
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
  N('ruff','shoulder',2.5,.3,8,'ruff');N('head','shoulder',4.5,-2.3,10,'head');N('earL','head',.7,-2.9,9,'notch_far',-10);N('earR','head',-.6,-3.0,11,'ear',-12)
 else:
  down=v=='down';N('pelvis','body',0,-2.5 if down else 2,2 if down else 6,'pelvis');N('shoulder','body',0,1 if down else -2.9,5 if down else 2,'shoulder')
  N('tailBase','pelvis',0,-2.6 if down else 1.9,-1 if down else 9,'tailBase',172 if down else 15);N('tailTip','tailBase',0,4.1,-2 if down else 10,'tailTip',9 if down else -7)
  for id,parent,x,y,z,fore,flip in [('FL','shoulder',-3.1,2.0,7 if down else -6,True,True),('FR','shoulder',3.1,2.0,7 if down else -6,True,False),('HL','pelvis',-3.15,1.4,-5 if down else 8,False,True),('HR','pelvis',3.15,1.4,-5 if down else 8,False,False)]:
   name='fore'if fore else'hind';N(id+'U',parent,x,y,z,name+'U',angle=5 if flip else -5,flip=flip);N(id+'L',id+'U',0,3.3,z+.1,name+'L',flip=flip)
  N('ruff','shoulder',0,1.0 if down else -1.7,8 if down else 1,'ruff');N('head','shoulder',0,-1.2 if down else -2.5,11 if down else 1,'head')
  N('earL','head',-2.9,-2.4,10 if down else 0,'notch',-20,True);N('earR','head',2.9,-2.4,10 if down else 0,'ear',20)
 # Unique broken ear and independently attached healed scar / claw textures.
 N('scar','shoulder' if v=='up' else 'head',-1.4 if v!='right' else 2.8,-3.1 if v!='up' else -.2,12,'scar',-12 if v=='right'else 0)
 N('clawL','FLL',0,3.5 if v!='right' else 2.9,8 if v!='up'else -5,'claws',-3 if v=='right'else 0,v!='right')
 N('clawR','FRL',0,3.4,8 if v!='up'else -5,'claws',3 if v=='right'else 0)
 N('tuft','shoulder',-1.4 if v=='right'else 0,-3.1,7 if v=='right'else 4,'tuft')
 return rows
views={v:view(v)for v in bounds};ids=[x['id']for x in views['right']if x['id']!='root'];legs=['FL','FR','HL','HR'];clips=[]
def pose(v,phase,q,k=0):
 p={x:(0,0,0)for x in ids};side=v=='right';d=1 if v=='down'else -1
 if phase=='idle':
  s=math.sin(q);p['body']=(0,.18*s,0);p['head']=(-.4*abs(s) if side else 0,1.25*abs(s),15*s if side else -5*s);p['earL']=(0,0,7*math.sin(q-.3));p['earR']=(0,0,-6*math.sin(q-.7));p['tailBase']=(0,0,9*math.sin(q-.8));p['tailTip']=(0,0,11*math.sin(q-1.15));p['ruff']=(0,.2*s,0);p['tuft']=(0,.2*s,3*math.sin(q-.7));p['FRU']=(0,-.65*max(0,s),-8*max(0,s));p['FRL']=(0,-.4*max(0,s),11*max(0,s))
 elif phase in ('walk','run'):
  s=math.sin(q);amp=1 if phase=='walk'else 1.6;p['body']=(0,-.45*abs(s)*amp,0);p['shoulder']=(.3*s if side else 0,-.36*s,4*s if side else 0);p['pelvis']=(-.3*s if side else 0,.3*s,-5*s if side else 0);p['head']=(.2*s if side else 0,.28*s,-4*s if side else 0);p['tailBase']=(0,0,10*math.sin(q-.7));p['tailTip']=(0,0,12*math.sin(q-1))
  for n in legs:
   t=q+(0 if n in ('FL','HR') else math.pi);s=math.sin(t);lift=max(0,math.cos(t))
   p[n+'U']=(0,-.2*lift*amp if side else -.8*lift*amp,18*s*amp if side else (6 if n.endswith('L')else -6)*s)
   p[n+'L']=(0,-.3*lift*amp,-(23*lift+8*s)*amp if side else -5*s)
 elif phase=='crouch':
  p['body']=(.35*q if side else 0,1.0*q,2*q if side else 0);p['pelvis']=(0,1.1*q,8*q if side else 0);p['shoulder']=(0,.4*q,-4*q if side else 0);p['head']=(.7*q if side else 0,.65*q,12*q if side else 0);p['tailBase']=(0,0,-14*q);p['tailTip']=(0,0,14*q);p['earL']=(0,0,-12*q);p['earR']=(0,0,13*q)
  for n in legs:
   f=n.startswith('F');p[n+'U']=(0,-.15*q,(-13 if f else 22)*q if side else (7 if n.endswith('L')else -7)*q);p[n+'L']=(0,-.35*q,(16 if f else -27)*q if side else -7*q)
 elif phase in ('leap','land','slide'):
  # Animation only offsets the pose relative to the native gameplay root.
  s=q;air=phase=='leap';land=phase=='land';p['body']=(.7*s if side else 0,-3.5*s if air else (.85*s if land else .45*s),(-8 if air else 3)*s if side else 0);p['shoulder']=(.4*s if side else 0,-.2*s,5*s if side else 0);p['pelvis']=(-.4*s if side else 0,0,-6*s if side else 0);p['head']=(.65*s if side else 0,.1*s,(-5 if air else 6)*s if side else 0);p['tailBase']=(0,0,21*s if air else -9*s);p['tailTip']=(0,0,16*s if air else -7*s)
  for n in legs:
   f=n.startswith('F')
   p[n+'U']=(0,-.3*s if air else 0,((-38 if f else 32) if air else (-8 if f else 14))*s if side else (8 if n.endswith('L')else -8)*s)
   p[n+'L']=(0,-.65*s if air else -.15*s,((28 if f else -24)if air else (15 if f else -18))*s if side else -6*s)
 elif phase=='elite_raise':
  p['body']=(0,.2*q,-2*q if side else 0);p['shoulder']=(0,-.6*q,-10*q if side else 0);p['FRU']=(.35*q if side else 0,-.6*q,-52*q if side else -22*q);p['FRL']=(0,-.45*q,24*q if side else 20*q);p['head']=(0,-.5*q,-6*q);p['tuft']=(0,-.55*q,-11*q);p['tailBase']=(0,0,-15*q)
 elif phase=='elite_strike':
  p['body']=(0,.7*q,4*q if side else 0);p['shoulder']=(0,1.0*q,10*q if side else 0);p['FRU']=(.45*q if side else 0,.4*q,-7*q if side else 10*q);p['FRL']=(0,0,-15*q if side else -9*q);p['head']=(0,.5*q,9*q);p['tuft']=(0,.6*q,12*q);p['tailBase']=(0,0,15*q)
 elif phase=='hurt':
  p['body']=(-.55*q if side else 0,.45*q,-5*q if side else 2*q);p['head']=(-.65*q if side else 0,-.3*q,-12*q);p['shoulder']=(0,.4*q,5*q);p['earL']=(0,0,12*q);p['earR']=(0,0,-12*q);p['tailBase']=(0,0,18*q);p['tailTip']=(0,0,14*q)
  for n in legs:p[n+'U']=(0,0,(-7 if n.startswith('F')else 8)*q);p[n+'L']=(0,-.3*q,7*q)
 elif phase=='death':
  p['body']=(0,5.1*q,-17*q if side else 13*q);p['head']=(0,1.4*q,18*q if side else -12*q);p['tailBase']=(0,1.2*q,35*q);p['tailTip']=(0,1*q,-20*q)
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
# The public runner currently maps elite windup to the common clip; these
# remain separate author candidates until the real elite action trigger is exposed.
clip('elite_windup',17,16/.9,False,[(f,t('elite_raise',q))for f,q in[(0,0),(4,.25),(8,.53),(12,.81),(16,1)]])
clip('elite_attack',17,40,False,[(0,t('elite_strike',1)),(4,t('elite_strike',.8)),(8,t('slide',.65)),(12,t('slide',.3)),(16,t('slide',0))])
clip('elite_interrupted',17,32,False,[(0,t('elite_raise',.7)),(4,t('hurt',.8)),(8,t('hurt',.3)),(12,t('hurt',.12)),(16,t('hurt',0))])
(root/'creature.json').write_text(json.dumps({'version':1,'density':4,'parts':parts,'views':views,'clips':clips},indent=2)+'\n')
(source/'part-provenance.json').write_text(json.dumps({'scope':'independent original elder claw wolf material, four-foot hierarchy, separate healed scar/notch/claw, distinct author-only elite strike; root fixed','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*source.glob('*-atlas.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 known=set()
 for b in rows:assert b['id'] not in known and(b['parent'] in known or b['id']=='root');known.add(b['id'])
 assert all(k['bone'] in known and k['bone']!='root' for c in clips for k in c['keys'] if k.get('view')in[None,v])
print('rift claw wolf source',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
