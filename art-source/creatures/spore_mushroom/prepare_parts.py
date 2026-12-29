"""Spore mushroom original high-res cutouts and authored motion data.
No alternate renderer, game factory or runtime event implementation."""
from PIL import Image,ImageFilter
from pathlib import Path
import json,hashlib,math,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['cap','rim','gills','stem','face','pouch','upper','foot','fold']
boxes={
'down':[(33,81,423,348),(468,225,855,327),(903,165,1275,318),(105,474,372,747),(531,537,813,705),(1011,537,1191,699),(129,873,324,1059),(543,915,768,1050),(969,921,1209,1032)],
'right':[(84,63,513,357),(570,195,993,360),(1068,195,1443,345),(159,438,438,690),(660,477,915,654),(1179,501,1311,624),(204,777,378,930),(681,816,882,924),(1164,795,1335,897)],
'up':[(69,69,495,366),(552,219,996,327),(1053,189,1467,336),(150,438,432,666),(648,459,900,648),(1176,495,1314,618),(177,765,375,933),(663,810,879,927),(1152,801,1338,903)]}
dims={
'down':[(17.5,12,.5,.78),(17,4,.5,.45),(15,5.2,.5,.38),(9,8.2,.5,.48),(8.1,4.5,.5,.51),(3.0,2.8,.5,.42),(3.4,3.3,.5,.2),(4.4,2.5,.5,.35),(4.0,2.2,.5,.45)],
'right':[(17.5,12,.5,.77),(16.9,4.6,.5,.45),(15,5,.5,.38),(9.4,8.2,.5,.48),(8,4.6,.5,.45),(3,2.8,.5,.42),(3.4,3.3,.5,.2),(4.4,2.5,.5,.35),(3.8,2.2,.5,.45)],
'up':[(17.5,12,.5,.78),(16.9,4,.5,.45),(15,5.2,.5,.38),(9.5,8.2,.5,.48),(7.8,4.5,.5,.5),(3,2.8,.5,.42),(3.4,3.3,.5,.2),(4.4,2.5,.5,.35),(4.0,2.2,.5,.45)]}
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,d in zip(names,boxes[v],dims[v]):
  x0,y0,x1,y1=bb;rect=(max(0,x0-5),max(0,y0-5),min(im.width,x1+5),min(im.height,y1+5))
  raw=im.crop(rect);raw.putalpha(raw.getchannel('A').point(lambda a:0 if a<=8 else a));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  for scale,suffix in ((1,''),(.82,'_far')) if v=='right' and n in ('upper','foot','pouch') else ((1,''),):
   w,h,px,py=d;w=round(w*D*scale);h=round(h*D*scale);i=Image.new('RGBA',(w+4,h+4));i.alpha_composite(raw.resize((w,h),Image.Resampling.LANCZOS),(2,2));k=v+'_'+n+suffix;pack[k]=(i,round(2+w*px,2),round(2+h*py,2));prov[k]={'source':str(f.relative_to(root)),'crop':rect,'pivot':[round(2+w*px,2),round(2+h*py,2)],'density':4}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/spore_mushroom.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((58,10),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.7)).point(lambda a:round(a*.25))
sh=Image.new('RGBA',(62,14));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'original old mushroom first frame alpha projection static','pivot':[31,7]}
cell=80;cols=5;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+16));parts={}
for i,(key,(img,x,y)) in enumerate(pack.items()):
 assert img.width<=cell and img.height<=cell,(key,img.size)
 ix=i%cols*cell;iy=i//cols*cell;atlas.alpha_composite(img,(ix,iy));parts[key]={'x':ix,'y':iy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
iy=atlas.height-16;atlas.alpha_composite(sh,(0,iy));parts['shadow']={'x':0,'y':iy,'width':62,'height':14,'pivotX':31,'pivotY':7};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-25,part='shadow')
 N('body','root',0,-6.3,z=0)
 if v=='right':
  N('legL','body',-2.9,2.2,-4,'upper_far');N('footL','legL',.2,2.2,-3,'foot_far')
  N('legR','body',1.8,3.5,4,'upper');N('footR','legR',.15,2.4,5,'foot')
  N('stem','body',0,0,1,'stem')
  N('face','stem',.7,.5,3,'face')
  N('cap','stem',0,-5.2,10,'cap')
  N('gills','cap',0,.75,5,'gills')
  N('rim','cap',0,.55,11,'rim')
  N('fold','rim',5.5,-.2,12,'fold')
  N('pouchL','cap',-5.25,-.25,6,'pouch_far')
  N('pouchR','cap',5.25,.1,8,'pouch')
 else:
  up=v=='up';N('legL','body',-3.0,3,-3 if up else 4,'upper',flip=True);N('footL','legL',0,2.3,-2 if up else 5,'foot',flip=True)
  N('legR','body',3.0,3,-3 if up else 4,'upper');N('footR','legR',0,2.3,-2 if up else 5,'foot')
  N('stem','body',0,0,1,'stem')
  # Back head has no facial layer, even if original blank patch is available.
  N('face','stem',0,.65,3,None if up else 'face')
  N('cap','stem',0,-5.2,10,'cap');N('gills','cap',0,.8,5,'gills');N('rim','cap',0,.55,11,'rim')
  N('fold','rim',-5.8 if up else 5.8,-.1,12,'fold',flip=up)
  N('pouchL','cap',-5.5,-.2,8,'pouch',flip=True);N('pouchR','cap',5.5,-.2,8,'pouch')
 return rows
views={v:view(v) for v in ('down','right','up')};ids=[x['id'] for x in views['right'] if x['id']!='root'];clips=[]
def P(v,mode,q):
 p={k:(0,0,0) for k in ids}
 if mode=='idle':
  p['body']=(0,.20*math.sin(q),0);p['cap']=(0,.30*math.sin(q-.6),1.2*math.sin(q-.5));p['gills']=(0,.15*math.sin(q-.9),0);p['rim']=(0,.15*math.sin(q-1.0),1.2*math.sin(q-1));p['pouchL']=(0,.22*math.sin(q+.3),3*math.sin(q));p['pouchR']=(0,.22*math.sin(q-.2),-3*math.sin(q-.2))
 elif mode=='walk':
  s=math.sin(q);p['body']=(0,.26*math.sin(q*2),0);p['cap']=(0,-.5*math.sin(q-.8),3.5*math.sin(q-.8));p['rim']=(0,.18*math.sin(q-1),1.8*math.sin(q-1.1))
  for side,ph,sg in [('L',0,-1),('R',math.pi,1)]:
   t=math.sin(q+ph);p['leg'+side]=(0,-.3*max(t,0),sg*12*t);p['foot'+side]=(0,-.4*max(t,0),-sg*10*t);p['pouch'+side]=(0,.2*t,4*sg*math.sin(q+ph-.8))
 elif mode=='windup':
  # A rigid art attachment cannot scale: reveal original bulging sacs
  # from behind the cap, rather than fake physics or scale the whole sprite.
  p['body']=(0,1.25*q,0);p['stem']=(0,.65*q,0);p['cap']=(0,.95*q,0);p['gills']=(0,.4*q,0);p['rim']=(0,.25*q,0)
  p['pouchL']=(-.85*q,1.4*q,-6*q);p['pouchR']=(.85*q,1.4*q,6*q)
  p['legL']=(0,0,-7*q);p['legR']=(0,0,7*q)
 elif mode=='attack':
  p['body']=(0,-.7*q,0);p['stem']=(0,-.5*q,0);p['cap']=(0,-2.3*q,0);p['gills']=(0,.4*q,0);p['rim']=(0,.55*q,0);p['fold']=(0,.55*q,10*q)
  p['pouchL']=(-1.0*q,1.8*q,-9*q);p['pouchR']=(1.0*q,1.8*q,9*q);p['legL']=(0,0,-5*q);p['legR']=(0,0,5*q)
 elif mode=='hurt':
  p['body']=(0,.45*q,2*q);p['cap']=(0,.75*q,10*q);p['rim']=(0,.55*q,7*q);p['pouchL']=(0,.3*q,-9*q);p['pouchR']=(0,.3*q,9*q)
 elif mode=='death':
  p['body']=(0,3.8*q,8*q);p['stem']=(0,.55*q,5*q);p['cap']=(0,2*q,13*q);p['gills']=(0,.5*q,3*q);p['rim']=(0,1.1*q,8*q);p['legL']=(0,.2*q,-22*q);p['legR']=(0,.2*q,22*q);p['footL']=(0,-.2*q,-17*q);p['footR']=(0,-.2*q,17*q)
 elif mode=='deflate':
  p['cap']=(0,.6*q,2*q);p['rim']=(0,.3*q,0);p['pouchL']=(.85*q,-1.6*q,8*q);p['pouchR']=(-.85*q,-1.6*q,-8*q);p['fold']=(0,.3*q,7*q)
 return p
def t(mode,q):return {v:P(v,mode,q) for v in views}
def make(name,frames,fps,loop,poses):
 keys=[]
 for bone in ids:
  tracks={v:[(f,tuple(round(z,3) for z in pose[v][bone])) for f,pose in poses] for v in views};shared=len({tuple(z) for z in tracks.values()})==1
  for v,track in ({'*':next(iter(tracks.values()))} if shared else tracks).items():
   if all(a==b==c==0 for _,(a,b,c) in track):continue
   for f,(a,b,c) in track:
    k={'bone':bone,'frame':f,'x':a,'y':b,'angle':c}
    if v!='*':k['view']=v
    keys.append(k)
 assert keys;clips.append({'id':name,'frames':frames,'fps':fps,'loop':loop,'keys':keys})
for mode,fps in [('idle',20),('walk',32)]:make(mode,16,fps,True,[(f,t(mode,2*math.pi*f/15))for f in (0,4,8,12,15)])
make('windup',17,16/.65,False,[(0,t('windup',0)),(4,t('windup',.28)),(8,t('windup',.6)),(12,t('windup',.82)),(16,t('windup',1))])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('attack',.3)),(8,t('attack',.64)),(11,t('attack',.9)),(12,t('attack',1)),(14,t('deflate',.5)),(16,t('attack',0))])
make('hurt',17,16/.24,False,[(0,t('hurt',0)),(4,t('hurt',1)),(8,t('hurt',-.45)),(12,t('hurt',.2)),(16,t('hurt',0))])
make('death',17,24,False,[(0,t('death',0)),(4,t('death',.25)),(8,t('death',.6)),(12,t('death',.86)),(16,t('death',1))])
make('spore_deflate',17,28,False,[(0,t('attack',.6)),(4,t('deflate',.9)),(8,t('deflate',1)),(12,t('deflate',.35)),(16,t('deflate',0))])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips}
(root/'creature.json').write_text(json.dumps(rig,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'candidate original authored crop/rig data only','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest() for f in [*src.glob('*-atlas.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for name,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(name,bb,c.size)
 assert 0<=p['pivotX']<=p['width'] and 0<=p['pivotY']<=p['height']
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id'] not in seen and (b['parent'] in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone'] in seen and k['bone']!='root' for c in clips for k in c['keys'] if k.get('view') in [None,v])
print('mushroom candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
