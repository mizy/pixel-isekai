"""Original ink moth silk wing atlas and author keyframes; no runtime or damage rules."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib,sys
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','thorax','abdomen','leftFore','leftHind','rightFore','rightHind','leftAntenna','rightAntenna']
spec=[(7.8,6.6,.5,.75),(8.3,8.3,.5,.44),(5.9,8.4,.5,.15),(11.8,10.0,.91,.32),(8.6,7.8,.83,.13),(11.8,10.0,.09,.32),(8.6,7.8,.17,.13),(4.8,6.7,.85,.87),(4.8,6.7,.15,.87)]
pack={};prov={}
for v in ('down','right','up'):
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 boxes={
 'down':[(91,108,361,339),(465,54,792,393),(919,41,1166,390),(12,460,412,788),(485,526,755,760),(840,460,1243,788),(84,930,356,1164),(454,914,747,1176),(907,914,1201,1175)],
 'right':[(98,81,371,346),(460,37,796,401),(919,26,1151,397),(20,458,400,776),(459,494,733,750),(806,443,1242,790),(53,888,372,1184),(445,896,750,1181),(860,876,1219,1185)],
 'up':[(71,93,385,353),(456,48,802,400),(920,34,1169,398),(13,449,413,788),(479,519,755,763),(834,448,1242,787),(78,912,364,1163),(445,886,761,1181),(881,887,1205,1180)]}
 for i,(n,sp) in enumerate(zip(names,spec)):
  x0,y0,x1,y1=boxes[v][i];box=(max(0,x0-7),max(0,y0-7),min(im.width,x1+7),min(im.height,y1+7));raw=im.crop(box);a=raw.getchannel('A');a=a.point(lambda z:0 if z<=24 else round((z-24)*255/231));bb=a.point(lambda z:255 if z>=150 else 0).getbbox();assert bb,(v,n)
  trim=(max(0,bb[0]-6),max(0,bb[1]-6),min(a.width,bb[2]+6),min(a.height,bb[3]+6));raw.putalpha(a);raw=raw.crop(trim);f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  for scale,suff in ((1,''),(.8,'_far')) if v=='right' and n in ('leftFore','leftHind','leftAntenna') else ((1,''),):
   w,h,px,py=sp;w=round(w*D*scale);h=round(h*D*scale);pic=Image.new('RGBA',(w+4,h+4));paint=raw.resize((w,h),Image.Resampling.LANCZOS)
   r,g,b,a=paint.split();lut=[round(255*(z/255)**.74)for z in range(256)];paint=Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a));pic.alpha_composite(paint,(2,2));k=v+'_'+n+suff
   pack[k]=(pic,round(2+w*px,2),round(2+h*py,2));prov[k]={'source':str(f.relative_to(root)),'crop':[box[0]+trim[0],box[1]+trim[1],box[0]+trim[2],box[1]+trim[3]],'pivot':[round(2+w*px,2),round(2+h*py,2)]}
legacy=Path(sys.argv[1]) if len(sys.argv)>1 else root.parents[2]/'public/assets/monsters/ink_moth.png'
a=Image.open(legacy).convert('RGBA').crop((0,0,72,96)).getchannel('A');a=a.crop(a.getbbox()).resize((62,8),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(2)).point(lambda z:round(z*.16))
sh=Image.new('RGBA',(66,12));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'original alpha projection fixed root','pivot':[33,6]}
cell=56;cols=6;atlas=Image.new('RGBA',(cols*cell,((len(pack)+cols-1)//cols)*cell+15));parts={}
for i,(k,(img,x,y)) in enumerate(pack.items()):
 assert max(img.size)<=cell,(k,img.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(img,(xx,yy));parts[k]={'x':xx,'y':yy,'width':img.width,'height':img.height,'pivotX':x,'pivotY':y}
yy=atlas.height-15;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':66,'height':12,'pivotX':33,'pivotY':6};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[]
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow' else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('body','root',0,-12,6,'thorax');N('abdomen','body',0,2.3,5,'abdomen');N('head','body',.7 if v=='right' else 0,-3.1,9,'head')
 if v=='right':
  N('wingL','body',-.9,-2.4,0,'leftFore_far',angle=65);N('hindL','wingL',-1.4,2,0,'leftHind_far',angle=-8)
  N('wingR','body',.65,.7,8,'rightFore',angle=65);N('hindR','wingR',1.4,2,7,'rightHind',angle=8)
  N('antennaL','head',-.4,-.9,10,'leftAntenna_far',angle=-8);N('antennaR','head',1.6,-.8,10,'rightAntenna',angle=12)
 else:
  N('wingL','body',-3.0,-.5,2,'leftFore',angle=-6);N('hindL','wingL',-1.3,3.1,1,'leftHind',angle=-8)
  N('wingR','body',3.0,-.5,2,'rightFore',angle=6);N('hindR','wingR',1.3,3.1,1,'rightHind',angle=8)
  N('antennaL','head',-1.6,-1.2,10,'leftAntenna',angle=-8);N('antennaR','head',1.6,-1.2,10,'rightAntenna',angle=8)
 return rows
views={v:view(v)for v in ('down','right','up')};ids=[b['id']for b in views['right']if b['id']!='root'];clips=[]
def P(v,mode,q):
 p={k:(0,0,0)for k in ids}
 if mode in ('idle','walk'):
  w=1 if mode=='walk' else .5;p['body']=(0,.5*math.sin(q),0);p['abdomen']=(0,.3*math.sin(q-.6),2*math.sin(q-.7));p['head']=(0,0,2*math.sin(q))
  p['wingL']=(0,0,14*w*math.sin(q));p['wingR']=(0,0,-14*w*math.sin(q));p['hindL']=(0,0,8*w*math.sin(q-.5));p['hindR']=(0,0,-8*w*math.sin(q-.5));p['antennaL']=(0,0,6*math.sin(q-.7));p['antennaR']=(0,0,-6*math.sin(q-.7))
 elif mode=='windup':
  p['body']=(0,.25*q,0);p['abdomen']=(0,.4*q,3*q);p['wingL']=(.7*q,.2*q,-34*q);p['wingR']=(-.7*q,.2*q,34*q);p['hindL']=(.4*q,0,-24*q);p['hindR']=(-.4*q,0,24*q);p['antennaL']=(0,0,12*q);p['antennaR']=(0,0,-12*q)
 elif mode=='attack':
  p.update(P(v,'windup',q));p['body']=(0,-.2*q,0)
  # Both real silk wings unfold. No painted central dust cloud or additional
  # damage: game's two existing off-center disks are authoritative.
  p['wingL']=(-.8*q,(-.6 if v=='right' else 0)*q,6*q);p['wingR']=(.8*q,(.6 if v=='right' else 0)*q,-6*q)
  p['hindL']=(0,0,11*q);p['hindR']=(0,0,-11*q);p['antennaL']=(0,0,-7*q);p['antennaR']=(0,0,7*q)
 elif mode=='hurt':
  p['body']=(0,.4*q,5*q);p['wingL']=(0,0,-13*q);p['wingR']=(0,0,13*q);p['hindL']=(0,0,-8*q);p['hindR']=(0,0,8*q);p['abdomen']=(0,.3*q,7*q)
 elif mode=='death':
  p['body']=(0,7*q,7*q);p['wingL']=(.8*q,.4*q,-55*q);p['wingR']=(-.8*q,.4*q,55*q);p['hindL']=(0,0,-31*q);p['hindR']=(0,0,31*q);p['abdomen']=(0,.4*q,9*q);p['antennaL']=(0,0,25*q);p['antennaR']=(0,0,-25*q)
 elif mode=='glide_fold':
  p['wingL']=(.2*q,0,-21*q);p['wingR']=(-.2*q,0,21*q);p['hindL']=(0,0,-12*q);p['hindR']=(0,0,12*q);p['abdomen']=(0,0,5*q)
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
make('windup',17,16/.60,False,[(f,t('windup',q))for f,q in[(0,0),(4,.24),(8,.57),(12,.81),(16,1)]])
make('attack',17,40,False,[(0,t('windup',1)),(4,t('windup',1)),(8,t('windup',1)),(11,t('windup',1)),(12,t('attack',1)),(14,t('attack',.55)),(16,t('attack',0))])
make('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.23),(16,0)]])
make('death',17,24,False,[(f,t('death',q))for f,q in[(0,0),(4,.25),(8,.58),(12,.82),(16,1)]])
make('glide_fold',17,28,False,[(f,t('glide_fold',q))for f,q in[(0,0),(4,1),(8,-.5),(12,.22),(16,0)]])
rig={'version':1,'density':4,'parts':parts,'views':views,'clips':clips};(root/'creature.json').write_text(json.dumps(rig,indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'original dyed silk wing crops and authored motion, packed material gamma .74, no damage effect','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 seen=set()
 for b in rows:assert b['id'] not in seen and(b['parent']in seen or b['id']=='root');seen.add(b['id'])
 assert all(k['bone']in seen and k['bone']!='root' for c in clips for k in c['keys']if k.get('view')in[None,v])
print('moth candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
