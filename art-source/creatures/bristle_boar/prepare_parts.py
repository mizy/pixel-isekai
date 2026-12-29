"""Bristle-boar art asset packaging only. The game factory owns pose playback,
resource registration, rendering and acceptance. This does not run a rig."""
from PIL import Image, ImageDraw, ImageFilter
from pathlib import Path
import json, math, hashlib
root=Path(__file__).parent
source=root/'source'; pieces=source/'pieces'; pieces.mkdir(exist_ok=True)
D=4
names=['shoulder','pelvis','head','muzzle','tusk','forelock','midspine','rearspine','fore_upper','fore_lower','hind_upper','hind_lower']
# Alpha-connected component bounds on each original, manually reviewed.
bounds={
'right':[(42,48,348,348),(387,45,696,351),(744,45,1074,339),(1206,117,1380,300),(96,432,288,639),(378,426,678,648),(723,411,1107,648),(1173,480,1407,624),(72,714,291,1035),(432,723,612,1050),(750,711,1041,1032),(1152,717,1350,1047)],
'down':[(63,36,375,345),(426,39,693,336),(768,15,1077,345),(1167,117,1344,315),(114,435,294,636),(411,417,687,624),(753,393,1089,642),(1161,456,1398,624),(96,690,306,1023),(459,705,615,1050),(765,693,1029,1041),(1170,699,1362,1059)],
'up':[(57,33,348,360),(393,33,705,363),(774,36,1068,357),(1191,108,1353,291),(138,444,267,630),(375,429,654,645),(717,411,1095,663),(1164,486,1374,636),(84,708,294,1050),(429,720,597,1056),(747,699,1026,1050),(1155,711,1347,1062)]}
# Measured logical painted extent and attachment location relative to crop,
# not the full texture region including its retained transparent gutter.
sizes={
'right':[(11.5,11.5,.47,.5),(10.8,10.8,.50,.5),(10.5,9.3,.32,.59),(5.2,5.1,.17,.54),(3.5,3.8,.17,.84),(5.4,4.2,.58,.82),(8.7,4.5,.55,.80),(5.8,3.8,.53,.80),(5.4,5.8,.50,.13),(4.1,4.3,.50,.13),(5.8,5.3,.5,.11),(4.2,4.2,.53,.13)],
'down':[(13,11.8,.5,.52),(11.5,10.7,.5,.55),(11.2,10,.50,.37),(6.4,5.9,.5,.28),(3.6,4.0,.16,.84),(6.7,4.4,.5,.82),(8.5,5.1,.5,.80),(5.8,3.9,.5,.80),(4.4,5.8,.51,.14),(3.3,4.9,.51,.13),(4.8,5.8,.5,.12),(3.7,4.8,.53,.13)],
'up':[(11.8,11.5,.5,.5),(13.1,11.8,.50,.52),(10.9,10.0,.5,.6),(5.6,4.6,.5,.5),(2.6,3.2,.21,.84),(5.8,4.3,.55,.81),(8.7,4.7,.53,.82),(5.7,3.8,.53,.80),(4.4,5.6,.5,.13),(3.5,4.6,.5,.13),(5.1,6.0,.5,.12),(3.9,5.0,.52,.13)]}
packed={}; provenance={}; originals={}
for view in ('down','right','up'):
 im=Image.open(source/f'{view}-atlas.png').convert('RGBA')
 for idx,(name,box,spec) in enumerate(zip(names,bounds[view],sizes[view])):
  x0,y0,x1,y1=box
  # Enlarge by 5 pixels without invading another reviewed alpha component.
  rect=(max(0,x0-5),max(0,y0-5),min(im.width,x1+5),min(im.height,y1+5))
  part=im.crop(rect)
  alpha=part.getchannel('A');part.putalpha(alpha.point(lambda a:0 if a<=8 else a))
  path=pieces/f'{view}-{name}.png';part.save(path,optimize=True)
  originals[(view,name)]=part
  w,h,px,py=spec
  def scaled(tag,scale=1):
   ww,hh=round(w*D*scale),round(h*D*scale)
   img=Image.new('RGBA',(ww+4,hh+4));paint=part.resize((ww,hh),Image.Resampling.LANCZOS)
   # Lift painted midtones in real game night scenes without emissive color,
   # artificial outline, altered alpha or another effect. Original remains.
   r,g,b,a=paint.split();lut=[round(255*(v/255)**.82) for v in range(256)];paint=Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a));img.alpha_composite(paint,(2,2))
   packed[tag]=(img,round(2+ww*px,2),round(2+hh*py,2))
   provenance[tag]={'source':str(path.relative_to(root)),'sourceRect':rect,'density':D,'paintedSizePx':[ww,hh],'pivot':[round(2+ww*px,2),round(2+hh*py,2)]}
  scaled(view+'_'+name)
  if name in ['fore_upper','fore_lower','hind_upper','hind_lower'] and view=='right': scaled(view+'_'+name+'_far',.82)
# Static contact shadow derived from the old game's actual user-provided boar
# silhouette, compressed onto the root plane; never an animated special effect.
legacy=root.parents[2]/'public/assets/monsters/bristle_boar.png'
old=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A')
old=old.crop(old.getbbox()).resize((74,11),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(2.0)).point(lambda a:round(a*.24))
sh=Image.new('RGBA',(78,17));shade=Image.new('RGBA',old.size,(6,8,16,0));shade.putalpha(old);sh.alpha_composite(shade,(2,2))
packed['shadow']=(sh,39,8.5)
provenance['shadow']={'source':'public/assets/monsters/bristle_boar.png old first frame alpha projection; static ground root','density':D,'pivot':[39,8.5]}
# Pack exact small source-pixel regions on a grid with transparent gutters;
# no atlas schema or game renderer code is duplicated.
cell=64; cols=8; atlas=Image.new('RGBA',(cols*cell,((len(packed)+cols-1)//cols)*cell))
parts={}
for i,(key,(img,px,py)) in enumerate(packed.items()):
 if key=='shadow': continue
 assert img.width<=cell and img.height<=cell,(key,img.size)
 x=i%cols*cell;y=i//cols*cell;atlas.alpha_composite(img,(x,y))
 parts[key]={'x':x,'y':y,'width':img.width,'height':img.height,'pivotX':px,'pivotY':py}
# Dedicated non-overlapping bottom strip for wider shadow.
w,h=atlas.size;canvas=Image.new('RGBA',(w,h+24));canvas.alpha_composite(atlas)
canvas.alpha_composite(sh,(0,h));parts['shadow']={'x':0,'y':h,'width':sh.width,'height':sh.height,'pivotX':39,'pivotY':8.5}
canvas.save(root/'parts.png',optimize=True)
# Bind pose in source-specific local world coordinates.
def make_view(v):
 rows=[]
 def node(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  b={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part: b['part']=part if part=='shadow' else v+'_'+part
  rows.append(b)
 node('root',None,z=-30,part='shadow')
 node('body','root',0,-10.8,z=0)
 if v=='right':
  shoulder=(3.2,-.6);hip=(-4.2,.1);head=(4.4,-.7);muzzle=(4.2,2.4)
  node('pelvis','body',*hip,z=1,part='pelvis')
  node('shoulder','body',*shoulder,z=3,part='shoulder')
  # Anatomical near/far shoulder and hip limbs use independently scaled parts.
  for name,parent,x,y,z,far,kind in [('FL','shoulder',2.3,2.4,-5,True,'fore'),('HL','pelvis',1.3,1.9,-6,True,'hind'),('FR','shoulder',.1,4.1,6,False,'fore'),('HR','pelvis',-1.7,3.8,5,False,'hind')]:
   ext='_far' if far else '';node(name+'U',parent,x,y,z,kind+'_upper'+ext,angle=-6 if kind=='hind' else 0)
   node(name+'L',name+'U',.0,3.1 if far else 3.6,z+.1,kind+'_lower'+ext,angle=4 if kind=='hind' else 0)
  node('head','shoulder',*head,z=8,part='head')
  node('tuskL','head',4.2,2.8,z=7,part='tusk',angle=-9)
  node('muzzle','head',*muzzle,z=9,part='muzzle')
  node('tuskR','head',3.9,3.3,z=10,part='tusk',angle=4)
  node('spineRear','pelvis',-1.7,-3.7,z=4,part='rearspine')
  node('spineMid','body',.1,-5.6,z=5,part='midspine')
  node('spineFront','head',-.7,-3.5,z=11,part='forelock')
 elif v=='down':
  node('pelvis','body',0,-3,z=-1,part='pelvis')
  node('shoulder','body',0,1.2,z=3,part='shoulder')
  for name,parent,x,y,z,kind,flip in [('HL','pelvis',-4.4,1,-5,'hind',True),('HR','pelvis',4.4,1,-5,'hind',False),('FL','shoulder',-4.6,2,6,'fore',True),('FR','shoulder',4.6,2,6,'fore',False)]:
   node(name+'U',parent,x,y,z,kind+'_upper',angle=5 if flip else -5,flip=flip)
   node(name+'L',name+'U',0,3.8,z+.1,kind+'_lower',angle=0,flip=flip)
  node('head','shoulder',0,2.4,z=9,part='head')
  node('tuskL','head',-2.7,3.4,z=11,part='tusk',angle=-7,flip=True)
  node('muzzle','head',0,3.1,z=10,part='muzzle')
  node('tuskR','head',2.7,3.4,z=11,part='tusk',angle=7)
  node('spineRear','pelvis',0,-3.9,z=1,part='rearspine')
  node('spineMid','body',0,-4.7,z=4,part='midspine')
  node('spineFront','head',0,-3.8,z=10,part='forelock')
 else:
  node('shoulder','body',0,-2.9,z=1,part='shoulder')
  node('pelvis','body',0,1.7,z=6,part='pelvis')
  for name,parent,x,y,z,kind,flip in [('FL','shoulder',-4.2,1,-6,'fore',True),('FR','shoulder',4.2,1,-6,'fore',False),('HL','pelvis',-4.4,2,8,'hind',True),('HR','pelvis',4.4,2,8,'hind',False)]:
   node(name+'U',parent,x,y,z,kind+'_upper',angle=4 if flip else -4,flip=flip)
   node(name+'L',name+'U',0,3.8,z+.1,kind+'_lower',angle=0,flip=flip)
  node('head','shoulder',0,-3.2,z=0,part='head')
  # The backs of ears and mane are visible. Keep hidden joints for shared
  # motion topology; never draw a face, nostrils or front-side tusk.
  node('tuskL','head',-2,1,z=0)
  node('muzzle','head',0,-2,z=0)
  node('tuskR','head',2,1,z=0)
  node('spineRear','pelvis',0,-3.3,z=10,part='rearspine')
  node('spineMid','body',0,-4.7,z=9,part='midspine')
  node('spineFront','head',0,-2.9,z=2,part='forelock')
 return rows
views={v:make_view(v) for v in ('down','right','up')}
# Only author boar keyframe DATA. The existing factory's native interpolation,
# art loading, world orientation and animation clock evaluate these later.
legids=['FL','FR','HL','HR']
bodyrows=['body','shoulder','pelvis','head','muzzle','tuskL','tuskR','spineFront','spineMid','spineRear']
clips=[]
def clip(name,frames,fps,loop,keyframes):
 keys=[]
 # Omit entirely motionless tracks and share truly identical directional
 # trajectories. Keep endpoints (including zero offsets) for every live track.
 for bone in bodyrows+[l+s for l in legids for s in 'UL']:
  trajectories={v:[(i,tuple(round(x,3) for x in poses[v][bone])) for i,poses in keyframes] for v in views}
  shared = len({tuple(t) for t in trajectories.values()})==1
  tracks={'*':next(iter(trajectories.values()))} if shared else trajectories
  for v,track in tracks.items():
   if all(x==y==a==0 for _,(x,y,a) in track):continue
   for i,(x,y,angle) in track:
    row={'bone':bone,'frame':i,'x':x,'y':y,'angle':angle}
    if v!='*':row['view']=v
    keys.append(row)
 assert keys
 clips.append({'id':name,'frames':frames,'fps':fps,'loop':loop,'keys':keys})
def blank():return {k:(0,0,0) for k in bodyrows+[l+s for l in legids for s in 'UL']}
def posture(v,mode,q,frame=0):
 p=blank()
 # q positive means shift weight and compress the boar toward the attack.
 forward=(q*.75,0) if v=='right' else (0,q*.45 if v=='down' else -q*.45)
 pitch= -1 if v=='right' else 0
 if mode=='idle':
  b=math.sin(q);p['body']=(0,.25*b,0);p['head']=(0,.45*b,2.5*b if v=='right' else 0);p['muzzle']=(0,.35*math.sin(q+.4),0);p['spineFront']=(0,0,4*math.sin(q-.35));p['spineMid']=(0,0,2*math.sin(q-.9));p['spineRear']=(0,0,1.3*math.sin(q-1.4))
 elif mode=='walk':
  t=q;s=math.sin(t);p['body']=(0,.40*abs(s),0);p['shoulder']=(0,-.28*s,3*s if v=='right' else 0);p['pelvis']=(0,.28*s,-3*s if v=='right' else 0);p['head']=(0,.22*s,2*s if v=='right' else 0)
  for n in legids:
   phase=t+(0 if n in ['FL','HR'] else math.pi);g=math.sin(phase);lift=max(0,math.cos(phase))
   if v=='right':
    p[n+'U']=(0,0,14*g);p[n+'L']=(0,-.10*lift,-17*lift-6*g)
   else:
    # Front/back foreshortening: stagger lift vertically, slightly roll out.
    p[n+'U']=(0,-.65*lift,((-1 if n.endswith('L') else 1)*6*g))
    p[n+'L']=(0,-.45*lift,-4*g)
  p['spineFront']=(0,0,4*math.sin(t-.4));p['spineMid']=(0,0,3*math.sin(t-.9));p['spineRear']=(0,0,3*math.sin(t-1.4))
 elif mode=='charge':
  p['body']=(forward[0],1.2*q,0);p['shoulder']=(0, .6*q, -4*q if v=='right' else 0);p['pelvis']=(0,-.35*q,6*q if v=='right' else 0)
  p['head']=(.45*q if v=='right' else 0,1.6*q,13*q if v=='right' else 0)
  p['muzzle']=(0,.25*q,0);p['spineFront']=(0,0,-8*q);p['spineMid']=(0,0,-5*q);p['spineRear']=(0,0,-3*q)
  for n in legids:
   fore=n.startswith('F')
   p[n+'U']=(0,0,((-16 if fore else 18)*q) if v=='right' else (6 if n.endswith('L') else -6)*q)
   p[n+'L']=(0,-.5*q,(23 if fore else -20)*q if v=='right' else 5*q)
  scrape=math.sin(frame*math.pi/4)*q
  p['FRU']=(0,0,p['FRU'][2]+7*scrape);p['FRL']=(0,-.5*q-.5*abs(scrape),p['FRL'][2]-8*scrape)
 elif mode=='impact':
  # Real motion advances the root in gameplay, never in the art. Only axial
  # compression/limb release and subtle relative head extension.
  p['body']=(forward[0]*.8,-.7*q,0);p['shoulder']=(0,-.15*q,7*q if v=='right' else 0);p['pelvis']=(0,.25*q,-6*q if v=='right' else 0)
  p['head']=(.5*q if v=='right' else 0,-.5*q,-5*q if v=='right' else 0);p['muzzle']=(0,.25*q,0)
  for n in legids:
   fore=n.startswith('F')
   p[n+'U']=(0,-.25*q,(20 if fore else -25)*q if v=='right' else (8 if n.endswith('L') else -8)*q)
   p[n+'L']=(0,-.5*q,(-35 if fore else 17)*q if v=='right' else -7*q)
  p['spineFront']=(0,0,-8*q);p['spineMid']=(0,0,-6*q);p['spineRear']=(0,0,-4*q)
 elif mode=='hurt':
  p['body']=(-.55*q if v=='right' else 0,.4*q,(-4 if v=='right' else 2)*q);p['shoulder']=(0,1*q,4*q);p['head']=(0,-.55*q,-9*q);p['spineFront']=(0,0,12*q);p['spineMid']=(0,0,7*q)
  for n in legids:p[n+'U']=(0,0,(-6 if n.startswith('F') else 5)*q);p[n+'L']=(0,-.15*q,6*q)
 elif mode=='death':
  p['body']=(0,4.7*q,(-9 if v=='right' else 5)*q);p['shoulder']=(0,1.8*q,8*q if v=='right' else 0);p['pelvis']=(0,.6*q,-3*q);p['head']=(0,1.6*q,13*q if v=='right' else 0)
  for n in legids:
   f=n.startswith('F');p[n+'U']=(0,0,(40 if f else -24)*q if v=='right' else (15 if n.endswith('L') else -15)*q);p[n+'L']=(0,-1.2*q,(-72 if f else 36)*q if v=='right' else -18*q)
  p['spineFront']=(0,0,8*q);p['spineMid']=(0,0,6*q);p['spineRear']=(0,0,3*q)
 elif mode=='stop':
  p['body']=(-.3*q if v=='right' else 0,.6*q,2*q if v=='right' else 0);p['head']=(0,1.2*q,-8*q if v=='right' else 0)
  for n in legids:
   p[n+'U']=(0,0,(10 if n.startswith('F') else -8)*q);p[n+'L']=(0,-.15*q,-12*q)
 return p
def three(mode,q,frame=0):return {v:posture(v,mode,q,frame) for v in views}
for mode,fps in [('idle',20),('walk',32)]:
 clip(mode,16,fps,True,[(f,three(mode,2*math.pi*f/15)) for f in (0,4,8,12,15)])
clip('windup',17,16/.75,False,[(f,three('charge',q,f)) for f,q in [(0,0),(4,.35),(8,.6),(12,.85),(16,1)]])
clip('attack',17,40,False,[(0,three('charge',1,16)),(3,three('impact',.3)),(7,three('impact',.75)),(11,three('impact',.91)),(12,three('impact',1)),(14,three('stop',.45)),(16,three('impact',0))])
clip('hurt',17,16/.24,False,[(0,three('hurt',0)),(4,three('hurt',1)),(8,three('hurt',.5)),(12,three('hurt',.2)),(16,three('hurt',0))])
clip('death',17,24,False,[(0,three('death',0)),(4,three('death',.23)),(8,three('death',.55)),(12,three('death',.85)),(16,three('death',1))])
clip('crash_stop',17,32,False,[(0,three('impact',.75)),(4,three('stop',1)),(8,three('stop',.6)),(12,three('stop',.2)),(16,three('stop',0))])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips}
(root/'creature.json').write_text(json.dumps(rig,ensure_ascii=False,indent=2)+'\n')
(root/'source/part-provenance.json').write_text(json.dumps({'scope':'original authored crop, logical dimensions, local pivots and body material midtone gamma .82 (alpha unchanged)','generatedSource':{v:f'{v}-atlas.png' for v in bounds},'parts':provenance,'sha256':{p.relative_to(root).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in [*source.glob('*-atlas.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},ensure_ascii=False,indent=2)+'\n')
# Small source package audit. No native game/factory claim.
for name,p in parts.items():
 r=canvas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']))
 a=r.getchannel('A')
 # Source edge has at least 1 fully transparent pixel on each border.
 b=a.getbbox();assert b and b[0]>=1 and b[1]>=1 and b[2]<r.width and b[3]<r.height,(name,b,r.size)
 assert 0<=p['pivotX']<=p['width'] and 0<=p['pivotY']<=p['height']
for v,rows in views.items():
 known=set()
 for n in rows:
  assert n['id'] not in known
  assert (n['parent'] is None and n['id']=='root')or n['parent'] in known
  if 'part' in n:assert n['part'] in parts
  known.add(n['id'])
 for c in clips:
  for k in c['keys']:
   if k.get('view') in [None,v]:assert k['bone'] in known and k['bone']!='root'
print('boar candidate',len(parts),'parts',[(v,len(rows))for v,rows in views.items()],[(c['id'],c['frames'])for c in clips],canvas.size)
