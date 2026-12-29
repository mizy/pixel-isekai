"""Original unfinished-self mirror opponent based on the game's actual hero source."""
from PIL import Image,ImageFilter
from pathlib import Path
import json,math,hashlib
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['head','hair','band','chest','waist','upper','lower','fist','brushHand','brush','thigh','boot','capeTop','capeTail','paperEdge','sword']
boxes={
'down':[(80,64,310,255),(397,33,701,272),(772,103,1037,221),(1101,46,1409,261),(98,315,303,536),(460,322,638,520),(806,339,991,505),(1146,345,1344,498),(81,564,304,782),(469,576,658,764),(829,576,976,766),(1182,563,1304,767),(32,822,354,1051),(392,794,687,1063),(757,811,1036,1050),(1128,855,1389,1020)],
'right':[(87,76,277,259),(408,24,690,270),(779,106,1038,218),(1174,40,1382,259),(80,351,304,467),(456,313,642,518),(808,338,999,504),(1159,344,1351,496),(110,617,258,759),(511,554,575,791),(826,571,979,772),(1201,565,1348,775),(37,822,327,1057),(398,811,690,1071),(759,811,1031,1059),(1139,857,1390,1022)],
'up':[(88,47,321,257),(418,41,674,261),(800,123,1001,174),(1101,47,1394,261),(103,309,304,535),(471,325,613,517),(812,338,986,502),(1165,338,1324,498),(129,623,255,765),(471,578,642,758),(836,571,969,772),(1188,561,1307,774),(38,821,335,1047),(394,796,690,1062),(751,814,1027,1051),(1134,855,1392,1021)]}
spec=[(6.9,6.4,.50,.80),(9.0,8.5,.5,.71),(8.0,2.7,.5,.5),(8.1,7.8,.5,.83),(7.3,5.1,.5,.30),(3.5,4.6,.5,.16),(3.2,4.7,.5,.14),(2.7,2.7,.5,.38),(2.8,2.8,.5,.38),(1.8,9.4,.5,.80),(3.1,4.8,.5,.16),(2.8,4.4,.45,.12),(9.1,6.2,.5,.34),(9.4,8.3,.17,.17),(4.6,7.4,.55,.30),(3.0,10.2,.5,.84)]
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,s in zip(names,boxes[v],spec):
  x0,y0,x1,y1=bb;rect=(max(0,x0-4),max(0,y0-4),min(im.width,x1+4),min(im.height,y1+4));raw=im.crop(rect);original=f'{v}-atlas.png';rotation=0
  if v=='down'and n=='brushHand':
   raw.save(pieces/'down-brush-hand-previous-with-brush.png',optimize=True);im2=Image.open(src/'front-brush-hand.png').convert('RGBA');rect=(517,323,919,733);raw=im2.crop(rect);original='front-brush-hand.png'
  if n=='brush' and v!='right':rotation=45
  if n=='sword':rotation=55
  if n=='lower':rotation=45
  if rotation:
   raw=raw.rotate(rotation,Image.Resampling.BICUBIC,expand=True);bb2=raw.getchannel('A').point(lambda z:255 if z>=50 else 0).getbbox();raw=raw.crop(bb2)if bb2 else raw
  raw.putalpha(raw.getchannel('A').point(lambda z:0 if z<=16 else round((z-16)*255/239)));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=s
  if v=='right'and n in('head','chest','waist'):w*=.82
  if v=='right'and n=='foot':w*=1.1
  if v=='right'and n=='capeTail':px=.83
  for far in (False,True)if v=='right'and n in('upper','lower','brushHand','thigh','boot')else(False,):
   scale=.87 if far else 1;ww,hh=round(w*D*scale),round(h*D*scale);pic=Image.new('RGBA',(ww+4,hh+4));r,g,b,a=raw.resize((ww,hh),Image.Resampling.LANCZOS).split();gamma=.93 if far else .86;lut=[round(255*(x/255)**gamma)for x in range(256)];pic.alpha_composite(Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a)),(2,2));key=v+'_'+n+('_far'if far else '');pack[key]=(pic,round(2+ww*px,2),round(2+hh*py,2));prov[key]={'source':str(f.relative_to(root)),'original':original,'crop':rect,'sourceRotation':rotation,'pivot':[round(2+ww*px,2),round(2+hh*py,2)],'gamma':gamma}
a=Image.open(pieces/'down-waist.png').convert('RGBA').getchannel('A');a=a.crop(a.getbbox()).resize((42,7),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.4)).point(lambda z:round(z*.18));sh=Image.new('RGBA',(46,11));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'original unfinished waist static silhouette projection','pivot':[23,5.5]}
cell=52;cols=8;atlas=Image.new('RGBA',(cell*cols,cell*((len(pack)+cols-1)//cols)+14));parts={}
for i,(n,(pic,x,y))in enumerate(pack.items()):
 assert max(pic.size)<=cell,(n,pic.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(pic,(xx,yy));parts[n]={'x':xx,'y':yy,'width':pic.width,'height':pic.height,'pivotX':x,'pivotY':y}
yy=atlas.height-14;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':46,'height':11,'pivotX':23,'pivotY':5.5};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[];side=v=='right';down=v=='down'
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow'else v+'_'+part
  rows.append(d)
 N('root',None,z=-20,part='shadow');N('pelvis','root',0,-9.0,2,'waist');N('chest','pelvis',0,-1.0,4,'chest')
 N('capeTop','chest',-.8 if side else 0,-5.5,3 if down else 6,'capeTop');N('capeTail','capeTop',-1.5 if side else 0,3.5,1 if down or side else 6,'capeTail',13 if side else 0)
 N('head','chest',.1 if side else 0,-6.4,9,'head');N('hair','head',0,-2.35,10,'hair')
 N('band','head',0,-2.9,11,'band');N('paperEdge','chest',-1.5 if side else 2.6,-1.9,7,'paperEdge',-7 if side else 5)
 for id,x,z,far,flip in [('L',-1.7 if not side else -.8,1,side,False),('R',1.7 if not side else 1.1,3,False,False)]:
  ext='_far'if far else '';N(id+'Thigh','pelvis',x,1.2,z,'thigh'+ext,angle=3 if id=='L'else-3,flip=flip);N(id+'Boot',id+'Thigh',0,3.65,z+.1,'boot'+ext,flip=flip)
 for id,x,z,far,brush in [('L',-3.4 if not side else -.7,-4 if side else 5,side,True),('R',3.4 if not side else 1.3,7,False,False)]:
  ext='_far'if far else '';N(id+'Upper','chest',x,-4.7,z,'upper'+ext,angle=-7 if id=='L'else 7);N(id+'Lower',id+'Upper',0,3.5,z+.1,'lower'+ext,angle=-5 if id=='L'else 6);N(id+'Hand',id+'Lower',0,3.1,z+1.5,('brushHand'+ext)if brush else'fist')
 N('brush','LHand',0,.1,8 if not side else 3,'brush',-18 if down else 26 if side else 22)
 N('sword','RHand',0,.08,8.4,'sword',27 if down else 38 if side else -18)
 return rows
views={v:view(v)for v in boxes};ids=[x['id']for x in views['right']if x['id']!='root'];clips=[]
def pose(v,m,q):
 p={x:(0,0,0)for x in ids};side=v=='right';down=v=='down'
 if m in ('idle','walk'):
  s=math.sin(q);lag=math.sin(q-.85);p['chest']=(0,.23*s,2*s if side else 0);p['head']=(0,.24*s,-2*s);p['hair']=(0,0,2*lag);p['band']=(0,0,3*math.sin(q-.7));p['capeTop']=(0,0,3*math.sin(q-.3));p['capeTail']=(0,.3*lag,10*lag);p['paperEdge']=(.22*lag,.20*lag,5*lag);p['LUpper']=(0,0,4*s);p['RUpper']=(0,0,-2*lag)
  if m=='walk':
   p['pelvis']=(0,-.36*abs(s),0)
   for id,phase in [('L',q),('R',q+math.pi-.3)]:
    x=math.sin(phase);lift=max(0,math.cos(phase));p[id+'Thigh']=(0,-.65*lift,14*x if side else 5*x);p[id+'Boot']=(0,-.25*lift,-14*lift-6*x if side else -4*x);p[id+'Upper']=(0,0,-12*x);p[id+'Lower']=(0,0,7*x)
 elif m=='copy_ready':
  p['chest']=(.2*q if side else 0,.35*q,-6*q if side else 4*q);p['head']=(0,.2*q,-4*q);p['RUpper']=(0,-.35*q,-48*q if side else -34*q if down else 31*q);p['RLower']=(0,0,-36*q if side else -23*q if down else 22*q);p['sword']=(0,0,-18*q);p['LUpper']=(0,0,-9*q);p['LHand']=(0,0,5*q);p['paperEdge']=(0,-.15*q,9*q);p['capeTail']=(0,0,-14*q)
 elif m=='copy_hit':
  p['chest']=(.4*q if side else 0,.2*q,8*q if side else -5*q);p['RUpper']=(0,0,44*q if side else 35*q if down else -34*q);p['RLower']=(0,0,21*q if side else 22*q if down else -20*q);p['RHand']=(0,0,10*q);p['sword']=(0,0,19*q);p['LUpper']=(0,0,-13*q);p['head']=(0,.15*q,7*q);p['paperEdge']=(.45*q,.3*q,-11*q);p['capeTail']=(0,0,19*q)
 elif m=='brush_ready':
  p['chest']=(0,-.28*q,-5*q if side else 3*q);p['head']=(0,-.20*q,9*q);p['LUpper']=(0,-.45*q,-52*q if side else 36*q if down else -33*q);p['LLower']=(0,0,-38*q if side else 27*q if down else -25*q);p['brush']=(0,0,-12*q);p['RUpper']=(0,0,9*q);p['paperEdge']=(0,-.3*q,-5*q);p['capeTail']=(0,0,-8*q)
 elif m=='brush_mark':
  p['chest']=(0,.3*q,6*q if side else -3*q);p['head']=(0,.15*q,-6*q);p['LUpper']=(0,0,39*q if side else -28*q if down else 29*q);p['LLower']=(0,0,20*q if side else -18*q if down else 16*q);p['LHand']=(0,0,-8*q);p['brush']=(0,0,14*q);p['paperEdge']=(.32*q,.5*q,14*q);p['capeTail']=(0,0,12*q)
 elif m=='paper_loss':
  p['chest']=(0,.5*q,-8*q);p['head']=(0,.45*q,12*q);p['hair']=(0,0,-9*q);p['band']=(0,.3*q,7*q);p['paperEdge']=(1.1*q,.75*q,24*q);p['capeTail']=(0,.5*q,20*q);p['RUpper']=(0,0,13*q);p['LUpper']=(0,0,-16*q)
 elif m=='restore':
  p['chest']=(0,.35*q,2*q);p['head']=(0,.1*q,-3*q);p['paperEdge']=(-.5*q,.18*q,-9*q);p['capeTail']=(0,.3*q,-12*q);p['hair']=(0,0,4*q)
 elif m=='hurt':
  p['chest']=(-.4*q if side else 0,.35*q,-8*q);p['head']=(0,-.3*q,12*q);p['paperEdge']=(.75*q,.6*q,18*q);p['capeTail']=(0,.3*q,-14*q);p['RUpper']=(0,0,13*q);p['LUpper']=(0,0,-14*q)
 elif m=='death':
  p['pelvis']=(0,4.8*q,7*q);p['chest']=(0,1.0*q,-15*q);p['head']=(0,1.7*q,23*q);p['hair']=(0,.45*q,12*q);p['band']=(0,1*q,-14*q);p['capeTail']=(0,1.1*q,27*q);p['paperEdge']=(1.8*q,1.4*q,33*q);p['LThigh']=(0,0,-35*q);p['RThigh']=(0,0,36*q);p['LBoot']=(0,-1.0*q,24*q);p['RBoot']=(0,-1.0*q,-23*q);p['LUpper']=(0,0,-31*q);p['RUpper']=(0,0,35*q)
 return p
def t(m,q):return {v:pose(v,m,q)for v in views}
def clip(name,frames,fps,loop,poses):
 keys=[]
 for bone in ids:
  tr={v:[(f,tuple(round(z,3)for z in p[v][bone]))for f,p in poses]for v in views};shared=len({tuple(a)for a in tr.values()})==1
  for v,track in({'*':next(iter(tr.values()))}if shared else tr).items():
   if all(x==y==z==0 for _,(x,y,z)in track):continue
   for f,(x,y,a)in track:
    k={'bone':bone,'frame':f,'x':x,'y':y,'angle':a}
    if v!='*':k['view']=v
    keys.append(k)
 assert keys;clips.append({'id':name,'frames':frames,'fps':fps,'loop':loop,'keys':keys})
for n,fps in [('idle',20),('walk',30)]:clip(n,16,fps,True,[(f,t(n,2*math.pi*f/15))for f in(0,4,8,12,15)])
clip('windup',17,24,False,[(f,t('copy_ready',q))for f,q in[(0,0),(4,.25),(8,.55),(12,.8),(16,1)]])
clip('attack',17,40,False,[(0,t('copy_ready',1)),(4,t('copy_hit',.3)),(8,t('copy_hit',.68)),(12,t('copy_hit',1)),(16,t('copy_hit',0))])
clip('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.22),(16,0)]])
clip('death',17,22,False,[(f,t('death',q))for f,q in[(0,0),(4,.25),(8,.56),(12,.82),(16,1)]])
for n,m in [('copy_normal','copy_hit'),('brush_windup','brush_ready'),('brush_mark','brush_mark'),('paper_loss','paper_loss'),('restore_settle','restore')]:
 clip(n,17,28,False,[(f,t(m,q))for f,q in[(0,0),(4,.45),(8,1),(12,.52),(16,0)]])
(root/'creature.json').write_text(json.dumps({'version':1,'density':4,'parts':parts,'views':views,'clips':clips},indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'original independently authored half-paper opponent based only on current game hero art; weapon/brush separate hands, no clone or player override','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 known=set()
 for b in rows:assert b['id']not in known and(b['parent']in known or b['id']=='root');known.add(b['id'])
 assert all(k['bone']in known and k['bone']!='root'for c in clips for k in c['keys']if k.get('view')in[None,v])
 assert next(b for b in rows if b['id']=='brush')['parent']=='LHand';assert next(b for b in rows if b['id']=='sword')['parent']=='RHand'
print('unfinished self candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
