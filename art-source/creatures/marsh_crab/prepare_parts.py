"""Marsh-crab source art crop/packing and authored bone/motion data. Not a renderer,
production factory, battle/AI or asset registration."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib,sys
root=Path(__file__).parent; src=root/'source'; pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['shell','belly','stalk','eye','clawUpper','wrist','palm','jaw','legUpper','legLower','dorsal','guard']
bounds={
'down':[(27,75,423,312),(486,180,783,306),(936,138,1014,294),(1227,171,1311,261),(60,396,363,669),(429,480,696,618),(759,390,1143,666),(1194,468,1389,651),(108,768,354,969),(486,750,648,1026),(804,792,1059,975),(1191,810,1353,954)],
'right':[(42,105,405,324),(459,165,726,297),(891,129,1008,291),(1233,168,1311,249),(42,411,345,654),(417,480,648,612),(726,411,1113,666),(1152,495,1386,636),(87,768,312,966),(492,756,615,1026),(774,795,1041,975),(1194,822,1329,933)],
'up':[(30,75,417,315),(480,153,792,309),(912,90,990,291),(1212,135,1341,267),(36,402,360,681),(426,465,711,630),(762,360,1119,696),(1164,435,1425,678),(48,765,312,996),(465,753,606,1032),(756,780,1056,1005),(1230,822,1356,975)]}
# Local logical painted dimensions, and pivots relative to original crop.
spec={
'down':[(15.4,9.5,.5,.5),(12.3,4.5,.5,.5),(1.7,3.6,.5,.85),(2.35,2.4,.5,.6),(5.3,4.7,.83,.45),(4.4,2.6,.13,.51),(7.2,5.3,.12,.5),(4.3,3.9,.15,.22),(3.7,3.2,.16,.26),(2.6,3.9,.24,.14),(5.4,3.7,.5,.5),(3.1,2.8,.5,.5)],
'right':[(15,9.1,.5,.5),(11.1,4.2,.5,.5),(2.2,3.8,.25,.84),(2.2,2.2,.5,.6),(5.3,4.3,.83,.50),(4.5,2.5,.13,.5),(7.3,5.1,.12,.52),(4.6,3.0,.15,.57),(3.7,3.2,.15,.29),(2.4,3.9,.23,.14),(5.5,3.6,.5,.5),(3.1,2.6,.5,.5)],
'up':[(15.2,9.6,.5,.5),(12,4.5,.5,.5),(1.6,3.8,.5,.86),(2.2,2.2,.5,.64),(5.3,4.6,.83,.45),(4.3,2.7,.14,.49),(7.1,5.9,.15,.72),(4.8,4.5,.16,.79),(3.8,3.3,.84,.20),(2.5,4.0,.24,.12),(5.4,3.8,.5,.5),(2.9,3.0,.5,.5)]}
pack={};prov={}
for v in bounds:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for name,bb,d in zip(names,bounds[v],spec[v]):
  x0,y0,x1,y1=bb;rect=(max(0,x0-5),max(0,y0-5),min(im.width,x1+5),min(im.height,y1+5))
  raw=im.crop(rect);raw.putalpha(raw.getchannel('A').point(lambda a:0 if a<=8 else a));p=pieces/f'{v}-{name}.png';raw.save(p,optimize=True)
  variants=((1,''),(.82,'_far')) if v=='right' and name in ('stalk','eye','clawUpper','wrist','palm','jaw','legUpper','legLower') else ((1,''),)
  for scale,suffix in variants:
   w,h,px,py=d;w=round(w*D*scale);h=round(h*D*scale);i=Image.new('RGBA',(w+4,h+4));paint=raw.resize((w,h),Image.Resampling.LANCZOS);r,g,b,a=paint.split()
   # Material midtones for the actual night scene; keep source alpha, geometry and shadows.
   lut=[round(255*(q/255)**0.7) for q in range(256)]
   paint=Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a));i.alpha_composite(paint,(2,2));k=v+'_'+name+suffix
   pack[k]=(i,round(2+w*px,2),round(2+h*py,2));prov[k]={'source':str(p.relative_to(root)),'crop':rect,'pivot':[round(2+w*px,2),round(2+h*py,2)],'density':D}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/marsh_crab.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((77,11),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(2)).point(lambda a:round(a*.24))
sh=Image.new('RGBA',(81,17));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,3));prov['shadow']={'source':'original marsh_crab first frame alpha projection; fixed ground root','pivot':[40.5,8.5]}
cell=72;cols=8;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+20));parts={}
for i,(key,(img,x,y)) in enumerate(pack.items()):
 assert img.width<=cell and img.height<=cell,(key,img.size)
 ix=i%cols*cell;iy=i//cols*cell;atlas.alpha_composite(img,(ix,iy));parts[key]={'x':ix,'y':iy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
iy=atlas.height-20;atlas.alpha_composite(sh,(0,iy));parts['shadow']={'x':0,'y':iy,'width':81,'height':17,'pivotX':40.5,'pivotY':8.5}
atlas.save(root/'parts.png',optimize=True)
legs=[f'{s}{i}' for s in 'LR' for i in range(4)]
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-30,part='shadow');N('body','root',0,-6.75)
 N('belly','body',0,2,1,'belly')
 if v=='right':
  for l in legs:
   far=l.startswith('L');idx=int(l[1]);x=(-5,-1.9,1.1,4.1)[idx]+(.7 if far else 0);y=.4 if far else 2.3;z=-7 if far else 4
   N(l+'U','body',x,y,z,'legUpper'+('_far' if far else ''),angle=(44,53,59,66)[idx]);N(l+'L',l+'U',2.1 if far else 2.6,1,z+.1,'legLower'+('_far' if far else ''),angle=18)
  N('shell','body',0,-.6,3,'shell');N('dorsal','shell',-1,-1.4,4,'dorsal');N('guardL','shell',2.2,-2.1,2,'guard');N('guardR','shell',2.2,2,5,'guard')
  for s in 'LR':
   far=s=='L';suf='_far' if far else '';z=0 if far else 7
   N('claw'+s+'U','body',4.0,-2.5 if far else 1.4,z,'clawUpper'+suf,angle=-14 if far else 8,flip=True)
   N('claw'+s+'W','claw'+s+'U',2.5,.2,z+.2,'wrist'+suf,angle=3)
   N('claw'+s+'P','claw'+s+'W',2.6,0,z+.4,'palm'+suf,angle=0)
   N('claw'+s+'J','claw'+s+'P',2.5,.7,z+.5,'jaw'+suf,angle=5)
   N('eye'+s+'St','body',4.1,-3.2 if far else -.1,5 if far else 8,'stalk'+suf,angle=12)
   N('eye'+s+'Ball','eye'+s+'St',1.05,-2.35,5.1 if far else 8.1,'eye'+suf)
 else:
  up=v=='up'
  for l in legs:
   left=l.startswith('L');idx=int(l[1]);sg=-1 if left else 1
   x=sg*(5.5,6.4,6.4,5.7)[idx];y=(-3.1,-.9,1.5,3.3)[idx];z=-3 if idx<2 else 4
   # rear source upper socket is on the opposite edge; flip accordingly.
   flip=(not left) if up else left
   N(l+'U','body',x,y,z,'legUpper',angle=((-26,-9,11,26)[idx])*sg,flip=flip)
   N(l+'L',l+'U',sg*2.0,.9,z+.1,'legLower',angle=sg*10,flip=left)
  N('shell','body',0,-.9,3,'shell');N('dorsal','shell',0,-.8,4,'dorsal')
  N('guardL','shell',-5.1,.6,4,'guard',flip=True);N('guardR','shell',5.1,.6,4,'guard')
  for s in 'LR':
   left=s=='L';sg=-1 if left else 1;z=0 if up else 7
   N('claw'+s+'U','body',sg*5.1,-2.6 if up else 1.55,z,'clawUpper',angle=sg*(-14 if up else 8),flip=not left)
   N('claw'+s+'W','claw'+s+'U',sg*2.4,.25,z+.2,'wrist',angle=0,flip=left)
   N('claw'+s+'P','claw'+s+'W',sg*2.5,0,z+.4,'palm',angle=sg*2,flip=left)
   N('claw'+s+'J','claw'+s+'P',sg*1.95,.35,z+.5,'jaw',angle=-sg*4,flip=left)
   N('eye'+s+'St','body',sg*2.5,-3.6 if up else 2.2,2 if up else 8,'stalk',angle=sg*8)
   N('eye'+s+'Ball','eye'+s+'St',0,-2.6,2.2 if up else 8.1,'eye')
 return rows
views={v:view(v) for v in ('down','right','up')};keys_ids=[b['id'] for b in views['right'] if b['id']!='root'];clips=[]
def P(v,mode,q):
 p={k:(0,0,0) for k in keys_ids}
 if mode=='idle':
  p['body']=(0,.16*math.sin(q),0)
  for s,phase,sg in [('L',0,-1),('R',1.2,1)]:
   p['eye'+s+'St']=(0,.24*math.sin(q+phase),sg*6*math.sin(q+phase));p['claw'+s+'U']=(0,0,sg*2.7*math.sin(q+phase));p['claw'+s+'J']=(0,0,sg*3*math.sin(q+phase))
 elif mode=='walk':
  p['body']=(.26*math.sin(q) if v!='right' else 0,.16*math.cos(q*2),0)
  for l in legs:
   s=math.sin(q+(int(l[1])%2+(l[0]=='R'))*math.pi);sg=-1 if l[0]=='L' else 1
   p[l+'U']=(0,-.16*max(s,0),sg*14*s);p[l+'L']=(0,-.28*max(s,0),-sg*16*max(s,0))
  p['clawLU']=(0,.14*math.sin(q),-5*math.sin(q));p['clawRU']=(0,-.14*math.sin(q),5*math.sin(q));p['eyeLSt']=(0,0,-4*math.sin(q));p['eyeRSt']=(0,0,4*math.sin(q))
 elif mode=='windup':
  p['body']=(0,.55*q,0)
  for s,sg in [('L',-1),('R',1)]:
   p['claw'+s+'U']=(0,-.30*q if s=='L' else .18*q,sg*(-10 if s=='L' else -6)*q);p['claw'+s+'W']=(0,0,-sg*9*q);p['claw'+s+'P']=(0,0,sg*7*q);p['claw'+s+'J']=(0,0,sg*26*q);p['eye'+s+'St']=(0,-.2*q,sg*5*q)
  for l in legs:p[l+'U']=(0,0,(6 if l[0]=='L' else -6)*q);p[l+'L']=(0,-.16*q,-5*q)
 elif mode=='attack':
  p['body']=(.45*q if v=='right' else 0,(-.55 if v!='up' else .2)*q,0)
  for s,sg in [('L',-1),('R',1)]:
   direction=1 if v=='right' else sg
   p['claw'+s+'U']=(.3*direction*q,-.14*q,sg*9*q);p['claw'+s+'W']=(0,0,sg*12*q);p['claw'+s+'P']=(0,0,-sg*7*q);p['claw'+s+'J']=(0,0,-sg*12*q);p['eye'+s+'St']=(0,.25*q,sg*3*q)
  for l in legs:p[l+'U']=(0,0,(-5 if l[0]=='L' else 5)*q);p[l+'L']=(0,-.22*q,8*q)
 elif mode=='hurt':
  p['body']=(-.35*q if v=='right' else 0,.2*q,3*q);p['eyeLSt']=(0,.6*q,-9*q);p['eyeRSt']=(0,.6*q,9*q)
  p['clawLU']=(0,0,10*q);p['clawRU']=(0,0,-10*q)
  for l in legs:p[l+'L']=(0,-.2*q,-8*q)
 elif mode=='death':
  p['body']=(0,3.4*q,12*q)
  for s,sg in [('L',-1),('R',1)]:
   p['claw'+s+'U']=(0,.6*q,sg*24*q);p['claw'+s+'W']=(0,0,sg*10*q);p['claw'+s+'J']=(0,0,sg*17*q);p['eye'+s+'St']=(0,1.6*q,sg*5*q)
  for l in legs:p[l+'U']=(0,0,(12 if l[0]=='L' else -12)*q);p[l+'L']=(0,-.8*q,35*q)
 elif mode=='return':
  p['body']=(.35*q,0,0)
  for l in legs:
   p[l+'U']=(0,0,(12 if l[0]=='L' else -12)*q);p[l+'L']=(0,-.25*abs(q),-10*q)
  p['clawLU']=(0,0,5*q);p['clawRU']=(0,0,-5*q)
 return p
def t(mode,q):return {v:P(v,mode,q) for v in views}
def make(name,frames,fps,loop,poses):
 keys=[]
 for bone in keys_ids:
  tracks={v:[(f,tuple(round(z,3) for z in pose[v][bone])) for f,pose in poses] for v in views};shared=len({tuple(z) for z in tracks.values()})==1
  for v,track in ({'*':next(iter(tracks.values()))} if shared else tracks).items():
   if all(a==b==c==0 for _,(a,b,c) in track):continue
   for f,(a,b,c) in track:
    k={'bone':bone,'frame':f,'x':a,'y':b,'angle':c}
    if v!='*':k['view']=v
    keys.append(k)
 assert keys;clips.append({'id':name,'frames':frames,'fps':fps,'loop':loop,'keys':keys})
for mode,fps in [('idle',20),('walk',32)]:
 make(mode,16,fps,True,[(f,t(mode,2*math.pi*f/15)) for f in (0,4,8,12,15)])
make('windup',17,16/.5,False,[(0,t('windup',0)),(4,t('windup',.25)),(8,t('windup',.56)),(12,t('windup',.85)),(16,t('windup',1))])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('attack',.25)),(8,t('attack',.55)),(11,t('attack',.86)),(12,t('attack',1)),(14,t('attack',.5)),(16,t('attack',0))])
make('hurt',17,16/.24,False,[(0,t('hurt',0)),(4,t('hurt',1)),(8,t('hurt',-.4)),(12,t('hurt',.2)),(16,t('hurt',0))])
make('death',17,24,False,[(0,t('death',0)),(4,t('death',.3)),(8,t('death',.55)),(12,t('death',.85)),(16,t('death',1))])
make('side_return',17,32,False,[(0,t('return',0)),(4,t('return',.9)),(8,t('return',-.55)),(12,t('return',.2)),(16,t('return',0))])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips};(root/'creature.json').write_text(json.dumps(rig,ensure_ascii=False,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'source texture and author key data only; packed material midtone gamma 0.7; alpha unchanged','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest() for f in [*src.glob('*-atlas.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for name,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(name,bb,c.size)
 assert 0<=p['pivotX']<=p['width'] and 0<=p['pivotY']<=p['height']
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id'] not in seen and (b['parent'] in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone'] in seen and k['bone']!='root' for c in clips for k in c['keys'] if k.get('view') in [None,v])
print('crab candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
