"""Reed-serpent high-res source parts and authored motion data. No runtime, IK
implementation, alternative factory or hit shape."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','neck','body','coil','tail','crown','tongue','belly','fin']
boxes={
'down':[(189,54,384,306),(639,51,900,309),(1098,78,1461,258),(123,381,441,663),(618,402,939,630),(1188,369,1365,636),(261,768,312,945),(687,714,843,975),(1239,798,1320,921)],
'right':[(69,147,372,324),(522,87,780,381),(915,114,1248,360),(90,474,360,798),(483,552,816,714),(978,474,1200,762),(120,963,357,1029),(576,861,723,1131),(1005,939,1140,1068)],
'up':[(141,90,300,327),(519,96,711,345),(903,111,1224,318),(75,432,342,777),(474,510,813,663),(1005,435,1197,708),(150,960,306,1011),(573,819,705,1119),(1005,927,1122,1041)]}
# Body section dimensions chosen independently of old 24x32 atlas. 4x source.
spec={
'down':[(5.8,6.6,.5,.28),(4.4,5.7,.45,.88),(7.6,3.7,.57,.55),(10.0,8.4,.51,.48),(7.0,4.8,.12,.48),(3.7,7.4,.5,.85),(1.35,3.7,.55,.13),(2.8,5.1,.5,.40),(2.0,2.8,.5,.65)],
'right':[(8.2,4.7,.19,.55),(5.8,6.7,.29,.83),(8.0,4.2,.25,.59),(7.4,10.0,.53,.51),(7.1,4.0,.18,.52),(4.4,7.6,.50,.85),(3.6,1.25,.13,.5),(2.8,5.5,.5,.48),(2.4,2.2,.4,.55)],
'up':[(5.1,6.4,.5,.68),(4.1,5.8,.45,.87),(7.7,3.9,.52,.55),(7.7,10,.52,.5),(7.1,3.9,.17,.51),(4.1,7.5,.5,.85),(3.6,1.2,.13,.5),(2.8,5.1,.5,.5),(2.1,2.2,.5,.6)]}
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,sp in zip(names,boxes[v],spec[v]):
  x0,y0,x1,y1=bb;r=(max(0,x0-5),max(0,y0-5),min(im.width,x1+5),min(im.height,y1+5))
  raw=im.crop(r);raw.putalpha(raw.getchannel('A').point(lambda a:0 if a<=8 else a));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=sp;w=round(w*D);h=round(h*D);pic=Image.new('RGBA',(w+4,h+4));paint=raw.resize((w,h),Image.Resampling.LANCZOS);r0,g0,b0,a0=paint.split();lut=[round(255*(q/255)**0.67) for q in range(256)];paint=Image.merge('RGBA',(r0.point(lut),g0.point(lut),b0.point(lut),a0));pic.alpha_composite(paint,(2,2));k=v+'_'+n;pack[k]=(pic,round(2+w*px,2),round(2+h*py,2));prov[k]={'source':str(f.relative_to(root)),'crop':r,'pivot':[round(2+w*px,2),round(2+h*py,2)]}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/reed_serpent.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((58,9),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.7)).point(lambda a:round(a*.24));sh=Image.new('RGBA',(62,13));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'original reed serpent alpha projection, fixed at root','pivot':[31,6.5]}
cell=52;cols=6;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+15));parts={}
for i,(key,(img,x,y)) in enumerate(pack.items()):
 assert max(img.size)<=cell,(key,img.size)
 xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(img,(xx,yy));parts[key]={'x':xx,'y':yy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
yy=atlas.height-15;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':62,'height':13,'pivotX':31,'pivotY':6.5};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow')
 # Tail root has a separate permanent ground pose; attack keys never alter it.
 if v=='right':
  N('tail','root',-3.8,-1.0,0,'tail',angle=177)
  N('coil','root',-1.9,-4.7,2,'coil')
  N('body','coil',1.4,-2.0,3,'body',angle=-8)
  N('neck','body',3.8,-1.5,4,'neck',angle=8)
  N('head','neck',1.7,-4.7,7,'head')
  N('belly','neck',.1,-1,5,None)
  N('tongue','head',3.8,1.3,6,'tongue')
  N('crown','head',.4,-1.8,8,'crown')
  N('fin','head',-.5,-1.6,6,'fin')
 else:
  up=v=='up'
  N('tail','root',.8,-1.3,0,'tail',angle=163)
  N('coil','root',0,-4.4,2,'coil')
  N('body','coil',-1.55 if up else 1.6,-1.8,3,'body')
  N('neck','body',1.2 if up else .55,-.25 if up else -.1,4,'neck')
  N('head','neck',0,-4.1,7,'head')
  N('belly','neck',.45,-1.0,5,None if up else 'belly')
  N('tongue','head',0,2.7,6,None if up else 'tongue')
  N('crown','head',.1,-1.7,8,'crown')
  N('fin','head',1.3,-1.8,6,'fin')
 return rows
views={v:view(v) for v in ('down','right','up')};ids=[n['id'] for n in views['right'] if n['id'] not in ('root','tail')];clips=[]
def P(v,mode,q):
 p={k:(0,0,0) for k in ids}
 if mode=='idle':
  p['body']=(.18*math.sin(q),0,1.8*math.sin(q));p['neck']=(.2*math.sin(q-.7),0,2*math.sin(q-.7));p['head']=(0,.3*math.sin(q-.9),-2*math.sin(q-.9));p['crown']=(0,0,3*math.sin(q-1.1));x=max(0,math.sin(q*2));p['tongue']=(.9*x if v=='right' else 0,.8*x if v=='down' else 0,0)
 elif mode=='walk':
  # Genuine successive body waves with delayed phase. Original gameplay owns displacement.
  for i,k in enumerate(('coil','body','neck','head')):
   t=math.sin(q-.75*i);p[k]=(.55*t if v!='right' else .16*t,-.35*t if v=='right' else 0,7*t if k!='head' else -4*t)
  p['crown']=(0,0,5*math.sin(q-3));p['fin']=(0,0,4*math.sin(q-2.5))
 elif mode=='windup':
  p['coil']=(0,.45*q,0);p['body']=(-.45*q if v=='right' else -1.1*q,.45*q,8*q);p['neck']=(-.8*q if v=='right' else .65*q,1.5*q,-13*q);p['head']=(-.4*q if v=='right' else 0,1.2*q,7*q);p['crown']=(0,0,-8*q)
  p['tongue']=(-.35*q if v=='right' else 0,-.5*q if v=='down' else 0,0)
 elif mode=='attack':
  # Local segmented body extension only; native locked gameplay line remains
  # length36/halfwidth6. Do not fake IK or root motion in art data.
  if v=='right':
   p['body']=(1.3*q,0,-4*q);p['neck']=(1.7*q,-.1*q,3*q);p['head']=(1.7*q,.8*q,1*q);p['tongue']=(1*q,0,0)
  elif v=='down':
   p['body']=(0,.75*q,0);p['neck']=(0,1.25*q,0);p['head']=(0,3.3*q,0);p['tongue']=(0,1.2*q,0)
  else:
   p['body']=(0,-.7*q,0);p['neck']=(0,-1.3*q,0);p['head']=(0,-2*q,0)
  p['crown']=(0,0,12*q if v=='right' else 5*q);p['fin']=(0,0,5*q)
 elif mode=='hurt':
  p['coil']=(0,.22*q,3*q);p['body']=(-.4*q if v=='right' else 0,.35*q,-4*q);p['neck']=(0,1.2*q,10*q);p['head']=(-.35*q if v=='right' else 0,.6*q,-8*q);p['crown']=(0,0,12*q)
 elif mode=='death':
  p['coil']=(0,1.2*q,10*q);p['body']=(0,2.2*q,14*q);p['neck']=(0,3*q,-8*q);p['head']=(0,1.5*q,15*q);p['crown']=(0,.9*q,22*q)
 elif mode=='recover':
  p['body']=(-.4*q if v=='right' else 0,.25*q,2*q);p['neck']=(0,1.2*q,7*q);p['head']=(-.35*q if v=='right' else 0,.6*q,-4*q);p['crown']=(0,0,7*q)
 return p
def t(mode,q):return {v:P(v,mode,q) for v in views}
def make(name,frames,fps,loop,poses):
 keys=[]
 for bone in ids:
  tracks={v:[(f,tuple(round(z,3) for z in pose[v][bone])) for f,pose in poses] for v in views};common=len({tuple(z) for z in tracks.values()})==1
  for v,track in ({'*':next(iter(tracks.values()))} if common else tracks).items():
   if all(a==b==c==0 for _,(a,b,c) in track):continue
   for f,(a,b,c) in track:
    k={'bone':bone,'frame':f,'x':a,'y':b,'angle':c}
    if v!='*':k['view']=v
    keys.append(k)
 assert keys;clips.append({'id':name,'frames':frames,'fps':fps,'loop':loop,'keys':keys})
for mode,fps in [('idle',20),('walk',32)]:make(mode,16,fps,True,[(f,t(mode,2*math.pi*f/15))for f in (0,4,8,12,15)])
make('windup',17,16/.5,False,[(0,t('windup',0)),(4,t('windup',.28)),(8,t('windup',.55)),(12,t('windup',.88)),(16,t('windup',1))])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('attack',.2)),(8,t('attack',.52)),(11,t('attack',.85)),(12,t('attack',1)),(14,t('recover',.4)),(16,t('attack',0))])
make('hurt',17,16/.24,False,[(0,t('hurt',0)),(4,t('hurt',1)),(8,t('hurt',-.45)),(12,t('hurt',.2)),(16,t('hurt',0))])
make('death',17,24,False,[(0,t('death',0)),(4,t('death',.24)),(8,t('death',.55)),(12,t('death',.84)),(16,t('death',1))])
make('miss_recover',17,32,False,[(0,t('attack',.55)),(4,t('recover',1)),(8,t('recover',.55)),(12,t('recover',.3)),(16,t('recover',0))])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips};(root/'creature.json').write_text(json.dumps(rig,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'packedMaterialGamma':0.67,'scope':'author source cutouts, native factory not run','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest() for f in [*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
 assert 0<=p['pivotX']<=p['width'] and 0<=p['pivotY']<=p['height']
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id'] not in seen and (b['parent'] in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone'] in seen and k['bone'] not in ['root','tail'] for c in clips for k in c['keys'] if k.get('view') in [None,v])
print('serpent candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
