"""Original clothing/previous verified atomic reuse. Produce current native importAtoms format."""
from pathlib import Path
from PIL import Image,ImageOps
from scipy import ndimage
import numpy as np,hashlib,json,sys
r=Path(__file__).parent;ref=Path(sys.argv[1]);dest=Path(sys.argv[2]);dest.mkdir(parents=True,exist_ok=True)
dirs=['down','se','right','ne','up'];common=json.loads((ref/'common.json').read_text());sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
atlas=Image.new('RGBA',(4096,4096));x=y=4;rh=0;items=[];entries=[];bindings=[];seen={}
def fitted(im,wh):return im.resize(tuple(max(1,round(v))for v in wh),Image.Resampling.LANCZOS)
def extract(file,rows):
 p=r/'source'/file;img=Image.open(p).convert('RGBA');a=np.array(img);lab,_=ndimage.label(a[:,:,3]>128,np.ones((3,3)));cnt=np.bincount(lab.ravel());cnt[0]=0
 pieces=[]
 for i in np.where(cnt>1200)[0]:
  yy,xx=np.where(lab==i);pieces.append(((int(xx.min()),int(yy.min()),int(xx.max()+1),int(yy.max()+1)),i))
 assert len(pieces)==rows*5
 pieces.sort(key=lambda z:(z[0][1]+z[0][3])/2);all=[]
 for row in range(rows):
  cur=[]
  for (bx,by,BX,BY),i in sorted(pieces[row*5:row*5+5],key=lambda z:z[0][0]):
   aa,bb,x1,y1=max(0,bx-2),max(0,by-2),min(a.shape[1],BX+2),min(a.shape[0],BY+2)
   cut=a[bb:y1,aa:x1].copy();inside=ndimage.binary_dilation(lab[bb:y1,aa:x1]==i,iterations=1)
   cut[:,:,3]=np.where(inside,cut[:,:,3],0);cut[cut[:,:,3]<24]=0;cut[cut[:,:,3]==0,:3]=0;im=Image.fromarray(cut);rect=im.getbbox();im=im.crop(rect);cur.append((im,[aa+rect[0],bb+rect[1],aa+rect[2],bb+rect[3]],file))
  all.append(cur)
 return all
def raw(obj,name,flip=False):
 im,rect,file=obj
 if flip:im=ImageOps.mirror(im)
 p=r/'atoms'/(name+'-raw.png');im.save(p)
 k=min(80,max(im.size)//4);w,h=[max(1,int(z*k/max(im.size)))for z in im.size];assert 4*w<=im.width and 4*h<=im.height
 for d in [1,4]:fitted(im,(w*d,h*d)).save(r/'atoms'/f'{name}-{d}x.png')
 items.append(dict(id=name,source='source/'+file,sourceSha256=sha(r/'source'/file),sourceRect=rect,raw=str(p.relative_to(r)),rawSize=list(im.size),logicalSize=[w,h],orientationCorrected=flip,art1x='atoms/'+name+'-1x.png',art4x='atoms/'+name+'-4x.png'))
 return im
def put(img,box,mode,**kw):
 global x,y,rh
 key=hashlib.sha256(img.tobytes()+str(img.size).encode()).hexdigest()
 if key not in seen:
  if x+img.width+4>atlas.width:x=4;y+=rh+4;rh=0
  assert y+img.height+4<4096
  atlas.paste(img,(x,y));uv=[x,y,img.width,img.height];x+=img.width+4;rh=max(rh,img.height);seen[key]=uv
  img.save(r/'bound'/(key[:24]+'.png'))
 return dict(uv=seen[key],box=[round(z,3)for z in box],mode=mode,**kw)
def entry(slot,id,name,views,sourceKind,new,refs=None):
 entries.append(dict(slot=slot,id=id,name=name,views=views))
 for d,bones in views.items():
  for bone,p in bones.items():
   a,b,w,h=p['uv'];im=atlas.crop((a,b,a+w,b+h));key=hashlib.sha256(im.tobytes()+str(im.size).encode()).hexdigest();file=r/'bound'/(key[:24]+'.png');assert file.exists()
   bindings.append(dict(slot=slot,id=id,direction=d,bone=bone,texture=str(file.relative_to(r)),sha256=sha(file),localUv=[0,0,w,h],box=p['box'],mode=p['mode'],**{k:v for k,v in p.items()if k not in ['uv','box','mode']}))
 info=dict(slot=slot,id=id,name=name,sourceKind=sourceKind,new=new)
 if refs:info['reference']=refs
 return info
src={'rena':extract('rena.png',4),'tiya':extract('tiya.png',3)}
candidates=[];recipes={}
for actor,label,key in [('river_netmender','芮娜·潮织工作装','rena'),('lake_watcher','缇雅·雾蓝湖畔衣','tiya')]:
 source=src[key];coat={};skirt={};shoes={}
 for i,d in enumerate(dirs):
  base=common['views'][d];c0=base['coat']['guild'];s0=base['skirt']['guild']['skirt'];b0=base['shoes']['guild']
  torso=raw(source[0][i],key+'-torso-'+d);sleeve=raw(source[1][i],key+'-sleeve-'+d);lower=raw(source[2][i],key+'-skirt-'+d)
  # Preserve waist sash but constrain excessive taper with same native neck origin.
  box=c0['body']['box'].copy();scale=1.16 if key=='tiya' else 1.02;w=box[2]*scale;box=[box[0]+(box[2]-w)/2,box[1],w,box[3]]
  coat[d]={'body':put(torso,box,c0['body']['mode'],hideBelow=c0['body']['hideBelow'])}
  for bone in ['nearArm','farArm']:
   vb=c0[bone];box=vb['box'].copy();coat[d][bone]=put(sleeve,box,vb['mode'])
  sb=s0['box'].copy();sb[3]=256 if key=='rena' else 285;skirt[d]={'skirt':put(lower,sb,'replace')}
  if key=='rena':
   shoe=raw(source[3][i],key+'-boot-'+d,d in ['se','right','ne'])
   shoes[d]={}
   for bone,p in b0.items():
    xx,yy,ww,hh=p['box'];ratio=shoe.width/shoe.height
    w=min(ww*1.13,ratio*153);h=w/ratio;floor=yy+hh;top=floor-h
    shoes[d][bone]=put(shoe,[xx+(ww-w)/2,top,w,h],'boot',hideBelow=top+8)
 coatid='dot-'+key+'-coat';skirtid='dot-'+key+'-skirt';shoeid='dot-rena-shoes'
 candidates.append(entry('coat',coatid,label+'上衣',coat,'original',True))
 candidates.append(entry('skirt',skirtid,label+'裙/围裙',skirt,'original',True))
 if key=='rena':candidates.append(entry('shoes',shoeid,'潮织防水绳结靴',shoes,'original',True))
 recipes[actor]={'coat':coatid,'skirt':skirtid,'shoes':shoeid}
# Existing Phase 1 pieces: original artwork and bounds are reused. Their upper/base
# female format is compatible; boots re-anchor soles to latest common guild reference.
for batch,id in [('A-ranger-healer-wardrobe-atoms','moon-blouse'),('A-ranger-healer-wardrobe-atoms','moon-skirt'),('A-headwear-footwear-atoms','moon-boots'),('A-male-headwear-v2','starfall-mage')]:
 prev=r.parent/batch;doc=json.loads((prev/'asset-manifest.json').read_text());c=next(c for c in doc['candidates']if c['id']==id);slot=c['slot'];views={}
 for d,bones in c['views'].items():
  views[d]={}
  for bone,p in bones.items():
   img=Image.open(prev/p['texture']).convert('RGBA');box=p['box'];mode=p.get('mode','replace');extra={}
   if slot=='shoes':
    refbox=common['views'][d]['shoes']['guild'][bone]['box'];xx,yy,ww,hh=refbox;w=min(ww,hh*img.width/img.height);h=w*img.height/img.width;top=yy+hh-h;box=[xx+(ww-w)/2,top,w,h];extra['hideBelow']=top+8
   elif 'hideBelow' in p:extra['hideBelow']=p['hideBelow']
   views[d][bone]=put(img,box,mode,**extra)
 new_id='dot-reuse-'+id;e=entry(slot,new_id,c['name'],views,'prior-accepted',False,'../'+batch+'/asset-manifest.json#'+id);candidates.append(e);recipes.setdefault('luna',{})[slot]=new_id
atlas=atlas.crop((0,0,4096,y+rh+4));atlas.save(dest/'dot-lakeside.png')
(dest/'dot-lakeside.json').write_text(json.dumps(entries,ensure_ascii=False,indent=2)+'\n')
(r/'bindings.json').write_text(json.dumps(dict(scope='native page import contract; placement independent of body and cast registration',bindings=bindings),ensure_ascii=False,indent=2)+'\n')
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='candidate source native page plus isolated recipes only',referenceSha256=sha(ref/'common.json'),candidates=candidates,recipes=recipes,items=items),ensure_ascii=False,indent=2)+'\n')
print('source page',atlas.size,'entries',len(entries),'new',sum(c['new']for c in candidates),'crop',len(items),'bindings',len(bindings))
