"""Bind independent existing slot templates in an isolated candidate atlas.
Never write the main-session assets or redistribute its snapshot."""
from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np, hashlib, json, sys, copy, math
r=Path(__file__).parent;snap=Path(sys.argv[1]);dest=Path(sys.argv[2]);dest.mkdir(exist_ok=True,parents=True)
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
dirs=['down','se','right','ne','up']
styles=[('dawnsteel','晨钢巡卫',{'coat':'晨钢层甲','skirt':'晨钢腰甲','legs':'晨钢护胫靴'}),('duskleaf','暮叶斥候',{'coat':'暮叶皮布上衣','skirt':'暮叶腰封','legs':'暮叶旅行靴'})]
ref=next(z for z in json.loads(snap.read_text()) if z['id']=='roland')
assert ref['body']=='male' and set(ref['slots'])=={'head','coat','skirt','legs'}
slots=['coat','coat','coat','skirt','legs'];kinds=['body','upper-sleeve','lower-sleeve','waist','leg']
items=[];candidates=[];indexes=[]
for stem,label,names in styles:
 original=r/'source'/f'{stem}.png';img=Image.open(original).convert('RGBA');a=np.array(img);L,_=ndimage.label(a[:,:,3]>=100,structure=np.ones((3,3)));cnt=np.bincount(L.ravel());cnt[0]=0
 ids=np.argsort(cnt)[-25:]; assert min(cnt[ids])>1000; objects=[]
 for j in ids:
  y,x=np.where(L==j);objects.append((int(x.min()),int(y.min()),int(x.max()+1),int(y.max()+1),int(j)))
 objects.sort(key=lambda b:(b[1]+b[3])/2)
 atlas=Image.new('RGBA',(4096,4096));px=4;py=4;rh=0
 def place(raw):
  global px,py,rh
  if px+raw.width+4>atlas.width:px=4;py+=rh+4;rh=0
  assert py+raw.height+4<atlas.height,(px,py,raw.size)
  atlas.paste(raw,(px,py));result=[px,py,raw.width,raw.height];px+=raw.width+4;rh=max(rh,raw.height);return result
 index=dict(schema=ref['schema'],id=stem,name=label,body='male',slots={k:dict(name=names[k],views={}) for k in names},url=f'/dot-native-gear/{stem}/')
 proof={k:dict(id=stem+'-'+k,name=names[k],slot=k,body='male',views={},mirror={'left':'right','sw':'se','nw':'ne'}) for k in names}
 for row in range(5):
  cells=sorted(objects[row*5:row*5+5],key=lambda b:(b[0]+b[2])/2)
  for col,d in enumerate(dirs):
   x,y,X,Y,j=cells[col];x=max(0,x-4);y=max(0,y-4);X=min(img.width,X+4);Y=min(img.height,Y+4)
   crop=a[y:Y,x:X].copy();keep=ndimage.binary_dilation(L[y:Y,x:X]==j,iterations=2);crop[:,:,3]=np.where(keep,crop[:,:,3],0);crop[crop[:,:,3]<10]=0;crop[crop[:,:,3]==0,:3]=0
   cut=Image.fromarray(crop);bb=cut.getbbox();assert bb[0]>0 and bb[1]>0 and bb[2]<cut.width and bb[3]<cut.height,(stem,row,d,bb,cut.size);raw=cut.crop(bb);orientationCorrected=stem=='duskleaf' and d=='ne'
   if orientationCorrected:raw=raw.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
   slot=slots[row];kind=kinds[row];name=f'{stem}-{kind}-{d}';raw.save(r/f'atoms/{name}-raw.png')
   logical=min(80,max(raw.size)//4);lw,lh=[max(1,int(v*logical/max(raw.size))) for v in raw.size];assert lw*4<=raw.width and lh*4<=raw.height
   for n in [1,4]:raw.resize((lw*n,lh*n),Image.Resampling.LANCZOS).save(r/f'atoms/{name}-{n}x.png')
   item=dict(id=name,set=stem+'-'+slot,part=kind,view=d,slot=slot,source=f'source/{stem}.png',sourceSha256=sha(original),sourceRect=[x+bb[0],y+bb[1],x+bb[2],y+bb[3]],sourceSize=list(raw.size),orientationCorrected=orientationCorrected,logicalSize=[lw,lh],raw=f'atoms/{name}-raw.png',art1x=f'atoms/{name}-1x.png',art4x=f'atoms/{name}-4x.png');items.append(item)
   target=ref['slots'][slot]['views'][d]
   views=index['slots'][slot]['views'].setdefault(d,{})
   pv=proof[slot]['views'].setdefault(d,{})
   # Same native rig joint angles and destinations, independent texture UV. For bilateral
   # front and back use a mirror of one symmetric sleeve/leg on the other side.
   def add(bone,pic,sourceRange=None,mirrored=False):
    bind=copy.deepcopy(target[bone]);bind['uv']=place(pic)
    views[bone]=bind
    pv[bone]=dict(texture=item['raw'],sourceRange=sourceRange or [0,0,*raw.size],mirrored=mirrored,anchor=bind['anchor'],pivot=bind['pivot'],referenceSize=target[bone]['uv'][2:])
   if kind=='body':add('body',raw)
   elif kind in ['upper-sleeve','lower-sleeve']:
    suffix='Arm' if kind=='upper-sleeve' else 'Hand'
    for side in ['near','far']:
     mirrored=side=='far' and d in ['down','up'];add(side+suffix,raw.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if mirrored else raw,mirrored=mirrored)
   elif kind=='waist':
    # Continuous six-band waist texture; split into contiguous native layers with
    # one row overlap, as in the existing source mesh contract.
    for n in range(6):
     start=math.floor(raw.height*n/6);end=min(raw.height,math.ceil(raw.height*(n+1)/6)+1)
     add('skirt'+str(n),raw.crop((0,start,raw.width,end)),[0,start,raw.width,end])
   elif kind=='leg':
    for side in ['near','far']:
     mirrored=side=='far' and d in ['down','up'];im=raw.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if mirrored else raw
     boot=side+'Boot'
     if boot not in target:add(side,im,mirrored=mirrored)
     else:
      topH=target[side]['uv'][3];bottomH=target[boot]['uv'][3];overlap=round(target[boot]['pivot'][1]*2)
      ratio=(topH-overlap)/(topH+bottomH-overlap);cut=int(raw.height*ratio);pad=max(2,round(raw.height*overlap/(topH+bottomH-overlap)))
      assert 0<cut<cut+pad<raw.height
      add(side,im.crop((0,0,raw.width,cut+pad)),[0,0,raw.width,cut+pad],mirrored)
      add(boot,im.crop((0,cut,raw.width,raw.height)),[0,cut,raw.width,raw.height],mirrored)
 atlas=atlas.crop((0,0,atlas.width,py+rh+4));atlas.save(dest/f'{stem}.png')
 indexes.append(index);candidates.extend(proof.values())
(dest/'candidate-index.json').write_text(json.dumps(indexes,ensure_ascii=False,separators=(',',':')))
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='six independent candidate groups; preview-only native Roland male rig, no formal production registration',snapshot={'indexSha256':sha(snap),'role':'roland','body':'male','slotReferenceSha256':hashlib.sha256(json.dumps(ref['slots'],sort_keys=True,separators=(',',':')).encode()).hexdigest()},candidates=candidates,items=items),ensure_ascii=False,indent=2)+'\n')
print('50 actual independent sources, six native wardrobe groups, private preview atlases created')
