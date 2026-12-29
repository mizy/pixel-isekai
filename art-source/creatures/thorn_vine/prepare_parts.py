"""Thorn-vine source textures & authored bone data only, no runtime/factory copy."""
from PIL import Image,ImageFilter
from pathlib import Path
import json,hashlib,math,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['trunk','mid','tip','head','branch','bud','crown','leg','foot']
boxes={
'down':[(69,87,402,369),(564,105,759,369),(963,36,1188,396),(123,471,345,762),(504,507,777,753),(972,528,1152,726),(93,927,390,1104),(558,864,708,1116),(933,945,1179,1110)],
'right':[(66,66,366,369),(537,63,738,366),(939,18,1197,369),(87,450,336,753),(492,483,795,726),(993,504,1167,702),(105,906,363,1083),(540,852,726,1137),(927,918,1185,1116)],
'up':[(78,87,411,378),(558,75,750,387),(948,48,1170,396),(111,480,357,756),(510,474,795,747),(960,522,1125,726),(96,927,357,1110),(549,849,741,1167),(909,927,1203,1125)]}
spec={
'down':[(9.5,8.5,.5,.47),(3.7,5.0,.50,.82),(4.5,6.4,.5,.85),(7.2,8.3,.50,.66),(4.8,4.2,.79,.5),(3.3,3.8,.5,.82),(5.2,3.6,.5,.80),(3.3,5.0,.48,.18),(5.4,2.8,.48,.22)],
'right':[(9.2,9.0,.5,.48),(3.7,5.0,.50,.82),(4.5,6.4,.5,.85),(7.0,8.3,.38,.65),(4.9,4.3,.18,.50),(3.3,3.8,.5,.82),(5.2,3.6,.5,.80),(3.4,5.0,.48,.18),(5.3,2.9,.48,.22)],
'up':[(9.5,8.5,.5,.47),(3.7,5.0,.50,.82),(4.5,6.4,.5,.85),(7.2,8.3,.5,.66),(4.8,4.2,.18,.5),(3.3,3.8,.5,.82),(5.2,3.6,.5,.80),(3.3,5.0,.48,.18),(5.4,2.8,.48,.22)]}
pack={};prov={}
for v in boxes:
 raw0=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,sp in zip(names,boxes[v],spec[v]):
  chosen=raw0;source_file=f'{v}-atlas.png'
  if v=='up' and n=='head':
   # First generated rear atlas incorrectly painted eyes. Preserve it as a
   # raw source, but use the independently corrected eye-free bark head.
   chosen=Image.open(src/'up-head-corrected.png').convert('RGBA');source_file='up-head-corrected.png'
   bb=chosen.getchannel('A').point(lambda a:255 if a>48 else 0).getbbox()
  x0,y0,x1,y1=bb;r=(max(0,x0-5),max(0,y0-5),min(chosen.width,x1+5),min(chosen.height,y1+5))
  raw=chosen.crop(r);raw.putalpha(raw.getchannel('A').point(lambda a:0 if a<=8 else a));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  for scale,suffix in ((1,''),(.82,'_far')) if v=='right' and n in ('mid','tip','branch','leg','foot') else ((1,''),):
   w,h,px,py=sp;w=round(w*D*scale);h=round(h*D*scale);img=Image.new('RGBA',(w+4,h+4));paint=raw.resize((w,h),Image.Resampling.LANCZOS);r0,g0,b0,a0=paint.split();lut=[round(255*(q/255)**0.64) for q in range(256)];paint=Image.merge('RGBA',(r0.point(lut),g0.point(lut),b0.point(lut),a0));img.alpha_composite(paint,(2,2));k=v+'_'+n+suffix
   pack[k]=(img,round(2+w*px,2),round(2+h*py,2));prov[k]={'source':str(f.relative_to(root)),'original':source_file,'crop':r,'pivot':[round(2+w*px,2),round(2+h*py,2)]}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/thorn_vine.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((55,10),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.7)).point(lambda a:round(a*.25))
sh=Image.new('RGBA',(59,14));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'original old vine alpha projection static','pivot':[29.5,7]}
cell=52;cols=7;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+15));parts={}
for i,(key,(img,x,y)) in enumerate(pack.items()):
 assert max(img.size)<=cell,(key,img.size)
 xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(img,(xx,yy));parts[key]={'x':xx,'y':yy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
yy=atlas.height-15;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':59,'height':14,'pivotX':29.5,'pivotY':7};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('body','root',0,-7.8);N('trunk','body',0,.3,0,'trunk')
 for side,sg in [('L',-1),('R',1)]:
  far=v=='right' and side=='L';ext='_far' if far else '';z=-4 if far or v=='up' else 3
  N('root'+side,'body',sg*2.3,3.6 if not far else 2.0,z,'leg'+ext,angle=sg*9,flip=side=='L')
  N('foot'+side,'root'+side,sg*.2,2.4,z+.1,'foot'+ext,angle=-sg*9,flip=side=='L')
  # Three independent textured vine segments; visible lash stays body-local;
  # the remote locked ground eruption is drawn by the real game.
  arm_z=-3 if far or v=='up' else 4
  baseX=sg*2.8 if v!='right' else (-1.5 if far else 3.0)
  angle=sg*(106 if v=='down' else 103) if v!='right' else (-100 if far else 107)
  N('arm'+side+'Mid','body',baseX,-2.1 if not far else -3.0,arm_z,'mid'+ext,angle=angle,flip=False)
  N('arm'+side+'Tip','arm'+side+'Mid',0,-3.1,arm_z+.15,'tip'+ext,angle=sg*9)
  branchFlip=(side=='R') if v=='down' else (side=='L')
  N('arm'+side+'Leaf','arm'+side+'Tip',0,-4.3,arm_z+.25,'branch'+ext,angle=sg*8,flip=branchFlip)
 N('head','trunk',.4 if v=='right' else 0,-4.2,8 if v!='up' else 4,'head')
 N('crown','head',0,-3.3,9,'crown')
 N('bud','head',0,-3.4,10,'bud')
 return rows
views={v:view(v) for v in ('down','right','up')};ids=[n['id'] for n in views['right'] if n['id']!='root'];clips=[]
def P(v,mode,q):
 p={k:(0,0,0) for k in ids}
 if mode=='idle':
  p['body']=(0,.16*math.sin(q),0);p['crown']=(0,0,3*math.sin(q-.45));p['bud']=(0,.15*math.sin(q),2*math.sin(q-.65))
  for s,sg in [('L',-1),('R',1)]:
   p['arm'+s+'Mid']=(0,0,3*sg*math.sin(q));p['arm'+s+'Tip']=(0,0,4*sg*math.sin(q-.6));p['arm'+s+'Leaf']=(0,0,6*sg*math.sin(q-1))
 elif mode=='walk':
  p['body']=(0,.35*math.sin(q*2),1.2*math.sin(q));p['crown']=(0,0,4*math.sin(q-.7));p['bud']=(0,0,2*math.sin(q-.8))
  for s,sg,phase in [('L',-1,0),('R',1,math.pi)]:
   t=math.sin(q+phase);p['root'+s]=(0,-max(t,0)*.8,sg*10*t);p['foot'+s]=(0,-.22*max(t,0),-sg*8*t)
   p['arm'+s+'Mid']=(0,0,sg*9*t);p['arm'+s+'Tip']=(0,0,sg*7*math.sin(q+phase-.5));p['arm'+s+'Leaf']=(0,0,sg*5*math.sin(q+phase-.75))
 elif mode=='windup':
  p['body']=(0,.4*q,0);p['head']=(0,-.5*q,0);p['bud']=(0,-.35*q,0)
  for s,sg in [('L',-1),('R',1)]:
   p['arm'+s+'Mid']=(0,0,-sg*44*q);p['arm'+s+'Tip']=(0,0,-sg*13*q);p['arm'+s+'Leaf']=(0,0,-sg*8*q);p['root'+s]=(0,0,sg*8*q)
 elif mode=='attack':
  p['body']=(0,.7*q,0);p['head']=(0,.3*q,2*q);p['crown']=(0,0,-3*q);p['bud']=(0,0,4*q)
  for s,sg in [('L',-1),('R',1)]:
   # Body-local lash and vertical recoil only. Game uses immutable remote lock.
   p['arm'+s+'Mid']=(0,0,sg*41*q);p['arm'+s+'Tip']=(0,0,sg*31*q);p['arm'+s+'Leaf']=(0,0,sg*13*q)
 elif mode=='hurt':
  p['body']=(0,.3*q,6*q);p['head']=(0,.25*q,-6*q);p['crown']=(0,0,-8*q)
  for s,sg in [('L',-1),('R',1)]:p['arm'+s+'Mid']=(0,0,-sg*18*q);p['arm'+s+'Tip']=(0,0,-sg*17*q);p['arm'+s+'Leaf']=(0,0,-sg*12*q)
 elif mode=='death':
  p['body']=(0,4*q,11*q);p['head']=(0,1.5*q,16*q);p['bud']=(0,1*q,9*q)
  for s,sg in [('L',-1),('R',1)]:
   p['arm'+s+'Mid']=(0,0,sg*40*q);p['arm'+s+'Tip']=(0,0,sg*34*q);p['arm'+s+'Leaf']=(0,0,sg*25*q);p['root'+s]=(0,0,sg*15*q);p['foot'+s]=(0,-.5*q,-sg*18*q)
 elif mode=='recoil':
  for s,sg in [('L',-1),('R',1)]:p['arm'+s+'Mid']=(0,0,-sg*20*q);p['arm'+s+'Tip']=(0,0,-sg*12*q);p['arm'+s+'Leaf']=(0,0,sg*10*q)
 return p
def t(mode,q):return {v:P(v,mode,q) for v in views}
def make(name,frames,fps,loop,poses):
 keys=[]
 for bone in ids:
  tracks={v:[(f,tuple(round(z,3) for z in pose[v][bone])) for f,pose in poses] for v in views};common=len({tuple(t) for t in tracks.values()})==1
  for v,track in ({'*':next(iter(tracks.values()))} if common else tracks).items():
   if all(a==b==c==0 for _,(a,b,c) in track):continue
   for f,(a,b,c) in track:
    k={'bone':bone,'frame':f,'x':a,'y':b,'angle':c}
    if v!='*':k['view']=v
    keys.append(k)
 assert keys;clips.append({'id':name,'frames':frames,'fps':fps,'loop':loop,'keys':keys})
for mode,fps in [('idle',20),('walk',32)]:make(mode,16,fps,True,[(f,t(mode,2*math.pi*f/15))for f in (0,4,8,12,15)])
make('windup',17,16/.7,False,[(0,t('windup',0)),(4,t('windup',.3)),(8,t('windup',.6)),(12,t('windup',.85)),(16,t('windup',1))])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('attack',.15)),(8,t('attack',.62)),(11,t('attack',.87)),(12,t('attack',1)),(14,t('recoil',.34)),(16,t('attack',0))])
make('hurt',17,16/.24,False,[(0,t('hurt',0)),(4,t('hurt',1)),(8,t('hurt',-.4)),(12,t('hurt',.2)),(16,t('hurt',0))])
make('death',17,24,False,[(0,t('death',0)),(4,t('death',.25)),(8,t('death',.6)),(12,t('death',.85)),(16,t('death',1))])
make('vine_recoil',17,32,False,[(0,t('attack',.6)),(4,t('recoil',1)),(8,t('recoil',-.55)),(12,t('recoil',.24)),(16,t('recoil',0))])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips};(root/'creature.json').write_text(json.dumps(rig,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'packedMaterialGamma':0.64,'scope':'candidate real texture source/rig author data only','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest() for f in [*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
 assert 0<=p['pivotX']<=p['width'] and 0<=p['pivotY']<=p['height']
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id'] not in seen and (b['parent'] in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone'] in seen and k['bone']!='root' for c in clips for k in c['keys'] if k.get('view') in [None,v])
print('vine candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
