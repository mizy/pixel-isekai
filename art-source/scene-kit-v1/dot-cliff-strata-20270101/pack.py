"""Independent native scene-kit cliff strata. Real alpha crops and horizontal
seam fixing for traversable-width visual modules, not game collision or terrain."""
from pathlib import Path
from PIL import Image,ImageFilter
from scipy import ndimage
import numpy as np,math,json,hashlib
r=Path(__file__).parent;sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assets=[
 ('slate-face','冷灰板岩立面','cliff-face-slate','板岩', 'strips',0),
 ('sand-face','暖灰砂砾岩立面','cliff-face-sand','沉积岩','strips',1),
 ('grass-lip','悬崖草皮覆缘','cliff-lip','草与薄土','strips',2),
 ('left-cap','崖缘左端外角','cliff-left-cap','板岩','details',0),
 ('right-cap','崖缘右端外角','cliff-right-cap','板岩','details',1),
 ('inner-cleft','内折岩隙','cliff-inner','板岩','details',2),
 ('fallen-scree','山脚碎石堆','cliff-scree','岩石苔藓','details',3),
 ('root-drape','崖边悬根','cliff-root','根系与叶','details',4),
 ('moss-flower','岩生苔花','cliff-flora','苔藓花','details',5),
 ('sand-left-cap','沉积岩左端外角','cliff-left-cap-sand','沉积岩','sandcaps',0),
 ('sand-right-cap','沉积岩右端外角','cliff-right-cap-sand','沉积岩','sandcaps',1),
 ('sand-cleft','沉积岩内折岩隙','cliff-inner-sand','沉积岩','sandcaps',2)]
# Choose actual components, not grid segmentation. Source row/column only selects
# the correct semantic component; exact alpha bounds are measured.
def extract(file,count,rowlen):
 p=r/'source'/f'{file}.png';im=Image.open(p).convert('RGBA');a=np.array(im);L,_=ndimage.label(a[:,:,3]>=100,structure=np.ones((3,3)));counts=np.bincount(L.ravel());counts[0]=0
 ids=np.argsort(counts)[-count:];assert min(counts[ids])>1000,(file,sorted(counts)[-count:])
 objs=[]
 for j in ids:
  y,x=np.where(L==j);objs.append((int(x.min()),int(y.min()),int(x.max()+1),int(y.max()+1),int(j)))
 objs.sort(key=lambda b:(b[1]+b[3])/2);rows=[]
 for k in range(0,count,rowlen):rows.extend(sorted(objs[k:k+rowlen],key=lambda a:(a[0]+a[2])/2))
 return p,a,L,rows
packs={k:extract(k,n,c) for k,n,c in [('strips',3,1),('details',6,3),('sandcaps',3,3)]};items=[]
for key,label,slot,mat,file,i in assets:
 p,a,L,rows=packs[file];bx,by,BX,BY,j=rows[i]
 if file=='sandcaps':
  x=0 if i==0 else (rows[i-1][2]+bx)//2;X=a.shape[1] if i==2 else (rows[i+1][0]+BX)//2;y=0;Y=a.shape[0]
 elif file=='details':
  row=i//3;col=i%3;rr=rows[row*3:row*3+3];x=0 if col==0 else (rr[col-1][2]+bx)//2;X=a.shape[1] if col==2 else (rr[col+1][0]+BX)//2;y=0 if row==0 else (max(v[3] for v in rows[:3])+min(v[1] for v in rows[3:]))//2;Y=(max(v[3] for v in rows[:3])+min(v[1] for v in rows[3:]))//2 if row==0 else a.shape[0]
 else:
  x=max(0,bx-5);X=min(a.shape[1],BX+5);y=0 if i==0 else (rows[i-1][3]+by)//2;Y=a.shape[0] if i==2 else (BY+rows[i+1][1])//2
 arr=a[y:Y,x:X].copy();lc,n=ndimage.label(arr[:,:,3]>=100,structure=np.ones((3,3)));cnt=np.bincount(lc.ravel());cnt[0]=0
 # Keep legitimate detached pebbles, small roots and foliage from the measured cell.
 keep=ndimage.binary_dilation(np.isin(lc,np.where(cnt>=8)[0]),iterations=3)
 arr[:,:,3]=np.where(keep,arr[:,:,3],0);arr[arr[:,:,3]<10]=0;arr[arr[:,:,3]==0,:3]=0;cut=Image.fromarray(arr);bb=cut.getbbox();raw=cut.crop(bb)
 raw.save(r/f'atoms/{key}-raw.png')
 items.append(dict(id=key,label=label,slot=slot,material=mat,source=f'source/{file}.png',sourceSha256=sha(p),sourceRect=[x+bb[0],y+bb[1],x+bb[2],y+bb[3]],sourceSize=list(raw.size),raw=f'atoms/{key}-raw.png'))
 print(key,raw.size)
# Use common logical dimensions for both face strips; preserve true source data.
# Crops remove rounded terminal edge areas: separate end cap atoms provide that shape.
# Reusable horizontal strip edges are periodized as premultiplied RGBA, exact at
# opposing native and HD column samples. Only a small seam taper changes source.
faces=[Image.open(r/x['raw']).convert('RGBA') for x in items[:2]]
minH=min(z.height for z in faces);faceH=min(84,(minH//4)//4*4)
assert faceH>=40,faceH
faceW=144
def matched(crops,nw,nh):
 # A family of two distinct crop regions shares one canonical opposing edge.
 pm=[]
 for im in crops:
  arr=np.array(im.resize((nw,nh),Image.Resampling.LANCZOS)).astype(float)
  a=arr[:,:,3:]/255;pm.append(np.concatenate([arr[:,:,:3]*a,arr[:,:,3:]],axis=2))
 canonical=np.mean([a[:,i] for a in pm for i in [0,-1]],axis=0)
 width=min(nw//8,round(nw*.065));out=[]
 for a in pm:
  for k in range(width):
   w=.5+.5*math.cos(math.pi*k/max(1,width-1));a[:,k]=a[:,k]*(1-w)+canonical*w;a[:,-1-k]=a[:,-1-k]*(1-w)+canonical*w
  rgba=np.empty_like(a);rgba[:,:,3]=a[:,:,3];rgba[:,:,:3]=np.divide(a[:,:,:3]*255,a[:,:,3:],out=np.zeros_like(a[:,:,:3]),where=a[:,:,3:]>1)
  x=np.uint8(np.clip(np.rint(rgba),0,255));x[x[:,:,3]==0,:3]=0
  assert np.array_equal(x[:,0],x[:,-1]);out.append(Image.fromarray(x))
 assert np.array_equal(np.array(out[0])[:,0],np.array(out[1])[:,-1]);return out
derived=[]
for q in items:
 key=q['id'];raw=Image.open(r/q['raw']).convert('RGBA')
 if key in ['slate-face','sand-face','grass-lip']:
  w,h=raw.size;lh=faceH if key!='grass-lip' else min(26,h//4);lw=faceW
  assert lh>=12 and w>=4*lw and h>=4*lh,(key,raw.size,lw,lh)
  ideal=lw/lh;targetW=min((w-2*round(w*.035))//2,round(h*ideal));targetW=max(4*lw,targetW);assert 2*targetW<=w-2
  x0=max(1,round(w*.035));x1=w-targetW-x0
  assert x0+targetW<=x1
  coords=[[x0,0,x0+targetW,h],[x1,0,x1+targetW,h]];crops=[raw.crop(rect) for rect in coords];q['productionCrop']=coords[0]
  d=dict(id=key+'-v1',label=q['label']+' · 第二源段',derivedFrom=key,sourceCrop=coords[1],slot=q['slot'],material=q['material'],logicalSize=[lw,lh],art1x=f'atoms/{key}-v1-1x.png',art4x=f'atoms/{key}-v1-4x.png')
  derived.append(d)
  for den in [1,4]:
   a,b=matched(crops,lw*den,lh*den);a.save(r/f'atoms/{key}-{den}x.png');b.save(r/f'atoms/{key}-v1-{den}x.png')
  q['seam']='two separate source regions with common opposing premultiplied RGBA canonical edge, exact same-material repetition'
 else:
  long=min(84 if key in ['left-cap','right-cap','inner-cleft','sand-left-cap','sand-right-cap','sand-cleft'] else 64,max(raw.size)//4)
  lw,lh=[max(1,int(z*long/max(raw.size))) for z in raw.size]
  assert lw*4<=raw.width and lh*4<=raw.height
  for den in [1,4]:raw.resize((lw*den,lh*den),Image.Resampling.LANCZOS).save(r/f'atoms/{key}-{den}x.png')
 q.update(logicalSize=[lw,lh],art1x=f'atoms/{key}-1x.png',art4x=f'atoms/{key}-4x.png',anchor=[lw//2,lh])
# contact and projected shades from real alpha silhouettes (not extra original atoms)
def shadow(key):
 im=Image.open(r/f'atoms/{key}-4x.png').convert('RGBA');w,h=im.size;a=im.getchannel('A');bb=a.getbbox();pad=round(max(w,h)*.24);ow=w+2*pad+round(.45*h);oh=h+2*pad+round(.25*h)
 bottom=bb[3]-1;kx=.27;ky=.13;periodic='face' in key
 ap=a
 if periodic:
  ap=Image.new('L',(w*3,h))
  for i in range(3):ap.paste(a,(i*w,0))
 cast=ap.transform((ow,oh),Image.Transform.AFFINE,(1,-kx/ky,-pad+kx*(bottom+pad)/ky+(w if periodic else 0),0,-1/ky,bottom+(bottom+pad)/ky),resample=Image.Resampling.BICUBIC)
 cast=cast.filter(ImageFilter.GaussianBlur(max(2,h*.012))).point(lambda z:round(z*.29))
 source=np.array(a);source[:max(0,bottom-round(h*.15)),:]=0
 near=Image.fromarray(source).resize((w,max(2,round(h*.28))),Image.Resampling.LANCZOS)
 contact=Image.new('L',(ow,oh));contact.paste(near,(pad,pad+bottom-round(bottom*.28)));contact=contact.filter(ImageFilter.GaussianBlur(max(2,h*.016))).point(lambda z:round(z*.49))
 out={}
 for kind,m in [('cast',cast),('contact',contact)]:
  b=m.getbbox();assert b
  if periodic:b=(pad,b[1],pad+w,b[3])
  z=Image.new('RGBA',m.size,(28,38,52,0));z.putalpha(m);z=z.crop(b);name=f'shadows/{key}-{kind}'
  # Each section is exactly one width. Average opposite edges to prevent double shadow at repeated seams.
  if periodic:
   ar=np.array(z);side=np.uint8(np.rint((ar[:,0].astype(float)+ar[:,-1])/2));ar[:,0]=side;ar[:,-1]=side;z=Image.fromarray(ar)
  z.save(r/(name+'-4x.png'));small=z.resize((max(1,round(z.width/4)),max(1,round(z.height/4))),Image.Resampling.LANCZOS)
  if periodic:
   ar=np.array(small);side=np.uint8(np.rint((ar[:,0].astype(float)+ar[:,-1])/2));ar[:,0]=side;ar[:,-1]=side;small=Image.fromarray(ar)
  small.save(r/(name+'-1x.png'))
  out[kind]=dict(art4x=name+'-4x.png',art1x=name+'-1x.png',normalizedRect=[(b[0]-pad)/w,(b[1]-pad)/h,(b[2]-b[0])/w,(b[3]-b[1])/h],sourceAlpha=key)
 return out
shadows={key:shadow(key) for key in ['slate-face','slate-face-v1','sand-face','sand-face-v1','left-cap','right-cap','fallen-scree','inner-cleft','sand-left-cap','sand-right-cap','sand-cleft']}
prefix='art-source/scene-kit-v1/'+r.name
src=[dict(id='dot-cliff-'+q['id'],label=q['label'],group='原子 · 峡谷地貌',slot=q['slot'],material=q['material'],source=prefix+'/'+q['art1x']) for q in items]
for q in derived:src.append(dict(id='dot-cliff-'+q['id'],label=q['label'],group='派生 · 同岩性重复段',slot=q['slot'],material=q['material'],source=prefix+'/'+q['art1x']))
for key,records in shadows.items():
 for kind,s in records.items():src.append(dict(id='dot-csh-'+key+'-'+kind,label=key+' '+kind+' · 独立阴影',group='派生 · 悬崖投影',slot='shadow-'+kind,material='光照遮蔽',source=prefix+'/'+s['art1x']))
for i in range(4):
 key='meadow'+('-v'+str(i) if i else '')
 src.append(dict(id='dot-cliff-ground-'+str(i),label='旧草皮 · 地形对照 '+str(i),group='旧原子 · 场景对照',slot='ground',material='草',source='art-source/scene-kit-v1/dot-seamless-terrain-20270101/materials/'+key+'-1x.png'))
oldshadow=json.loads((r.parent/'dot-seamless-terrain-20270101/shadow-manifest.json').read_text())['oak-tree']
for kind,z in oldshadow.items():src.append(dict(id='dot-cliff-old-tree-'+kind,label='旧树 '+kind+' · 高台对照',group='旧原子 · 高台投影',slot='shadow-'+kind,material='透明光影',source='art-source/scene-kit-v1/dot-seamless-terrain-20270101/'+z['file']))
def p(ref,x,y,w,h,swap=False):return dict(ref=ref,box=[x,y,w,h],**({'swap':True} if swap else {}))
# Native 3-cell-wide cliff strip module: same material horizontally, stable line.
# Shared lip and different face compatible with the same occupied box. Shadows are
# independent contextual layers, excluded from seamless strip proof.
mods=[]
for mat in ['slate','sand']:
 for v in ['', '-v1']:
  mods.append(dict(id='dot-cliff-'+mat+v+'-strip',label=('板岩' if mat=='slate' else '沉积岩')+' · 连续崖壁段'+(' B' if v else ' A'),group='模块 · 三格崖壁',w=3,h=3,slot='cliff-strip-'+mat,parts=[p('dot-cliff-'+mat+'-face'+v,0,.34,3,2.27,True),p('dot-cliff-grass-lip'+v,0,.18,3,.57,True)]))
# proof layouts: long bluff, broken terrace. Each distinct layout only arranged
# assets, no map/physics claims. New face/caps and independent details reused.
W,H=12,8
defs={
 'bluff':{'label':'板岩高台 · 一条连续崖缘','segments':[(2,2.6,'slate'),(5,2.6,'slate'),(8,2.6,'slate')],'caps':[(.65,2.77,'left-cap',1.55,2.54),(10.75,2.77,'right-cap',1.05,2.54)],'details':[(2.6,4.85,'fallen-scree',1.5,.9),(6.55,3.23,'root-drape',.72,1.85),(8.4,4.8,'moss-flower',1.05,.68)]},
 'terrace':{'label':'沉积岩台地 · 错层与山脚','segments':[(1.1,1.05,'sand'),(4.1,1.05,'sand'),(5.6,4.22,'slate'),(8.6,4.22,'slate')],'caps':[(.05,1.22,'sand-left-cap',1.25,2.46),(6.85,1.22,'sand-right-cap',1.0,2.46),(4.3,4.39,'left-cap',1.5,2.48),(11.2,4.39,'right-cap',.72,2.48)],'details':[(3.25,1.48,'sand-cleft',1.0,2.2),(8.2,5.12,'root-drape',.65,1.62),(9.75,6.55,'fallen-scree',1.3,.8),(2,3.31,'moss-flower',.94,.62)]}}
prefabs=[];info={}
for key,z in defs.items():
 ground=[p('dot-cliff-ground-'+str((x*5+y*13+x*y)%4),x,y,1,1)for y in range(H)for x in range(W)]
 gid='dot-cliff-'+key+'-ground';mods.append(dict(id=gid,label=z['label']+' · 草地对照',group='模块 · 场景对照',w=W,h=H,parts=ground))
 strips=[p('dot-cliff-'+mat+('-v1' if i%2 else '')+'-strip',x,y,3,3,True)for i,(x,y,mat) in enumerate(z['segments'])]
 objs=[p('dot-cliff-'+name,x,y,w,h)for x,y,name,w,h in z['caps']+z['details']]
 shadowparts=[]
 # Each shadow follows the source object's target box. Use actual source alpha
 # and avoid exceeding the native scene boundary. Same layout with no shadows.
 logical=[(x,y+.34,mat+'-face'+('-v1' if i%2 else ''),3,2.27)for i,(x,y,mat) in enumerate(z['segments'])]+z['caps']+z['details']
 for x,y,name,w,h in logical:
  for kind,rec in shadows.get(name,{}).items():
   dx,dy,dw,dh=rec['normalizedRect'];box=[x+dx*w,y+dy*h,dw*w,dh*h]
   if min(box[:2])>=0 and box[0]+box[2]<=W and box[1]+box[3]<=H:shadowparts.append(p('dot-csh-'+name+'-'+kind,*box))
 # The strip module is above its contact shadow; cap overlays close ends. Order
 # all face/cap layers by authored elevation tier; no overlap is collision.
 common=[p(gid,0,0,W,H)]
 # Contextual reuse: tree and small bushes on elevated grass, stand below ridge's
 # crest line by their actual base anchor. Keep the same props in both modes.
 if key=='bluff':upper=[p('oak-tree',2.4,.16,1.55,2.35),p('dot-cliff-moss-flower',8.4,1.45,1.15,.63),p('flowers',4.85,1.8,.85,.74)]
 else:upper=[p('oak-tree',8.7,1.58,1.55,2.35),p('dot-cliff-moss-flower',2.5,.12,1.0,.58),p('flowers',5.5,.28,.74,.64)]
 upper_shadows=[];x,y,w,h=upper[0]['box']
 for kind,zold in oldshadow.items():
  dx,dy,dw,dh=zold['normalizedRect'];upper_shadows.append(p('dot-cliff-old-tree-'+kind,x+dx*w,y+dy*h,dw*w,dh*h))
 plain=common+upper+strips+objs;lit=common+upper_shadows+upper+shadowparts+strips+objs
 # Native layer list intentionally enables same-slot strip substitution.
 alt_strips=[p('dot-cliff-'+mat+('-v1' if i%2==0 else '')+'-strip',x,y,3,3,True)for i,(x,y,mat) in enumerate(z['segments'])]
 alt_logical=[(x,y+.34,mat+'-face'+('-v1' if i%2==0 else ''),3,2.27)for i,(x,y,mat) in enumerate(z['segments'])]+z['caps']+z['details'];alt_sh=[]
 for x,y,name,w,h in alt_logical:
  for kind,rec in shadows.get(name,{}).items():
   dx,dy,dw,dh=rec['normalizedRect'];box=[x+dx*w,y+dy*h,dw*w,dh*h]
   if min(box[:2])>=0 and box[0]+box[2]<=W and box[1]+box[3]<=H:alt_sh.append(p('dot-csh-'+name+'-'+kind,*box))
 alt_base=common+upper+alt_strips+objs;alt_lit=common+upper_shadows+upper+alt_sh+alt_strips+objs
 for mode,layers in [('base',plain),('lit',lit),('alt-base',alt_base),('alt-lit',alt_lit)]:
  pid='dot-cliff-'+key+'-'+mode
  title=z['label']+(' · 独立阴影' if mode=='lit' else ' · 原色无投影' if mode=='base' else ' · 同槽替换有影' if mode=='alt-lit' else ' · 同槽替换无影')
  prefabs.append(dict(id=pid,label=title,use='terrain',w=W,h=H,parts=layers))
 info[key]=dict(label=z['label'],base='dot-cliff-'+key+'-base',lit='dot-cliff-'+key+'-lit',altBase='dot-cliff-'+key+'-alt-base',altLit='dot-cliff-'+key+'-alt-lit',shadowLayers=len(shadowparts)+len(upper_shadows),segments=z['segments'])
kit=dict(schema=1,seed=20270107,groups=[],kit=dict(sources=src,modules=mods,prefabs=prefabs))
(r/'kit.json').write_text(json.dumps(kit,ensure_ascii=False,indent=2)+'\n')
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='twelve independent cliff atoms; real native scene-kit candidate modules, not runtime maps',items=items,derived=derived,shadows=shadows,layouts=info),ensure_ascii=False,indent=2)+'\n')
print('twelve distinct atoms, two same-width strips, two layout and shadow pairs',len(src))
