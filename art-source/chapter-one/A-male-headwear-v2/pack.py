"""Independent male headwear candidates, bind only to actual male base snapshot.
No main-session file changes or full head replacement. Source art remains independent."""
from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np,hashlib,json,sys,math
r=Path(__file__).parent;snap=Path(sys.argv[1]);dest=Path(sys.argv[2]);dest.mkdir(exist_ok=True,parents=True)
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();dirs=['down','se','right','ne','up']
sets=[('starfall-mage','星雨法帽','helm-and-mage',0,'felt and gem'),('ridgeguard-helm','山脊卫兵轻盔','helm-and-mage',1,'silver steel and bronze'),('wayfarer-turban','沙行旅巾','turban-and-goggles',0,'layered linen'),('artificer-goggles','工匠护目镜','turban-and-goggles',1,'copper, leather and glass')]
male=json.loads((snap/'male-base.json').read_text());female=json.loads((snap/'female-base.json').read_text());packs=json.loads((snap/'town-kit.json').read_text());atlas=Image.open(snap/'town-kit.webp').convert('RGBA');assert male['body']=='male' and 'names' in packs
aw=max(atlas.width,2048);new=Image.new('RGBA',(aw,atlas.height+1000));new.paste(atlas,(0,0));tx=4;ty=atlas.height+4;rowH=0
def components(file):
 p=r/'source'/f'{file}.png';im=Image.open(p).convert('RGBA');a=np.array(im);L,_=ndimage.label(a[:,:,3]>=100,structure=np.ones((3,3)));cnt=np.bincount(L.ravel());cnt[0]=0;ids=np.argsort(cnt)[-10:]
 assert min(cnt[ids])>1000
 objects=[]
 for j in ids:
  y,x=np.where(L==j);objects.append((int(x.min()),int(y.min()),int(x.max()+1),int(y.max()+1),int(j)))
 objects.sort(key=lambda a:(a[1]+a[3])/2);rows=[sorted(objects[:5],key=lambda a:(a[0]+a[2])/2),sorted(objects[5:],key=lambda a:(a[0]+a[2])/2)]
 return p,a,L,rows
sources={x:components(x) for x in ['helm-and-mage','turban-and-goggles']}
items=[];candidates={}
# Candidate box anchors initially based on the actual male shared-hat mapping and
# actual male head layer, not copied female body or full head source.
for stem,label,file,row,mat in sets:
 p,a,L,rows=sources[file];packs['names'].setdefault('hat',{})[stem]=label;proof={}
 for i,d in enumerate(dirs):
  bx,by,BX,BY,j=rows[row][i]
  x=max(0,bx-6);y=max(0,by-5);X=min(a.shape[1],BX+6);Y=min(a.shape[0],BY+5)
  cut=a[y:Y,x:X].copy();keep=ndimage.binary_dilation(L[y:Y,x:X]==j,iterations=3);cut[:,:,3]=np.where(keep,cut[:,:,3],0);cut[cut[:,:,3]<10]=0;cut[cut[:,:,3]==0,:3]=0
  image=Image.fromarray(cut);bb=image.getbbox();raw=image.crop(bb);name=stem+'-'+d
  raw.save(r/f'atoms/{name}-raw.png');logical=min(80,max(raw.size)//4);lw,lh=[max(1,int(z*logical/max(raw.size))) for z in raw.size]
  assert lw*4<=raw.width and lh*4<=raw.height
  for den in [1,4]:raw.resize((lw*den,lh*den),Image.Resampling.LANCZOS).save(r/f'atoms/{name}-{den}x.png')
  # Original male standing head (native layer) and actually shared Guild hat reference.
  view=packs['views'][d];base=next(z for z in male['views'][d]['layers'] if z['id']=='head');fbox=female['views'][d]['items']['hat']['guild']['head']['box'];ref=[fbox[k]*[1.16,1.15,1.16,1.15][k] for k in range(4)]
  mid=ref[0]+ref[2]/2;bottom=ref[1]+ref[3];ratio=raw.width/raw.height
  if stem=='starfall-mage':w=500;h=min(300,w/ratio);bottom+=8
  elif stem=='ridgeguard-helm':w=432;h=min(385,w/ratio);bottom=-77 if d in ['down','se','ne','up'] else -90
  elif stem=='wayfarer-turban':w=415;h=min(280,w/ratio);bottom+=2
  else:w=405;h=min(155,w/ratio);bottom=-185 if d in ['down','se','right'] else -177
  box=[round(mid-w/2),round(bottom-h),round(w),round(h)]
  ov=r/'source'/'fit-overrides.json'
  if ov.exists():
   changes=json.loads(ov.read_text());box=changes.get(stem,{}).get(d,box)
  if tx+raw.width+4>aw:tx=4;ty+=rowH+4;rowH=0
  if ty+raw.height+4>new.height:
   bigger=Image.new('RGBA',(aw,ty+raw.height+1000));bigger.paste(new,(0,0));new=bigger
  new.paste(raw,(tx,ty));uv=[tx,ty,raw.width,raw.height];tx+=raw.width+4;rowH=max(rowH,raw.height)
  commonBox=[round(v/1.16,4) for v in box]
  view.setdefault('hat',{})[stem]={'head':dict(uv=uv,box=commonBox,mode='over')}
  proof[d]={'head':dict(texture=f'atoms/{name}-raw.png',box=commonBox,expectedMaleBox=box,mode='over',referenceBox=ref,actualHeadUv=base['uv'],actualHeadPivot=base['pivot'])}
  items.append(dict(id=name,set=stem,view=d,slot='hat',source=f'source/{file}.png',sourceSha256=sha(p),sourceRect=[x+bb[0],y+bb[1],x+bb[2],y+bb[3]],sourceSize=list(raw.size),logicalSize=[lw,lh],raw=f'atoms/{name}-raw.png',art1x=f'atoms/{name}-1x.png',art4x=f'atoms/{name}-4x.png'))
 candidates[stem]=dict(id=stem,name=label,slot='hat',body='common',validatedBodies=['male','female'],material=mat,views=proof,mirror={'left':'right','sw':'se','nw':'ne'})
new=new.crop((0,0,aw,ty+rowH+4));new.save(dest/'town-kit.png')
(dest/'town-kit.json').write_text(json.dumps(packs,separators=(',',':')))
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='independent male hat overlay candidates against current shared assembly kit, normalized common box with actual male factor; preview augmentation only, no main edits and no formal registration',snapshot={p.name:sha(p)for p in snap.iterdir() if p.is_file()},candidates=list(candidates.values()),items=items),ensure_ascii=False,indent=2)+'\n')
print('20 true five-view cutouts',new.size)
