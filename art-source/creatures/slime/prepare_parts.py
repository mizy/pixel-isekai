"""Original translucent slime texture assembly; all keys are authored for existing rig."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['cap','wallL','wallR','skirt','core','glint']
boxes={
'down':[(21,109,633,474),(680,51,1002,501),(1189,50,1511,500),(14,704,633,870),(688,580,1044,939),(1166,658,1422,824)],
'right':[(23,129,606,455),(668,56,995,493),(1180,56,1481,492),(18,733,605,856),(664,587,1020,948),(1140,667,1427,833)],
'up':[(20,108,637,478),(676,49,1005,506),(1183,49,1515,506),(19,704,638,872),(684,583,1046,943),(1157,660,1419,824)]}
spec=[(13.5,9.8,.50,.89),(5.0,9.8,.71,.86),(5.0,9.8,.29,.86),(15,3.5,.5,.83),(6.0,6.0,.5,.5),(4.0,2.6,.5,.5)]
pack={};prov={}
for v,rows in boxes.items():
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,s in zip(names,rows,spec):
  x0,y0,x1,y1=bb;rect=(max(0,x0-6),max(0,y0-6),min(im.width,x1+6),min(im.height,y1+6));raw=im.crop(rect);raw.putalpha(raw.getchannel('A').point(lambda a:0 if a<=12 else round((a-12)*255/243)));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=s
  if v=='right' and n in ('cap','skirt'):w+=.4;h-=.3
  ww,hh=round(w*D),round(h*D);pic=Image.new('RGBA',(ww+4,hh+4));r,g,b,a=raw.resize((ww,hh),Image.Resampling.LANCZOS).split()
  # The actual nucleus remains visible through the painted shell; no false
  # additive glow. Original pixels and alpha are retained in source.
  factor={'cap':.55,'wallL':.66,'wallR':.66,'skirt':.87,'core':1,'glint':.46}[n]
  a=a.point(lambda z:round(z*factor));pic.alpha_composite(Image.merge('RGBA',(r,g,b,a)),(2,2));key=v+'_'+n
  pack[key]=(pic,round(2+ww*px,2),round(2+hh*py,2));prov[key]={'source':str(f.relative_to(root)),'crop':rect,'pivot':[round(2+ww*px,2),round(2+hh*py,2)],'opacity':factor}
legacy=Path(sys.argv[1])if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/slime.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((53,7),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.4)).point(lambda z:round(z*.22));sh=Image.new('RGBA',(57,11));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'native static slime silhouette root projection','pivot':[28.5,5.5]}
cell=68;cols=5;atlas=Image.new('RGBA',(cell*cols,cell*((len(pack)+cols-1)//cols)+14));parts={}
for i,(key,(pic,x,y))in enumerate(pack.items()):
 assert max(pic.size)<=cell,(key,pic.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(pic,(xx,yy));parts[key]={'x':xx,'y':yy,'width':pic.width,'height':pic.height,'pivotX':x,'pivotY':y}
yy=atlas.height-14;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':57,'height':11,'pivotX':28.5,'pivotY':5.5};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow'else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('gel','root',0,-2.4)
 N('core','gel',0,-5.2,1,'core');N('cap','gel',0,-.9,4,'cap')
 N('wallL','gel',-4.4,0,3,'wallL',-4);N('wallR','gel',4.4,0,3,'wallR',4)
 N('skirt','gel',0,1.6,5,'skirt');N('shine','cap',-2.7,-6.5,6,'glint')
 return rows
views={v:view(v)for v in boxes};ids=[x['id']for x in views['right']if x['id']!='root'];clips=[]
def pose(v,mode,q):
 p={x:(0,0,0)for x in ids};side=v=='right';sign=1 if v=='down'else -1
 if mode=='idle':
  s=math.sin(q);p['cap']=(0,.38*s,0);p['core']=(.22*math.sin(q-.6),.55*math.sin(q-.3),3*s);p['wallL']=(-.14*s,0,3*s);p['wallR']=(.14*s,0,-3*s);p['shine']=(.17*s,0,1*s)
 elif mode=='roll':
  s=math.sin(q);hop=max(0,s);land=max(0,-s);p['gel']=(0,-.85*hop,1.5*s if side else 0);p['cap']=(.45*s if side else 0,-.8*hop+.8*land,3*s);p['core']=(.32*s if side else 0,.55*land-.6*hop,5*s);p['wallL']=(-.8*land+.25*hop,.25*land,12*land-4*hop);p['wallR']=(.8*land-.25*hop,.25*land,-12*land+4*hop);p['skirt']=(0,.45*land,0)
 elif mode=='press':
  # Short contact reaction: no fake delayed slam or hazard.
  dx=q*.7 if side else 0;dy=q*.5*sign if not side else 0
  p['gel']=(dx,0,0);p['cap']=(dx*.6,.9*q+dy*.25,5*q if side else 0);p['core']=(dx*.35,.65*q,6*q);p['wallL']=(-.7*q+dx*.1,.1*q,12*q);p['wallR']=(.7*q+dx*.1,.1*q,-12*q);p['skirt']=(0,.3*q,0)
 elif mode=='hurt':
  p['cap']=(-.5*q if side else 0,.75*q,7*q);p['core']=(-.45*q,.5*q,10*q);p['wallL']=(-.6*q,.15*q,14*q);p['wallR']=(.5*q,.1*q,-8*q);p['shine']=(0,0,-6*q)
 elif mode=='death':
  p['cap']=(0,5.1*q,4*q);p['core']=(0,3.9*q,8*q);p['wallL']=(-2.1*q,3.8*q,55*q);p['wallR']=(2.1*q,3.8*q,-55*q);p['skirt']=(0,.2*q,0);p['shine']=(0,2.2*q,-7*q)
 elif mode=='jump':
  p['gel']=(0,-2*q,0);p['cap']=(0,-.8*q,0);p['core']=(0,-.4*q,0);p['wallL']=(.3*q,0,-7*q);p['wallR']=(-.3*q,0,7*q)
 elif mode=='land':
  p['cap']=(0,1.7*q,0);p['core']=(0,1.2*q,0);p['wallL']=(-1.1*q,.1*q,18*q);p['wallR']=(1.1*q,.1*q,-18*q);p['skirt']=(0,.3*q,0)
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
for name,m,fps in [('idle','idle',20),('walk','roll',32)]:clip(name,16,fps,True,[(f,t(m,2*math.pi*f/15))for f in(0,4,8,12,15)])
clip('windup',17,40,False,[(f,t('press',q))for f,q in[(0,0),(4,.2),(8,.35),(12,.55),(16,.6)]])
clip('attack',17,40,False,[(f,t('press',q))for f,q in[(0,.6),(4,1),(8,.8),(12,.4),(16,0)]])
clip('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.55),(12,.22),(16,0)]])
clip('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.24),(8,.57),(12,.82),(16,1)]])
clip('jump',17,32,False,[(f,t('jump',q))for f,q in[(0,0),(4,.5),(8,1),(12,.5),(16,0)]])
clip('land_spread',17,32,False,[(f,t('land',q))for f,q in[(0,0),(4,1),(8,.67),(12,.31),(16,0)]])
(root/'creature.json').write_text(json.dumps({'version':1,'density':4,'parts':parts,'views':views,'clips':clips},indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'original gel material author crop, relative cap/wall motion, fixed root, no game timing change','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*-atlas.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 known=set()
 for b in rows:assert b['id'] not in known and(b['parent']in known or b['id']=='root');known.add(b['id'])
 assert all(k['bone']in known and k['bone']!='root' for c in clips for k in c['keys'] if k.get('view')in[None,v])
print('slime candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
