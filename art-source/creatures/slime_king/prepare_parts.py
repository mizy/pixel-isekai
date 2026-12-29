"""Original Slime King shell, inner gel and independently lagging crown textures."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['cap','wallL','wallR','core','skirt','inner','crown','shine']
boxes={
'down':[(13,75,621,433),(666,20,915,446),(1111,23,1335,448),(1414,83,1749,421),(6,583,607,809),(628,588,1019,780),(1052,543,1421,782),(1473,608,1709,728)],
'right':[(22,86,627,435),(686,25,942,446),(1059,23,1296,446),(1378,95,1719,438),(15,575,619,810),(644,582,1018,784),(1055,531,1403,782),(1468,611,1706,736)],
'up':[(16,81,612,456),(661,39,928,465),(1066,41,1314,465),(1379,101,1733,453),(23,570,628,818),(639,582,1028,785),(1050,528,1431,799),(1480,622,1733,740)]}
spec=[(22.8,15.2,.5,.9),(7.7,15.0,.64,.87),(7.7,15.0,.36,.87),(9.4,9.4,.5,.5),(25.0,5.2,.5,.83),(14.6,6.7,.5,.65),(11.1,7.6,.5,.89),(6.3,3.6,.5,.50)]
pack={};prov={}
# Trim faint fringe outside actual silhouette; original source remains intact.
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,s in zip(names,boxes[v],spec):
  x0,y0,x1,y1=bb;rect=(max(0,x0-5),max(0,y0-5),min(im.width,x1+5),min(im.height,y1+5));raw=im.crop(rect);raw.putalpha(raw.getchannel('A').point(lambda z:0 if z<=20 else round((z-20)*255/235)));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=s
  if v=='right'and n in ('cap','skirt'):w+=.5;h-=.4
  ww,hh=round(w*D),round(h*D);pic=Image.new('RGBA',(ww+4,hh+4));r,g,b,a=raw.resize((ww,hh),Image.Resampling.LANCZOS).split();factor={'cap':.48,'wallL':.67,'wallR':.67,'skirt':.88,'inner':.72,'core':1,'crown':1,'shine':.46}[n]
  a=a.point(lambda z:round(z*factor));pic.alpha_composite(Image.merge('RGBA',(r,g,b,a)),(2,2));key=v+'_'+n;pack[key]=(pic,round(2+ww*px,2),round(2+hh*py,2));prov[key]={'source':str(f.relative_to(root)),'crop':rect,'pivot':[round(2+ww*px,2),round(2+hh*py,2)],'opacity':factor}
# Static foot shadow projected from the original authored skirt texture.
a=Image.open(pieces/'down-skirt.png').convert('RGBA').getchannel('A');a=a.crop(a.getbbox()).resize((87,10),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.8)).point(lambda z:round(z*.22));sh=Image.new('RGBA',(91,14));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'source/pieces/down-skirt.png static root projection','pivot':[45.5,7]}
cell=112;cols=5;atlas=Image.new('RGBA',(cell*cols,cell*((len(pack)+cols-1)//cols)+16));parts={}
for i,(n,(pic,x,y))in enumerate(pack.items()):
 assert max(pic.size)<=cell,(n,pic.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(pic,(xx,yy));parts[n]={'x':xx,'y':yy,'width':pic.width,'height':pic.height,'pivotX':x,'pivotY':y}
yy=atlas.height-16;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':91,'height':14,'pivotX':45.5,'pivotY':7};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow'else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('gel','root',0,-3.6)
 N('core','gel',0,-8.2,1,'core');N('inner','gel',0,-4.9,2,'inner');N('cap','gel',0,-1.2,4,'cap')
 N('wallL','gel',-7.1,0,3,'wallL',-5);N('wallR','gel',7.1,0,3,'wallR',5)
 N('skirt','gel',0,2.2,5,'skirt');N('shine','cap',-4.9,-10.3,6,'shine')
 N('crown','cap',0,-13.2,9,'crown')
 return rows
views={v:view(v)for v in boxes};ids=[x['id']for x in views['right']if x['id']!='root'];clips=[]
def pose(v,m,q):
 p={x:(0,0,0)for x in ids};side=v=='right'
 if m in ('idle','walk'):
  s=math.sin(q);a=1 if m=='walk'else .55;p['gel']=(0,-.4*abs(s)*a,0);p['cap']=(.25*s if side else 0,.6*s*a,1.8*s*a);p['core']=(.3*math.sin(q-.5),.8*math.sin(q-.35)*a,2*s);p['inner']=(0,.55*math.sin(q-.6),2*s);p['wallL']=(-.3*s,0,4*s*a);p['wallR']=(.3*s,0,-4*s*a);p['crown']=(.25*math.sin(q-.6),-.35*math.sin(q-.65),5*math.sin(q-.6)*a);p['shine']=(.25*s,0,0)
 elif m=='gather':
  p['gel']=(0,-.55*q,0);p['cap']=(0,-1.6*q,0);p['core']=(0,-.9*q,0);p['inner']=(0,-.4*q,0);p['wallL']=(.52*q,-.3*q,-8*q);p['wallR']=(-.52*q,-.3*q,8*q);p['skirt']=(0,-.2*q,0);p['crown']=(0,.68*q,-3*q)
 elif m=='rise':
  p['gel']=(0,-4*q,0);p['cap']=(0,-1.7*q,0);p['core']=(0,-1.4*q,0);p['inner']=(0,-.75*q,0);p['wallL']=(.65*q,-.4*q,-10*q);p['wallR']=(-.65*q,-.4*q,10*q);p['crown']=(0,.95*q,5*q)
 elif m=='crush':
  p['cap']=(0,2.6*q,0);p['core']=(0,1.6*q,0);p['inner']=(0,1.0*q,0);p['wallL']=(-1.8*q,.15*q,16*q);p['wallR']=(1.8*q,.15*q,-16*q);p['skirt']=(0,.35*q,0);p['crown']=(0,-1.5*q,8*q)
 elif m=='rebound':
  p['cap']=(0,-.6*q,0);p['core']=(0,-.35*q,3*q);p['inner']=(0,-.2*q,0);p['wallL']=(-.35*q,0,6*q);p['wallR']=(.35*q,0,-6*q);p['crown']=(0,-1.2*q,-9*q)
 elif m=='hurt':
  p['cap']=(-.75*q if side else 0,.6*q,4*q);p['core']=(-.8*q,.7*q,8*q);p['inner']=(.35*q,.4*q,2*q);p['wallL']=(-.6*q,.2*q,10*q);p['wallR']=(.6*q,.2*q,-10*q);p['crown']=(.45*q,-.85*q,-11*q)
 elif m=='death':
  gel=min(1,q/.67);c=max(0,(q-.35)/.65);p['cap']=(0,6.3*gel,1.5*gel);p['core']=(0,4.9*gel,4*gel);p['inner']=(0,4.0*gel,0);p['wallL']=(-3.7*gel,4.2*gel,51*gel);p['wallR']=(3.7*gel,4.2*gel,-51*gel);p['skirt']=(0,.35*gel,0);p['crown']=(1.6*c,-3.6*(gel-c)+2*c,28*c)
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
for n,fps in [('idle',18),('walk',24)]:clip(n,16,fps,True,[(f,t(n,2*math.pi*f/15))for f in(0,4,8,12,15)])
clip('windup',17,16/.8,False,[(f,t('gather',q))for f,q in[(0,0),(4,.25),(8,.53),(12,.81),(16,1)]])
clip('attack',17,40,False,[(0,t('gather',1)),(3,t('rise',.55)),(6,t('rise',1)),(9,t('rise',.5)),(11,t('crush',.75)),(12,t('crush',1)),(14,t('rebound',.65)),(16,t('rebound',0))])
clip('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.22),(16,0)]])
clip('death',17,20,False,[(f,t('death',q))for f,q in[(0,0),(4,.24),(8,.57),(12,.83),(16,1)]])
clip('crown_bounce',17,28,False,[(f,t('rebound',q))for f,q in[(0,0),(4,1),(8,-.55),(12,.24),(16,0)]])
clip('land_spread',21,20,False,[(0,t('crush',1)),(4,t('crush',.7)),(8,t('rebound',.55)),(14,t('rebound',.22)),(20,t('rebound',0))])
(root/'creature.json').write_text(json.dumps({'version':1,'density':4,'parts':parts,'views':views,'clips':clips},indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'independent original crowned gel material, native root fixed, real .8s and frame12 landing; no new impact FX or mechanics','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*-atlas.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 known=set()
 for b in rows:assert b['id']not in known and(b['parent']in known or b['id']=='root');known.add(b['id'])
 assert all(k['bone']in known and k['bone']!='root'for c in clips for k in c['keys']if k.get('view')in[None,v]);assert next(b for b in rows if b['id']=='crown')['parent']=='cap'
print('slime king candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
