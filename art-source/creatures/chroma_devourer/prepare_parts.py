"""Original Chroma Devourer jaws, throat, pigment sacs, four-foot authored hierarchy."""
from PIL import Image,ImageFilter
from pathlib import Path
import math,json,hashlib
root=Path(__file__).parent;src=root/'source';pieces=src/'pieces';pieces.mkdir(exist_ok=True);D=4
names=['skull','upperjaw','lowerjaw','shoulder','pelvis','foreU','foreL','hindU','hindL','loin','tail','throat','sacRed','sacGold','sacCyan','ruff']
boxes={
'down':[(76,23,314,259),(398,42,698,211),(768,18,1044,259),(1102,5,1419,262),(42,279,346,536),(434,281,675,543),(813,280,997,541),(1123,278,1395,536),(124,567,254,810),(373,570,728,809),(811,569,1002,818),(1124,586,1389,801),(52,851,325,1056),(411,851,683,1056),(765,851,1038,1056),(1100,836,1418,1066)],
'right':[(22,18,370,252),(384,35,705,229),(743,25,1053,255),(1078,8,1437,269),(21,279,337,544),(416,273,669,545),(804,276,1045,546),(1109,277,1403,545),(69,568,287,820),(327,569,723,820),(739,582,1052,815),(1108,566,1405,810),(37,849,335,1064),(400,850,692,1064),(755,850,1052,1064),(1107,825,1394,1077)],
'up':[(74,19,319,264),(394,34,702,215),(770,15,1042,262),(1099,1,1423,268),(36,276,356,540),(432,274,675,543),(811,279,1000,542),(1122,271,1399,540),(119,564,257,813),(371,567,728,815),(807,567,1006,825),(1123,584,1394,806),(44,847,331,1060),(404,845,689,1060),(760,846,1046,1060),(1094,832,1423,1073)]}
legboxes={('down','foreU'):(162,3,460,558),('down','hindU'):(731,3,1178,558),('up','foreU'):(100,580,534,1222),('up','hindU'):(706,580,1204,1222)}
spec=[(10.8,10.1,.50,.53),(11.4,5.6,.5,.30),(10.8,6.6,.5,.24),(13.2,11.6,.5,.54),(11.7,10.1,.5,.56),(5.4,7.0,.53,.18),(4.3,5.8,.52,.13),(6.2,7.0,.52,.20),(4.3,5.6,.51,.13),(14.0,7.2,.5,.54),(7.0,7.1,.51,.17),(7.9,5.6,.5,.28),(5.3,5.3,.5,.5),(5.3,5.3,.5,.5),(5.3,5.3,.5,.5),(9.2,6.5,.5,.3)]
pack={};prov={}
for v in boxes:
 im=Image.open(src/f'{v}-atlas.png').convert('RGBA')
 for n,bb,s in zip(names,boxes[v],spec):
  x0,y0,x1,y1=bb;rect=(max(0,x0-4),max(0,y0-4),min(im.width,x1+4),min(im.height,y1+4));raw=im.crop(rect);original=f'{v}-atlas.png'
  if (v,n)in legboxes:
   raw.save(pieces/f'{v}-{n}-original-paired-in-source.png',optimize=True);im2=Image.open(src/'leg-patch.png').convert('RGBA');rect=legboxes[(v,n)];raw=im2.crop(rect);original='leg-patch.png'
  raw.putalpha(raw.getchannel('A').point(lambda z:0 if z<=19 else round((z-19)*255/236)));f=pieces/f'{v}-{n}.png';raw.save(f,optimize=True)
  w,h,px,py=s
  if v=='right'and n=='skull':w=12.7;h=9.0;px=.28
  if v=='right'and n=='upperjaw':w=11.2;h=5.6;px=.17;py=.32
  if v=='right'and n=='lowerjaw':w=11.0;h=6.2;px=.17;py=.32
  if v=='right'and n=='tail':w=10.8;h=5.9;px=.89;py=.45
  if v=='right'and n=='loin':w=16.7;h=8.4
  for far in (False,True)if v=='right'and n in('foreU','foreL','hindU','hindL')else(False,):
   scale=.84 if far else 1;ww,hh=round(w*D*scale),round(h*D*scale);pic=Image.new('RGBA',(ww+4,hh+4));r,g,b,a=raw.resize((ww,hh),Image.Resampling.LANCZOS).split();gamma=.83 if far else .68 if n in('skull','shoulder','pelvis','foreU','foreL','hindU','hindL','loin','tail') else .85;lut=[round(255*(x/255)**gamma)for x in range(256)];factor=.83 if n.startswith('sac')else 1;a=a.point(lambda z:round(z*factor));pic.alpha_composite(Image.merge('RGBA',(r.point(lut),g.point(lut),b.point(lut),a)),(2,2));key=v+'_'+n+('_far'if far else '');pack[key]=(pic,round(2+ww*px,2),round(2+hh*py,2));prov[key]={'source':str(f.relative_to(root)),'original':original,'crop':rect,'pivot':[round(2+ww*px,2),round(2+hh*py,2)],'gamma':gamma,'opacity':factor}
a=Image.open(pieces/'down-pelvis.png').convert('RGBA').getchannel('A');a=a.crop(a.getbbox()).resize((90,12),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(2.1)).point(lambda z:round(z*.23));sh=Image.new('RGBA',(94,16));dark=Image.new('RGBA',a.size,(6,8,16,0));dark.putalpha(a);sh.alpha_composite(dark,(2,2));prov['shadow']={'source':'original pelvis silhouette static ground projection','pivot':[47,8]}
cell=80;cols=7;atlas=Image.new('RGBA',(cell*cols,cell*((len(pack)+cols-1)//cols)+18));parts={}
for i,(n,(pic,x,y))in enumerate(pack.items()):
 assert max(pic.size)<=cell,(n,pic.size);xx=i%cols*cell;yy=i//cols*cell;atlas.alpha_composite(pic,(xx,yy));parts[n]={'x':xx,'y':yy,'width':pic.width,'height':pic.height,'pivotX':x,'pivotY':y}
yy=atlas.height-18;atlas.alpha_composite(sh,(0,yy));parts['shadow']={'x':0,'y':yy,'width':94,'height':16,'pivotX':47,'pivotY':8};atlas.save(root/'parts.png',optimize=True)
def view(v):
 rows=[];side=v=='right';down=v=='down'
 def N(id,parent,x=0,y=0,z=0,part=None,angle=0,flip=False):
  d={'id':id,'parent':parent,'x':x,'y':y,'z':z,'angle':angle,'flip':flip}
  if part:d['part']=part if part=='shadow'else v+'_'+part
  rows.append(d)
 N('root',None,z=-30,part='shadow');N('body','root',0,-13.3);N('loin','body',0,-.5,1,'loin')
 N('pelvis','body',-5.6 if side else 0,-2.7 if down else 2.3 if not side else .7,2 if down or side else 7,'pelvis')
 N('shoulder','body',4.6 if side else 0,.6 if down else -3.9 if not side else -.8,6 if down or side else 2,'shoulder')
 N('tail','pelvis',-4.6 if side else 0,-.9 if side else (-3 if down else 2),0 if down or side else 8,'tail',-11 if side else 175 if down else 11)
 N('neck','shoulder',3.0 if side else 0,0 if side else -1 if down else -2)
 N('throat','neck',1.4 if side else 0,3.1,7 if down or side else 2,'throat')
 N('ruff','neck',0,1.3,7 if down or side else 2,'ruff')
 N('skull','neck',3.4 if side else 0,-2.5 if side else -2.1 if down else -3.0,12 if down or side else 1,'skull')
 N('upperjaw','skull',2.2 if side else 0,1.0 if side else 2.15,13 if down or side else 0,'upperjaw')
 N('lowerjaw','skull',2.0 if side else 0,3.6 if side else 4.6,11 if down or side else 0,'lowerjaw')
 # Actual enclosed sacs use distinct positions/shape materials; not rendered hits.
 for n,x,y,z in [('sacRed',-3.8 if not side else -1.2,-.2,8),('sacGold',0 if not side else -3.4,1.1,9),('sacCyan',3.8 if not side else -5.6,-.2,8)]:
  N(n,'body',x,y,z if v!='up'else 8,n)
 if side:legs=[('FL','shoulder',1.2,2.3,-6,True,True),('FR','shoulder',.4,3.3,9,False,True),('HL','pelvis',-.6,2.0,-6,True,False),('HR','pelvis',-1.3,3.1,6,False,False)]
 else:legs=[('FL','shoulder',-4.2,2.0,9 if down else -6,False,True),('FR','shoulder',4.2,2.0,9 if down else -6,False,True),('HL','pelvis',-4.2,1.4,-5 if down else 9,False,False),('HR','pelvis',4.2,1.4,-5 if down else 9,False,False)]
 for id,parent,x,y,z,far,fore in legs:
  ext='_far'if far else'';typ='fore'if fore else'hind';flip=not side and id.endswith('L');N(id+'U',parent,x,y,z,typ+'U'+ext,angle=(-5 if fore else 8)if side else(5 if flip else -5),flip=flip);N(id+'L',id+'U',0,4.5 if not far else 3.7,z+.1,typ+'L'+ext,flip=flip)
 return rows
views={v:view(v)for v in boxes};ids=[x['id']for x in views['right']if x['id']!='root'];legs=['FL','FR','HL','HR'];clips=[]
def pose(v,m,q):
 p={x:(0,0,0)for x in ids};side=v=='right';down=v=='down'
 if m in ('idle','walk'):
  s=math.sin(q);w=1 if m=='walk'else .55;p['body']=(0,.35*s*w,0);p['shoulder']=(0,.28*s,3*s if side else 0);p['skull']=(0,.28*s,-3*s);p['upperjaw']=(0,-.1*s,-3*s);p['lowerjaw']=(0,.22*s,5*s if side else 0);p['throat']=(0,.37*math.sin(q-.45),2*s);p['tail']=(0,0,8*math.sin(q-.8));p['ruff']=(0,.25*s,3*s)
  for i,n in enumerate(('sacRed','sacGold','sacCyan')):p[n]=(0,.40*math.sin(q-i*.4),4*math.sin(q-i*.4))
  if m=='walk':
   for n in legs:
    phase=q+(0 if n in('FL','HR')else math.pi);x=math.sin(phase);lift=max(0,math.cos(phase));p[n+'U']=(0,-.44*lift if not side else -.12*lift,15*x if side else (6 if n.endswith('L')else -6)*x);p[n+'L']=(0,-.35*lift,-15*lift-5*x if side else -4*x)
 elif m=='absorb':
  p['body']=(0,.55*q,0);p['neck']=(0,.8*q,-7*q if side else 0);p['skull']=(.25*q if side else 0,.25*q,-7*q if side else 0);p['upperjaw']=(0,.18*q,5*q if side else 0);p['lowerjaw']=(0,-1.35*q,-12*q if side else 0);p['throat']=(0,-.7*q,-5*q);p['sacRed']=(.55*q,0,-6*q);p['sacGold']=(0,-.65*q,5*q);p['sacCyan']=(-.55*q,0,6*q);p['ruff']=(0,.3*q,-6*q);p['tail']=(0,0,-10*q)
 elif m=='expel':
  p['body']=(.45*q if side else 0,-.45*q,0);p['neck']=(.65*q if side else 0,-.35*q,4*q if side else 0);p['skull']=(.75*q if side else 0,-.25*q,-4*q if side else 0);p['upperjaw']=(0,-.85*q,-23*q if side else 0);p['lowerjaw']=(0,1.9*q,26*q if side else 0);p['throat']=(0,.8*q,8*q);p['sacRed']=(-.7*q,.35*q,7*q);p['sacGold']=(0,.6*q,-6*q);p['sacCyan']=(.7*q,.35*q,-7*q);p['ruff']=(0,0,7*q);p['tail']=(0,0,12*q)
 elif m=='expose':
  p['body']=(0,.7*q,4*q if side else 0);p['neck']=(0,-.8*q,-13*q if side else 0);p['skull']=(0,-.5*q,9*q);p['upperjaw']=(0,-.35*q,-9*q if side else 0);p['lowerjaw']=(0,.9*q,11*q if side else 0);p['sacRed']=(-1.3*q,-.35*q,13*q);p['sacGold']=(0,-.65*q,-5*q);p['sacCyan']=(1.3*q,-.35*q,-13*q);p['throat']=(0,.6*q,8*q);p['ruff']=(0,-.4*q,-8*q)
 elif m=='hurt':
  p['body']=(-.55*q if side else 0,.5*q,-5*q);p['neck']=(0,-.2*q,7*q);p['skull']=(0,-.35*q,10*q);p['lowerjaw']=(0,.45*q,-8*q);p['sacRed']=(-.5*q,.55*q,-9*q);p['sacGold']=(0,.55*q,10*q);p['sacCyan']=(.5*q,.55*q,9*q);p['tail']=(0,0,14*q)
 elif m=='death':
  p['body']=(0,5.5*q,9*q);p['neck']=(0,1.4*q,17*q if side else 0);p['skull']=(0,.8*q,12*q);p['upperjaw']=(0,.2*q,5*q);p['lowerjaw']=(0,1.2*q,-12*q);p['throat']=(0,1.5*q,9*q);p['tail']=(0,1.0*q,28*q)
  for i,n in enumerate(('sacRed','sacGold','sacCyan')):
   a=max(0,min(1,(q-i*.18)/(1-i*.18)));p[n]=((1-i)*1.6*a,2.0*a,11*(1-i)*a)
  for n in legs:
   f=n.startswith('F');p[n+'U']=(0,0,(39 if f else-25)*q if side else(14 if n.endswith('L')else-14)*q);p[n+'L']=(0,-1.4*q,(-61 if f else 35)*q if side else -15*q)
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
for n,fps in [('idle',18),('walk',22)]:clip(n,16,fps,True,[(f,t(n,2*math.pi*f/15))for f in(0,4,8,12,15)])
for n,m in [('windup','absorb'),('absorb_color','absorb')]:clip(n,17,24,False,[(f,t(m,q))for f,q in[(0,0),(4,.25),(8,.52),(12,.8),(16,1)]])
for n in ('attack','expel_color'):clip(n,17,40,False,[(0,t('absorb',1)),(4,t('expel',.28)),(8,t('expel',.65)),(12,t('expel',1)),(16,t('expel',0))])
clip('stagger_expose',17,26,False,[(f,t('expose',q))for f,q in[(0,0),(4,.7),(8,1),(12,.56),(16,0)]])
clip('hurt',17,16/.24,False,[(f,t('hurt',q))for f,q in[(0,0),(4,1),(8,-.45),(12,.22),(16,0)]])
clip('death',17,22,False,[(f,t('death',q))for f,q in[(0,0),(4,.25),(8,.56),(12,.83),(16,1)]])
(root/'creature.json').write_text(json.dumps({'version':1,'density':4,'parts':parts,'views':views,'clips':clips},indent=2)+'\n')
(src/'part-provenance.json').write_text(json.dumps({'scope':'three original independent ink-black beast sheets, extra individual limb patch, independent jaws and actual pigment sac material, no world effect/damage','parts':prov,'sha256':{f.relative_to(root).as_posix():hashlib.sha256(f.read_bytes()).hexdigest()for f in[*src.glob('*.png'),*pieces.glob('*.png'),root/'parts.png',root/'creature.json']}},indent=2)+'\n')
for n,p in parts.items():
 c=atlas.crop((p['x'],p['y'],p['x']+p['width'],p['y']+p['height']));bb=c.getchannel('A').getbbox();assert bb and bb[0]>=1 and bb[1]>=1 and bb[2]<c.width and bb[3]<c.height,(n,bb,c.size)
for v,rows in views.items():
 known=set()
 for b in rows:assert b['id']not in known and(b['parent']in known or b['id']=='root');known.add(b['id'])
 assert all(k['bone']in known and k['bone']!='root'for c in clips for k in c['keys']if k.get('view')in[None,v])
print('chroma devourer candidate',len(parts),[(v,len(x))for v,x in views.items()],[(c['id'],len(c['keys']))for c in clips],atlas.size)
