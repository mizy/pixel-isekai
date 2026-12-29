"""Original chroma leech gelatin texture and authored animation; no hit state."""
from PIL import Image,ImageFilter
from pathlib import Path
import json,math,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','neck','teal','ochre','rose','tail','tealBand','goldBand','roseBand']
boxes={
'down':[(21,27,396,396),(494,32,736,388),(845,21,1229,394),(10,445,392,820),(434,444,817,820),(923,446,1171,838),(26,942,398,1162),(434,943,806,1152),(847,944,1234,1160)],
'right':[(46,53,377,381),(477,88,752,345),(837,45,1219,389),(28,447,386,816),(432,446,790,816),(843,477,1229,773),(23,942,398,1150),(434,942,797,1150),(839,942,1225,1150)],
'up':[(22,22,397,392),(490,29,737,385),(840,24,1230,395),(10,446,392,822),(431,445,816,822),(916,447,1172,843),(25,941,396,1157),(431,937,803,1155),(843,940,1234,1157)]}
spec={
'down':[(7.2,7.4,.5,.5),(4.7,7.0,.5,.23),(6.5,7.0,.5,.5),(6.5,7.0,.5,.5),(6.5,7.0,.5,.5),(4.0,6.5,.5,.22),(4.8,2.4,.5,.5),(4.8,2.4,.5,.5),(4.8,2.4,.5,.5)],
'right':[(7.8,7.1,.25,.5),(7.6,4.6,.25,.5),(7.2,5.8,.5,.5),(7.2,5.8,.5,.5),(7.2,5.8,.5,.5),(7.1,3.7,.65,.5),(4.8,2.4,.5,.5),(4.8,2.4,.5,.5),(4.8,2.4,.5,.5)],
'up':[(7.2,7.4,.5,.5),(4.7,7.0,.5,.77),(6.5,7.0,.5,.5),(6.5,7.0,.5,.5),(6.5,7.0,.5,.5),(4.0,6.5,.5,.25),(4.8,2.4,.5,.5),(4.8,2.4,.5,.5),(4.8,2.4,.5,.5)]}
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,d in zip(names,boxes[v],spec[v]):
  x0,y0,x1,y1=bb;box=(max(0,x0-6),max(0,y0-6),min(im.width,x1+6),min(im.height,y1+6));raw=im.crop(box);a=raw.getchannel('A');a=a.point(lambda z:0 if z<=20 else round((z-20)*255/235));raw.putalpha(a);f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=d;w=round(w*D);h=round(h*D);pic=Image.new('RGBA',(w+4,h+4));s=raw.resize((w,h),Image.Resampling.LANCZOS);r,g,b,a=s.split()
  if n.endswith('Band'):a=a.point(lambda z:round(z*.55))
  lut=[round(255*(z/255)**.80)for z in range(256)];s=Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a));pic.alpha_composite(s,(2,2));key=v+'_'+n
  pack[key]=(pic,round(2+w*px,2),round(2+h*py,2));prov[key]={'source':str(f.relative_to(root)),'crop':box,'pivot':[round(2+w*px,2),round(2+h*py,2)],'bandAlpha':.55 if n.endswith('Band') else 1}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/chroma_leech.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((54,7),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.8)).point(lambda z:round(z*.19))
sh=Image.new('RGBA',(58,11));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'original native projection, fixed root','pivot':[29,5.5]}
cell=40;cols=6;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+15));parts={}
for i,(k,(img,x,y)) in enumerate(pack.items()):
 assert max(img.size)<=cell,(k,img.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(img,(xx,yy));parts[k]={'x':xx,'y':yy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
yy=atlas.height-15;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':58,'height':11,'pivotX':29,'pivotY':5.5};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow')
 if v=='right':
  N('tail','root',-3,-2,0,'tail');N('rose','root',0,-4,2,'rose');N('ochre','rose',4.1,0,3,'ochre');N('teal','ochre',4.1,0,4,'teal');N('neck','teal',3.3,-.2,5,'neck');N('head','neck',3.2,0,8,'head')
 elif v=='up':
  N('tail','root',0,1.4,0,'tail',angle=180);N('rose','root',0,-1.4,2,'rose');N('ochre','rose',0,-4.0,3,'ochre');N('teal','ochre',0,-4.0,4,'teal');N('neck','teal',0,-3.6,5,'neck');N('head','neck',0,-3.1,8,'head')
 else:
  N('tail','root',0,-8.2,0,'tail',angle=180);N('rose','root',0,-7.5,2,'rose');N('ochre','rose',0,4.0,3,'ochre');N('teal','ochre',0,4.0,4,'teal');N('neck','teal',0,3.6,5,'neck');N('head','neck',0,3.0,8,'head')
 for i,(seg,n) in enumerate([('rose','roseBand'),('ochre','goldBand'),('teal','tealBand')]):
  N('band'+seg,seg,0,0,3+i,n,angle=90 if v!='right' else 0)
 return rows
views={v:view(v)for v in ('down','right','up')};ids=[b['id']for b in views['right']if b['id'] not in ('root','tail')];clips=[]
def P(v,mode,q):
 p={k:(0,0,0)for k in ids};sign=-1 if v=='up' else 1
 def axial(n):return (n,0,0)if v=='right'else(0,sign*n,0)
 if mode in ('idle','walk'):
  w=1 if mode=='walk' else .4
  for i,k in enumerate(('rose','ochre','teal','neck','head')):p[k]=(0,.12*w*math.sin(q-i*.8),5*w*math.sin(q-i*.6))
  for i,seg in enumerate(('rose','ochre','teal')):p['band'+seg]=(.23*math.sin(q-i*.6),.19*math.sin(q-i*.65),0)
 elif mode=='windup':
  for k in ('ochre','teal','neck','head'):p[k]=axial(-.85*q)
  p['head']=(p['head'][0],p['head'][1],5*q)
 elif mode=='attack':
  p.update(P(v,'windup',q))
  # Extend the same texture chain from the fixed tail using local translation.
  # Real native locked lane 34×5 is unchanged; this is not a second hitbox.
  for k,n in [('ochre',1.5),('teal',1.5),('neck',1.0),('head',2.8)]:p[k]=axial(n*q)
  p['head']=(p['head'][0],p['head'][1],0)
 elif mode=='hurt':
  for k in ('ochre','teal','neck','head'):p[k]=axial(-.45*q)
  p['neck']=(p['neck'][0],p['neck'][1],5*q);p['head']=(p['head'][0],p['head'][1],-8*q)
 elif mode=='death':
  for i,k in enumerate(('rose','ochre','teal','neck','head')):p[k]=(0,.25*q,(-1 if i%2 else 1)*(6+3*i)*q)
  for i,seg in enumerate(('rose','ochre','teal')):p['band'+seg]=(0,.6*q,10*q)
 elif mode=='detach_suction':
  p['head']=axial(.8*q);p['neck']=axial(-.3*q);p['head']=(p['head'][0],p['head'][1],-6*q)
 return p
def t(m,q):return {v:P(v,m,q)for v in views}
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
make('windup',17,16/.55,False,[(f,t('windup',q))for f,q in[(0,0),(4,.24),(8,.57),(12,.81),(16,1)]])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('windup',1)),(8,t('windup',1)),(11,t('windup',1)),(12,t('attack',1)),(14,t('attack',.55)),(16,t('attack',0))])
make('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.23),(16,0)]])
make('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.25),(8,.58),(12,.82),(16,1)]])
make('detach_suction',17,28,False,[(f,t('detach_suction',q))for f,q in[(0,0),(4,1),(8,-.5),(12,.22),(16,0)]])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips};(root/'creature.json').write_text(json.dumps(rig,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'original gel segments and real pigment bands, packed gamma .80, fixed tail, no gameplay','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id'] not in seen and(b['parent']in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone']in seen and k['bone'] not in ('root','tail')for c in clips for k in c['keys']if k.get('view')in[None,v])
print('chroma leech candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
