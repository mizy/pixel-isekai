"""Lantern wisp own source crop and skeletal author data; no game/factory implementation."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['hood','face','torso','hem','nearSleeve','farSleeve','hand','handle','cage','glass','ribbon','clasp']
boxes={
'down':[(57,42,336,378),(450,108,663,336),(774,102,1044,366),(1125,126,1401,339),(87,444,288,681),(453,450,636,669),(819,492,957,639),(1128,468,1377,636),(96,744,285,1038),(459,783,624,987),(756,780,996,1017),(1140,789,1353,1008)],
'right':[(54,36,342,381),(450,96,654,327),(765,102,1023,372),(1110,165,1413,357),(75,441,294,663),(453,456,654,666),(816,480,984,630),(1152,453,1371,633),(87,708,300,1023),(462,768,630,996),(747,786,1002,990),(1122,795,1374,987)],
'up':[(45,39,327,348),(423,57,663,330),(762,78,1035,345),(1101,96,1431,324),(51,405,261,681),(465,405,657,681),(837,471,972,618),(1140,453,1386,624),(78,723,288,1050),(447,786,636,1020),(753,750,1080,1041),(1173,762,1359,1038)]}
dims={v:[(8.9,10.2,.50,.73),(6.1,6.2,.5,.52),(8.2,8.1,.50,.28),(9.0,5.8,.5,.22),(4.4,5.1,.53,.21),(3.7,4.7,.50,.2),(3.1,3.4,.43,.31),(4.6,3.1,.5,.16),(4.8,7.0,.50,.09),(3.6,4.8,.50,.11),(4.5,5.3,.32,.13),(3.9,4.5,.5,.25)] for v in boxes}
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,b,sp in zip(names,boxes[v],dims[v]):
  x0,y0,x1,y1=b;c=(max(0,x0-5),max(0,y0-5),min(im.width,x1+5),min(im.height,y1+5));raw=im.crop(c);raw.putalpha(raw.getchannel('A').point(lambda a:0 if a<=8 else a));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=sp;w=round(w*D);h=round(h*D);pic=Image.new('RGBA',(w+4,h+4));s=raw.resize((w,h),Image.Resampling.LANCZOS)
  # Preserve visible cloth shape in dark environments without custom glow.
  # Material-only mild midtone lift, alpha and warm original wick untouched.
  if n in ['hood','torso','hem','nearSleeve','farSleeve','ribbon','clasp']:
   r,g,b,a=s.split();lut=[round(255*(z/255)**.88)for z in range(256)];s=Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a))
  pic.alpha_composite(s,(2,2));k=v+'_'+n;pack[k]=(pic,round(2+w*px,2),round(2+h*py,2));prov[k]={'source':str(f.relative_to(root)),'crop':c,'pivot':[round(2+w*px,2),round(2+h*py,2)]}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/lantern_wisp.png';a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((49,8),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(2)).point(lambda a:round(a*.22));sh=Image.new('RGBA',(53,12));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'original ghost image alpha projection, never moves','pivot':[26.5,6]}
cell=48;cols=8;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+15));parts={}
for i,(k,(img,x,y)) in enumerate(pack.items()):
 assert max(img.size)<=cell,(k,img.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(img,(xx,yy));parts[k]={'x':xx,'y':yy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
yy=atlas.height-15;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':53,'height':12,'pivotX':26.5,'pivotY':6};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('body','root',0,-12.2)
 N('hem','body',0,4.4,0,'hem');N('torso','body',0,0,3,'torso')
 N('ribbon','hem',1.5,2.2,1,'ribbon');N('clasp','torso',0,1.4,4,'clasp')
 N('hood','torso',0,-3.2,7,'hood');N('face','hood',.55 if v=='right' else 0,-.1,8,None if v=='up' else 'face')
 side=-1 if v=='up' else 1
 N('farArm','torso',-side*2.8,-.4,2,'farSleeve',angle=-side*9,flip=side==1)
 N('nearArm','torso',side*2.9,.1,9,'nearSleeve',angle=-side*24,flip=side==-1)
 N('hand','nearArm',side*1.05,3.0,10,'hand',angle=side*12,flip=side==-1)
 N('handle','hand',side*.3,.6,11,'handle',angle=side*12)
 N('lamp','handle',0,2.35,13,'cage',angle=0)
 # Render the original amber glass/wick behind actual metal frame.
 N('wick','lamp',0,.75,12,'glass')
 return rows
views={v:view(v) for v in ('down','right','up')};ids=[b['id']for b in views['right']if b['id']!='root'];clips=[]
def P(v,mode,q):
 p={k:(0,0,0)for k in ids};sg=-1 if v=='up' else 1
 if mode=='idle':
  p['body']=(0,.7*math.sin(q),0);p['hood']=(0,0,2*math.sin(q-.2));p['hem']=(0,.25*math.sin(q-.6),4*math.sin(q-.65));p['ribbon']=(0,0,8*math.sin(q-1));p['nearArm']=(0,.18*math.sin(q),sg*5*math.sin(q));p['handle']=(0,0,sg*5*math.sin(q-.4));p['lamp']=(0,0,sg*2*math.sin(q-.55));p['wick']=(0,.12*math.sin(q-.4),0)
 elif mode=='walk':
  p['body']=(0,.5*math.sin(q),0);p['hem']=(0,.3*math.sin(q-.5),6*math.sin(q-.5));p['ribbon']=(0,0,11*math.sin(q-.8));p['nearArm']=(0,0,sg*7*math.sin(q-.2));p['farArm']=(0,0,-sg*7*math.sin(q));p['handle']=(0,0,sg*9*math.sin(q-.35));p['lamp']=(0,0,-sg*4*math.sin(q-.35))
 elif mode=='windup':
  p['body']=(0,.2*q,0);p['nearArm']=(-sg*2.4*q,-2.8*q,sg*9*q);p['hand']=(-sg*.9*q,-.6*q,-sg*4*q);p['handle']=(0,-.2*q,-sg*5*q);p['lamp']=(0,0,0);p['wick']=(0,-.3*q,0);p['hood']=(0,-.25*q,0);p['hem']=(0,.28*q,4*q)
 elif mode=='attack':
  # near-arm & lamp retain raised pose through frame12. Native projectile
  # is emitted from immutable game origin, never another rendered duplicate.
  p.update(P(v,'windup',q));p['wick']=(0,1.15*q,0);p['ribbon']=(0,0,8*q);p['hem']=(0,-.2*q,-4*q);p['lamp']=(-sg*1.61*q,-.29*q,-sg*5*q)
 elif mode=='hurt':
  p['body']=(0,.2*q,4*q);p['hood']=(0,0,-8*q);p['nearArm']=(0,0,sg*10*q);p['handle']=(0,0,-sg*16*q);p['lamp']=(0,0,sg*10*q);p['ribbon']=(0,0,8*q)
 elif mode=='death':
  p['body']=(0,7.2*q,8*q);p['hem']=(0,.65*q,12*q);p['hood']=(0,1*q,-8*q);p['nearArm']=(0,.6*q,17*q);p['handle']=(0,0,-sg*18*q);p['lamp']=(0,0,-sg*10*q);p['wick']=(0,1.5*q,0);p['ribbon']=(0,.5*q,15*q)
 elif mode=='empty_sway':
  p['nearArm']=(0,-.1*q,sg*4*q);p['handle']=(0,0,sg*13*q);p['lamp']=(0,0,-sg*9*q);p['wick']=(0,.7*q,0)
 return p
def t(mode,q):return {v:P(v,mode,q)for v in views}
def make(name,frames,fps,loop,poses):
 keys=[]
 for bone in ids:
  tracks={v:[(f,tuple(round(z,3) for z in pose[v][bone]))for f,pose in poses]for v in views};same=len({tuple(t)for t in tracks.values()})==1
  for v,track in ({'*':next(iter(tracks.values()))}if same else tracks).items():
   if all(a==b==c==0 for _,(a,b,c)in track):continue
   for f,(a,b,c) in track:
    k={'bone':bone,'frame':f,'x':a,'y':b,'angle':c}
    if v!='*':k['view']=v
    keys.append(k)
 assert keys;clips.append({'id':name,'frames':frames,'fps':fps,'loop':loop,'keys':keys})
for mode,fps in [('idle',20),('walk',32)]:make(mode,16,fps,True,[(f,t(mode,2*math.pi*f/15))for f in (0,4,8,12,15)])
make('windup',17,16/.85,False,[(0,t('windup',0)),(4,t('windup',.25)),(8,t('windup',.55)),(12,t('windup',.82)),(16,t('windup',1))])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('windup',1)),(8,t('windup',1)),(11,t('windup',1)),(12,t('attack',1)),(14,t('attack',.52)),(16,t('attack',0))])
make('hurt',17,16/.24,False,[(0,t('hurt',0)),(4,t('hurt',1)),(8,t('hurt',-.5)),(12,t('hurt',.24)),(16,t('hurt',0))])
make('death',17,24,False,[(0,t('death',0)),(4,t('death',.25)),(8,t('death',.58)),(12,t('death',.82)),(16,t('death',1))])
make('empty_lamp_sway',17,28,False,[(0,t('attack',.35)),(4,t('empty_sway',1)),(8,t('empty_sway',-.55)),(12,t('empty_sway',.25)),(16,t('empty_sway',0))])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips};(root/'creature.json').write_text(json.dumps(rig,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'candidate original texture cutouts, cloth midtone .88, bone/key author data only','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in [*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
 assert 0<=p['pivotX']<=p['width']and 0<=p['pivotY']<=p['height']
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id'] not in seen and (b['parent'] in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone'] in seen and k['bone']!='root' for c in clips for k in c['keys']if k.get('view')in[None,v])
print('wisp candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
