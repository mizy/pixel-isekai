"""Original pale fractured eraser-shell and ink textures, authored existing rig keys."""
from PIL import Image,ImageFilter
from pathlib import Path
import json,math,hashlib
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['core','upper','left','right','trail','rift']
boxes={
'down':[(79,86,466,475),(528,104,982,442),(1045,72,1483,471),(60,530,470,951),(577,535,936,909),(1018,691,1494,806)],
'right':[(48,136,476,419),(537,118,980,435),(1061,80,1487,447),(48,557,445,929),(543,627,956,793),(1024,682,1488,792)],
'up':[(71,82,475,477),(516,94,990,445),(1034,71,1486,475),(53,525,477,949),(592,568,915,926),(999,705,1483,800)]}
spec=[(15,13.8,.5,.52),(17.0,9.8,.5,.65),(8.8,10.2,.5,.6),(8.8,10.2,.5,.6),(9.7,8.7,.77,.25),(13.3,3.2,.5,.5)]
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,s in zip(names,boxes[v],spec):
  x0,y0,x1,y1=bb;rect=(max(0,x0-7),max(0,y0-7),min(im.width,x1+7),min(im.height,y1+7));raw=im.crop(rect);alpha=raw.getchannel('A');raw.putalpha(alpha.point(lambda z:0 if z<=15 else round((z-15)*255/240)));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=s
  if n=='trail' and v=='right':w=10.1;h=4.7;py=.45
  if n=='rift' and v=='right':w=10.2
  if n=='rift' and v=='up':h=2.0;w=8.4
  ww,hh=round(w*D),round(h*D);pic=Image.new('RGBA',(ww+4,hh+4));r,g,b,a=raw.resize((ww,hh),Image.Resampling.LANCZOS).split();gamma=.83 if n in ('core','trail')else .92;lut=[round(255*(x/255)**gamma)for x in range(256)];factor=.72 if n=='trail' else .68 if n=='rift'and v=='up'else 1;a=a.point(lambda z:round(z*factor));pic.alpha_composite(Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a)),(2,2));key=v+'_'+n
  pack[key]=(pic,round(2+ww*px,2),round(2+hh*py,2));prov[key]={'source':str(f.relative_to(root)),'crop':rect,'pivot':[round(2+ww*px,2),round(2+hh*py,2)],'opacity':factor,'gamma':gamma}
# The existing programmatic fallback has a ground shadow, retained separately.
# Use the original painted core alpha projected onto the root, not a generated effect.
a=Image.open(pieces/'down-core.png').convert('RGBA').getchannel('A');a=a.crop(a.getbbox()).resize((66,9),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.8)).point(lambda z:round(z*.19));sh=Image.new('RGBA',(70,13));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'source/pieces/down-core.png static ground projection','pivot':[35,6.5]}
cell=76;cols=5;atlas=Image.new('RGBA',(cell*cols,cell*((len(pack)+cols-1)//cols)+16));parts={}
for i,(n,(pic,x,y))in enumerate(pack.items()):
 assert max(pic.size)<=cell,(n,pic.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(pic,(xx,yy));parts[n]={'x':xx,'y':yy,'width':pic.width,'height':pic.height,'pivotX':x,'pivotY':y}
yy=atlas.height-16;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':70,'height':13,'pivotX':35,'pivotY':6.5};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow'else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('body','root',0,-12.8)
 N('trail','body',-5.5 if v=='right' else -3.2,5.5,-3,'trail',-7 if v=='right'else 16)
 N('core','body',0,-.5,1,'core')
 N('upper','body',0,-4.2,4,'upper')
 N('left','body',-4,2.9,5,'left',8)
 N('right','body',4,2.9,5,'right',-8)
 N('rift','body',.3 if v=='right'else 0,-.9,6,'rift')
 return rows
views={v:view(v)for v in boxes};ids=[x['id']for x in views['right']if x['id']!='root'];clips=[]
def pose(v,m,q):
 p={x:(0,0,0)for x in ids};side=v=='right';d=1 if v=='down'else -1
 if m in ('idle','walk'):
  a=1 if m=='walk'else .6;s=math.sin(q);p['body']=(.35*s*a if side else 0,-.65*s*a,2*s*a if side else 0);p['upper']=(0,-.5*s*a,3*s*a);p['left']=(-.16*s,.25*s,4*s*a);p['right']=(.16*s,.25*s,-4*s*a);p['rift']=(0,.22*s,2*s);p['trail']=(.55*math.sin(q-1.1)*a,.43*math.sin(q-.7),13*math.sin(q-1)*a);p['core']=(0,-.25*math.sin(q-.3),2*s)
 elif m=='close':
  p['body']=(.5*q if side else 0,.35*q*d if not side else 0,4*q if side else 0);p['upper']=(0,.9*q,3*q);p['left']=(.45*q,-.2*q,-9*q);p['right']=(-.45*q,-.2*q,9*q);p['rift']=(.2*q if side else 0,.4*q,3*q);p['core']=(0,.15*q,2*q);p['trail']=(-.45*q if side else 0,.5*q,10*q)
 elif m=='bite':
  p['body']=(.75*q if side else 0,.55*q*d if not side else 0,-3*q if side else 0);p['upper']=(0,-1.7*q,-8*q);p['left']=(-.9*q,.7*q,11*q);p['right']=(.9*q,.65*q,-11*q);p['rift']=(.45*q if side else 0,0,0);p['core']=(.2*q if side else 0,.25*q,3*q);p['trail']=(-1*q if side else 0,.65*q,15*q)
 elif m=='hurt':
  p['body']=(-.3*q if side else 0,.4*q,7*q);p['upper']=(0,-.8*q,-12*q);p['left']=(-.8*q,.4*q,-17*q);p['right']=(.8*q,.4*q,14*q);p['rift']=(0,.3*q,7*q);p['trail']=(0,0,-17*q)
 elif m=='death':
  p['body']=(0,6.0*q,7*q);p['upper']=(0,2.5*q,-13*q);p['left']=(1.1*q,1.4*q,30*q);p['right']=(-1.1*q,1.4*q,-30*q);p['rift']=(0,1.5*q,11*q);p['trail']=(1.2*q,-.1*q,22*q);p['core']=(0,1.4*q,-9*q)
 elif m=='ink_anchor':
  # Existing native anchor targeting drives gameplay; this is only a visual
  # contraction candidate until the public runtime provides that event.
  p['upper']=(0,.65*q,4*q);p['left']=(.55*q,-.1*q,-6*q);p['right']=(-.55*q,-.1*q,6*q);p['core']=(.4*q if side else 0,.5*q*d if not side else 0,3*q);p['trail']=(-.4*q if side else 0,.4*q,10*q);p['rift']=(0,.3*q,2*q)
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
clip('windup',17,40,False,[(f,t('close',q))for f,q in[(0,0),(4,.25),(8,.5),(12,.75),(16,1)]])
clip('attack',17,40,False,[(0,t('close',1)),(3,t('bite',.8)),(5,t('bite',1)),(9,t('bite',.7)),(12,t('close',.5)),(16,t('close',0))])
clip('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.22),(16,0)]])
clip('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.26),(8,.57),(12,.83),(16,1)]])
clip('ink_anchor',17,28,False,[(f,t('ink_anchor',q))for f,q in[(0,0),(4,.55),(8,1),(12,.55),(16,0)]])
(root/'creature.json').write_text(json.dumps({'version':1,'density':4,'parts':parts,'views':views,'clips':clips},indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'three independent original chalk/ink component sheets, native fixed root and untouched fallback','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*-atlas.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 known=set()
 for b in rows:assert b['id']not in known and(b['parent']in known or b['id']=='root');known.add(b['id'])
 assert all(k['bone']in known and k['bone']!='root'for c in clips for k in c['keys']if k.get('view')in[None,v])
print('eraser candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
