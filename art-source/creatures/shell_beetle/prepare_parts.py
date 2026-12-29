"""Shell-beetle specific source cutouts, atlas and authored keyframes.
No runtime rendering, sampling, factory registration or battle behavior."""
from PIL import Image,ImageFilter
from pathlib import Path
import json, hashlib, math, sys
root=Path(__file__).parent; src=root/'source'; piece=src/'pieces';piece.mkdir(exist_ok=True);D=4
names=['abdomen','shellL','shellR','head','horn','antenna','upper','lower','thorax']
bounds={
'down':[(117,102,390,393),(504,75,738,429),(927,78,1158,429),(141,513,372,714),(615,507,699,714),(960,543,1185,687),(135,855,351,1062),(546,840,720,1098),(855,837,1203,1044)],
'right':[(90,81,423,300),(555,66,885,315),(1086,66,1440,312),(141,399,384,600),(672,417,858,597),(1113,417,1374,591),(126,729,396,927),(609,726,885,945),(1056,681,1422,951)],
'up':[(123,150,408,405),(549,75,762,459),(897,75,1113,459),(153,567,369,744),(567,546,666,747),(915,591,1101,729),(132,897,360,1089),(540,858,648,1143),(831,870,1179,1092)]}
# world w/h and source-local pivot fractions
dims={
'down':[(12,13,.5,.5),(7.1,13.5,.96,.52),(7.1,13.5,.04,.52),(6.6,5.6,.5,.45),(2.3,4.3,.5,.87),(3.8,2.5,.12,.82),(3.7,3.3,.82,.18),(3,3.9,.73,.14),(9.5,5.8,.5,.44)],
'right':[(15,9,.5,.5),(11.3,8.4,.54,.5),(12,8.5,.48,.5),(6.9,5.7,.35,.5),(3.8,3.2,.22,.79),(3.7,2.6,.13,.82),(3.6,2.9,.17,.39),(3.5,2.6,.12,.28),(8.7,6.1,.50,.45)],
'up':[(12,12.7,.5,.5),(7.1,13.5,.96,.52),(7.1,13.5,.04,.52),(6.6,5.5,.5,.55),(2.4,4.0,.5,.85),(3.5,2.4,.11,.83),(3.6,3.2,.82,.31),(2.7,3.9,.48,.13),(9.3,5.8,.5,.46)]}
pack={};meta={}
for v in bounds:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,d in zip(names,bounds[v],dims[v]):
  x0,y0,x1,y1=bb;rect=(max(0,x0-5),max(0,y0-5),min(im.width,x1+5),min(im.height,y1+5))
  im0=im.crop(rect);im0.putalpha(im0.getchannel('A').point(lambda a:0 if a<=8 else a));f=piece/f'{v}-{n}.png';im0.save(f,optimize=True)
  for scale,suffix in ((1,''),(.83,'_far')) if v=='right' and n in ['upper','lower'] else ((1,''),):
   w,h,px,py=d;w=round(w*D*scale);h=round(h*D*scale);i=Image.new('RGBA',(w+4,h+4));paint=im0.resize((w,h),Image.Resampling.LANCZOS);r,g,b,a=paint.split()
   # Material midtones for the actual night scene; keep source alpha, geometry and shadows.
   lut=[round(255*(q/255)**0.72) for q in range(256)]
   paint=Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a));i.alpha_composite(paint,(2,2));k=v+'_'+n+suffix
   pack[k]=(i,round(2+w*px,2),round(2+h*py,2));meta[k]={'source':str(f.relative_to(root)),'crop':rect,'pivot':[round(2+w*px,2),round(2+h*py,2)],'density':4}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/shell_beetle.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((64,10),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.7)).point(lambda a:round(a*.25))
sh=Image.new('RGBA',(68,14));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2))
meta['shadow']={'source':'existing shell_beetle first frame alpha projected, fixed ground','pivot':[34,7]}
cell=64; cols=6; atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+18));parts={}
for i,(key,(img,x,y)) in enumerate(pack.items()):
 assert img.width<=cell and img.height<=cell
 ix=i%cols*cell;iy=i//cols*cell;atlas.alpha_composite(img,(ix,iy));parts[key]={'x':ix,'y':iy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
iy=atlas.height-18;atlas.alpha_composite(sh,(0,iy));parts['shadow']={'x':0,'y':iy,'width':68,'height':14,'pivotX':34,'pivotY':7}
atlas.save(root/'parts.png',optimize=True)
legs=[f'{s}{i}' for s in 'LR' for i in range(3)]
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('body','root',0,-8.3)
 N('belly','body',0,0,0,'abdomen')
 if v=='right':
  for n in legs:
   far=n.startswith('L');x=(-5.5,0,5.4)[int(n[1])]+(.6 if far else 0);y=.9 if far else 3.0;z=-6 if far else 4
   N(n+'U','body',x,y,z,'upper'+('_far' if far else ''),angle=50)
   N(n+'L',n+'U',2.0 if far else 2.4,.7,z+.1,'lower'+('_far' if far else ''),angle=8)
  N('elytraL','body',-.8,-2.1,1,'shellL');N('elytraR','body',-.35,.5,3,'shellR')
  N('thorax','body',4.5,-.7,5,'thorax')
  N('head','thorax',3.3,.9,6,'head');N('horn','head',3.1,-1.6,8,'horn')
  N('antL','head',1.4,-2.2,5,'antenna',angle=-48);N('antR','head',1.8,1.6,7,'antenna',angle=-12)
 else:
  up=v=='up'
  for n in legs:
   idx=int(n[1]);left=n.startswith('L');x=(-1 if left else 1)*(5.2 if idx==1 else 4.9)
   y=(-4.5,-.4,3.5)[idx];z=-3 if y<0 else 4
   # Mirrored local socket and mirrored child offset, not a second camera mirror.
   N(n+'U','body',x,y,z,'upper',angle=(-20 if left else 20) if idx==0 else (9 if left else -9) if idx==2 else 0,flip=not left)
   N(n+'L',n+'U',-2.0 if left else 2.0,2,z+.1,'lower',angle=8 if left else -8,flip=not left)
  N('elytraL','body',-.1,-.6,2,'shellL');N('elytraR','body',.1,-.6,3,'shellR')
  N('thorax','body',0,-4.9 if up else 4.9,5,'thorax')
  N('head','thorax',0,-2.8 if up else 2.2,6,'head')
  N('horn','head',0,0 if up else 1.2,8,None if up else 'horn',angle=180 if up else 0)
  N('antL','head',-2,-.8 if up else .1,7,'antenna',angle=-105 if up else 135,flip=True)
  N('antR','head',2,-.8 if up else .1,7,'antenna',angle=-65 if up else 55)
 return rows
views={v:view(v) for v in ('down','right','up')};keys_ids=[n['id'] for n in views['right'] if n['id']!='root'];clips=[]
def P(v,mode,q):
 p={k:(0,0,0) for k in keys_ids}
 if mode=='idle':
  p['body']=(0,.15*math.sin(q),0);p['antL']=(0,0,11*math.sin(q));p['antR']=(0,0,-11*math.sin(q+.9));p['head']=(0,.18*math.sin(q),0)
 elif mode=='walk':
  p['body']=(0,.24*math.sin(q*2),0);p['antL']=(0,0,8*math.sin(q));p['antR']=(0,0,8*math.sin(q+1.7))
  for l in legs:
   s=math.sin(q+math.pi*((int(l[1])+(l[0]=='R'))%2));lift=max(0,s)
   p[l+'U']=(0,0,13*s if v=='right' else 8*s*(1 if l[0]=='L' else -1));p[l+'L']=(0,-.3*lift,-13*lift)
 elif mode=='windup':
  p['body']=(0,.75*q,0);p['head']=(-.65*q if v=='right' else 0,(-.6 if v=='down' else .6 if v=='up' else -.2)*q,0);p['antL']=(0,0,-14*q);p['antR']=(0,0,14*q)
  p['elytraL']=(.17*q,0,-2*q);p['elytraR']=(-.17*q,0,2*q)
  for l in legs:p[l+'U']=(0,0,(-6 if l[0]=='L' else 6)*q);p[l+'L']=(0,-.25*q,8*q)
 elif mode=='attack':
  p['body']=(0,-1.25*q,0);p['thorax']=(.5*q if v=='right' else 0,0,0);p['head']=(.4*q if v=='right' else 0,0,-5*q if v=='right' else 0);p['antL']=(0,0,16*q);p['antR']=(0,0,-16*q)
  # Reveal actual ochre belly under iridescent panels at contact.
  if v=='right':p['elytraL']=(-.5*q,-1.5*q,-13*q);p['elytraR']=(-.4*q,1.05*q,12*q)
  else:p['elytraL']=(-1.5*q,-.5*q,-12*q);p['elytraR']=(1.5*q,-.5*q,12*q)
  for l in legs:p[l+'U']=(0,0,10*q*(1 if int(l[1])==2 else -1));p[l+'L']=(0,-.25*q,-12*q)
 elif mode=='hurt':
  p['body']=(-.35*q if v=='right' else 0,.2*q,3*q);p['elytraL']=(-.5*q,0,-5*q);p['elytraR']=(.5*q,0,6*q);p['antL']=(0,0,14*q);p['antR']=(0,0,-17*q)
  for l in legs:p[l+'U']=(0,0,8*q);p[l+'L']=(0,-.2*q,-10*q)
 elif mode=='death':
  p['body']=(0,3.8*q,18*q);p['elytraL']=(-1.7*q,.35*q,-15*q);p['elytraR']=(1.7*q,.15*q,13*q);p['head']=(0,1.0*q,9*q);p['antL']=(0,0,-25*q);p['antR']=(0,0,25*q)
  for l in legs:p[l+'U']=(0,0,(18 if l[0]=='L' else -18)*q);p[l+'L']=(0,-.8*q,45*q)
 elif mode=='guard':
  p['elytraL']=(.35*q,.12*q,3*q);p['elytraR']=(-.35*q,-.1*q,-3*q);p['body']=(0,.15*q,0);p['head']=(0,-.25*q,0)
 return p
def t(mode,q):return {v:P(v,mode,q) for v in views}
def make(name,frames,fps,loop,poses):
 keys=[]
 for bone in keys_ids:
  tracks={v:[(f,tuple(round(z,3) for z in pose[v][bone])) for f,pose in poses] for v in views}
  shared=len({tuple(z) for z in tracks.values()})==1
  for v,track in ({'*':next(iter(tracks.values()))} if shared else tracks).items():
   if all(a==b==c==0 for _,(a,b,c) in track):continue
   for f,(a,b,c) in track:
    k={'bone':bone,'frame':f,'x':a,'y':b,'angle':c}
    if v!='*':k['view']=v
    keys.append(k)
 assert keys;clips.append({'id':name,'frames':frames,'fps':fps,'loop':loop,'keys':keys})
for mode,fps in [('idle',20),('walk',32)]:
 make(mode,16,fps,True,[(f,t(mode,2*math.pi*f/15)) for f in (0,4,8,12,15)])
make('windup',17,16/.60,False,[(0,t('windup',0)),(4,t('windup',.28)),(8,t('windup',.6)),(12,t('windup',.84)),(16,t('windup',1))])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('attack',.2)),(8,t('attack',.6)),(11,t('attack',.88)),(12,t('attack',1)),(14,t('attack',.42)),(16,t('attack',0))])
make('hurt',17,16/.24,False,[(0,t('hurt',0)),(4,t('hurt',1)),(8,t('hurt',-.4)),(12,t('hurt',.2)),(16,t('hurt',0))])
make('death',17,24,False,[(0,t('death',0)),(4,t('death',.3)),(8,t('death',.55)),(12,t('death',.85)),(16,t('death',1))])
make('guard_tremble',17,40,False,[(0,t('guard',0)),(3,t('guard',1)),(6,t('guard',-.7)),(10,t('guard',.35)),(16,t('guard',0))])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips};(root/'creature.json').write_text(json.dumps(rig,ensure_ascii=False,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'source art crop/author data only; packed material midtone gamma 0.72; alpha unchanged','parts':meta,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest() for f in [*src.glob('*-atlas.png'),*piece.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for name,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(name,bb,c.size)
 assert 0<=p['pivotX']<=p['width'] and 0<=p['pivotY']<=p['height']
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id'] not in seen and (b['parent'] in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone'] in seen and k['bone']!='root' for c in clips for k in c['keys'] if k.get('view') in [None,v])
print('beetle candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
