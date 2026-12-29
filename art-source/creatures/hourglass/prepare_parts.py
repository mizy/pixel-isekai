"""Original hourglass material textures and fixed-center articulated author keys."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['capTop','capBottom','leftRod','rightRod','glassTop','glassBottom','sandTop','sandBottom','swivel']
boxes={
'down':[(20,82,426,296),(467,137,861,296),(1065,14,1132,372),(185,415,254,778),(477,439,832,752),(918,445,1274,764),(64,945,383,1092),(498,945,821,1094),(1024,826,1152,1179)],
'right':[(32,81,408,289),(469,137,844,292),(1063,10,1133,374),(185,412,255,782),(488,436,820,760),(940,442,1255,761),(75,943,367,1094),(512,942,798,1094),(1036,822,1131,1181)],
'up':[(20,81,429,297),(467,135,864,298),(1060,11,1134,373),(183,413,256,778),(474,437,832,755),(912,439,1275,765),(65,943,381,1093),(498,944,820,1094),(1021,825,1152,1179)]}
spec=[(11.8,4.0,.5,.55),(11.8,3.7,.5,.47),(1.4,17,.5,.5),(1.4,17,.5,.5),(8.3,8.7,.5,.5),(8.3,8.7,.5,.5),(2.6,1.3,.5,.8),(6.5,2.8,.5,.8),(3.3,7.0,.5,.33)]
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,d in zip(names,boxes[v],spec):
  x0,y0,x1,y1=bb;box=(max(0,x0-6),max(0,y0-6),min(im.width,x1+6),min(im.height,y1+6));raw=im.crop(box);a=raw.getchannel('A');a=a.point(lambda z:0 if z<=15 else round((z-15)*255/240));raw.putalpha(a);f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=d;w=round(w*D);h=round(h*D);pic=Image.new('RGBA',(w+4,h+4));s=raw.resize((w,h),Image.Resampling.LANCZOS);r,g,b,a=s.split()
  # Translucent glass supports separately painted grains while keeping its rim
  # and highlights; grains are composited above the tinted bulb. No fake glow or procedural sand shader.
  if n.startswith('glass'):a=a.point(lambda z:round(z*.39))
  pic.alpha_composite(Image.merge('RGBA',(r,g,b,a)),(2,2));key=v+'_'+n
  pack[key]=(pic,round(2+w*px,2),round(2+h*py,2));prov[key]={'source':str(f.relative_to(root)),'crop':box,'pivot':[round(2+w*px,2),round(2+h*py,2)],'overlayAlpha':.39 if n.startswith('glass') else 1}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/hourglass.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((43,7),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.8)).point(lambda z:round(z*.17))
sh=Image.new('RGBA',(47,11));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'native static root projection','pivot':[23.5,5.5]}
cell=76;cols=5;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+15));parts={}
for i,(key,(img,x,y)) in enumerate(pack.items()):
 assert max(img.size)<=cell,(key,img.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(img,(xx,yy));parts[key]={'x':xx,'y':yy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
yy=atlas.height-15;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':47,'height':11,'pivotX':23.5,'pivotY':5.5};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow')
 # Frame rotation around its centered suspension axis, not around the
 # ground root. Swivel is a separate independently swinging texture.
 N('axis','root',0,-11.5)
 N('sandTop','axis',0,-1.7,5,'sandTop');N('sandBottom','axis',0,6.9,5,'sandBottom')
 N('glassTop','axis',0,-4.2,4,'glassTop');N('glassBottom','axis',0,4.2,4,'glassBottom')
 N('rodL','axis',-5.2,0,2 if v=='right' else 5,'leftRod');N('rodR','axis',5.2,0,6,'rightRod')
 N('capTop','axis',0,-9,8,'capTop');N('capBottom','axis',0,9,8,'capBottom')
 N('swivel','root',0,-22.2,10,'swivel')
 return rows
views={v:view(v)for v in ('down','right','up')};ids=[b['id']for b in views['right']if b['id']!='root'];clips=[]
def P(v,mode,q):
 p={k:(0,0,0)for k in ids}
 if mode in ('idle','walk'):
  w=1 if mode=='walk' else .6;p['axis']=(0,.55*math.sin(q),3.5*w*math.sin(q-.2));p['swivel']=(0,.2*math.sin(q-.4),5*w*math.sin(q-.4));p['sandTop']=(.14*math.sin(q-.3),0,0);p['sandBottom']=(.22*math.sin(q-.6),0,0)
 elif mode=='windup':
  p['axis']=(0,-.2*q,125*q);p['swivel']=(0,0,-13*q)
  # The real painted grains stay within the two glass bulbs.
  p['sandTop']=(0,.1*q,0);p['sandBottom']=(0,-1.1*q,0)
 elif mode=='attack':
  p['axis']=(0,0,180*q);p['swivel']=(0,0,9*q);p['sandBottom']=(0,-1.3*q,0)
 elif mode=='hurt':
  p['axis']=(0,.5*q,11*q);p['swivel']=(0,0,-14*q);p['sandBottom']=(.3*q,0,0)
 elif mode=='death':
  p['axis']=(0,8*q,70*q);p['swivel']=(0,5*q,-22*q);p['sandBottom']=(0,-.4*q,0)
 elif mode=='flip_settle':
  p['axis']=(0,.2*q,7*q);p['swivel']=(0,0,-11*q);p['sandBottom']=(0,-.3*q,0)
 return p
def t(m,q):return {v:P(v,m,q)for v in views}
def settle(q):
 # Smooth continue the half turn about the same center; final 360 is
 # equivalent to idle. No frame moves the ground foot or world hit ring.
 p=t('attack',1)
 for v in p:p[v]['axis']=(0,0,180+180*q);p[v]['swivel']=(0,0,9*(1-q));p[v]['sandBottom']=(0,-1.3*(1-q),0)
 return p
def make(name,frames,fps,loop,poses):
 keys=[]
 for bone in ids:
  tracks={v:[(f,tuple(round(z,3)for z in pose[v][bone]))for f,pose in poses]for v in views};same=len({tuple(t)for t in tracks.values()})==1
  for v,track in ({'*':next(iter(tracks.values()))}if same else tracks).items():
   if all(a==b==c==0 for _,(a,b,c)in track):continue
   for f,(a,b,c) in track:
    k={'bone':bone,'frame':f,'x':a,'y':b,'angle':c}
    if v!='*':k['view']=v
    keys.append(k)
 assert keys;clips.append({'id':name,'frames':frames,'fps':fps,'loop':loop,'keys':keys})
for m,fps in [('idle',20),('walk',32)]:make(m,16,fps,True,[(f,t(m,2*math.pi*f/15))for f in (0,4,8,12,15)])
make('windup',17,16/.9,False,[(f,t('windup',q))for f,q in[(0,0),(4,.18),(8,.45),(12,.80),(16,1)]])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('attack',.86)),(8,t('attack',.95)),(11,t('attack',.99)),(12,t('attack',1)),(14,settle(.46)),(16,settle(1))])
make('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.23),(16,0)]])
make('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.25),(8,.58),(12,.82),(16,1)]])
make('flip_settle',17,28,False,[(f,t('flip_settle',q))for f,q in[(0,0),(4,1),(8,-.5),(12,.22),(16,0)]])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips};(root/'creature.json').write_text(json.dumps(rig,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'original glass gold sand parts and centered authored rotation, no runtime or ring change','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id'] not in seen and(b['parent']in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone']in seen and k['bone']!='root' for c in clips for k in c['keys']if k.get('view')in[None,v])
print('hourglass candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
