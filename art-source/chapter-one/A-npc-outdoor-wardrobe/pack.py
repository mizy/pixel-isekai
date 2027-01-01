"""Pack original occupational garments as isolated candidates; never writes public assets."""
from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np,json,sys,hashlib
root=Path(__file__).parent
snap=Path(sys.argv[1]); dest=Path(sys.argv[2]);dest.mkdir(parents=True,exist_ok=True)
dirs=['down','se','right','ne','up']
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
male=json.loads((snap/'male-base.json').read_text())
base=Image.open(snap/'male-base.webp').convert('RGBA')
kit=json.loads((snap/'town-kit.json').read_text()); cast=json.loads((snap/'cast.json').read_text())
atlas=Image.open(snap/'town-kit.webp').convert('RGBA')
aw=max(atlas.width,4096); out=Image.new('RGBA',(aw,atlas.height+5000));out.paste(atlas,(0,0))
x=4;y=atlas.height+4;rh=0
items=[];candidates=[];selections={}
def pack(img):
 global x,y,rh,out
 if x+img.width+4>aw:x=4;y+=rh+4;rh=0
 if y+img.height+4>out.height:
  tmp=Image.new('RGBA',(aw,out.height+5000));tmp.paste(out,(0,0));out=tmp
 out.paste(img,(x,y));uv=[x,y,img.width,img.height];x+=img.width+4;rh=max(rh,img.height);return uv
def extract(fname,rows):
 p=root/fname; image=Image.open(p).convert('RGBA');a=np.array(image)
 L,_=ndimage.label(a[:,:,3]>128,np.ones((3,3)));c=np.bincount(L.ravel());c[0]=0; ids=np.where(c>1200)[0]
 assert len(ids)==rows*5,(fname,len(ids))
 pieces=[]
 for i in ids:
  yy,xx=np.where(L==i); bbox=(int(xx.min()),int(yy.min()),int(xx.max()+1),int(yy.max()+1));pieces.append((bbox,i))
 pieces.sort(key=lambda z:(z[0][1]+z[0][3])/2)
 result=[]
 for row in range(rows):
  r=sorted(pieces[row*5:row*5+5],key=lambda z:z[0][0])
  imgs=[]
  for (bx,by,BX,BY),i in r:
   a0=max(0,bx-2);b0=max(0,by-2);a1=min(a.shape[1],BX+2);b1=min(a.shape[0],BY+2)
   cut=a[b0:b1,a0:a1].copy();core=L[b0:b1,a0:a1]==i
   near=ndimage.binary_dilation(core,iterations=1)
   cut[:,:,3]=np.where(near,cut[:,:,3],0);cut[cut[:,:,3]<24]=0;cut[cut[:,:,3]==0,:3]=0
   im=Image.fromarray(cut);bb=im.getbbox();im=im.crop(bb);imgs.append((im,[a0+bb[0],b0+bb[1],a0+bb[2],b0+bb[3]],fname))
  result.append(imgs)
 return result
src={k:extract(k,5) for k in ['source/hunter.png','source/farmer.png','../A-male-patrol-scout-equipment/source/duskleaf.png']}
def fitted(im,wh):
 return im.resize(tuple(max(1,round(v)) for v in wh),Image.Resampling.LANCZOS)
def cropart(obj,name,role,cut=None):
 im,rect,f=obj
 if cut:
  im=im.crop(cut);rel=im.getbbox();im=im.crop(rel);ob=[rect[0]+cut[0]+rel[0],rect[1]+cut[1]+rel[1],rect[0]+cut[0]+rel[2],rect[1]+cut[1]+rel[3]]
 else:ob=rect
 name=name.replace('/','-')
 fn=root/'atoms'/f'{name}-raw.png';im.save(fn)
 logical=min(80,max(im.size)//4)
 w,h=[max(1,int(v*logical/max(im.size))) for v in im.size]
 assert 4*w<=im.width and 4*h<=im.height,(name,im.size,w,h)
 for scale in [1,4]: fitted(im,(w*scale,h*scale)).save(root/'atoms'/f'{name}-{scale}x.png')
 row=dict(id=name,role=role,source=f,sourceSha256=sha(root/f),rect=ob,raw=f'atoms/{name}-raw.png',rawSize=list(im.size),logicalSize=[w,h],art1x=f'atoms/{name}-1x.png',art4x=f'atoms/{name}-4x.png')
 items.append(row);return im,row
def bb(d,b):
 l=next(l for l in male['views'][d]['layers'] if l['id']==b);u,v,w,h=l['uv'];a=base.crop((u,v,u+w,v+h));z=a.getbbox();p=l['pivot'];return [z[0]-p[0],z[1]-p[1],z[2]-z[0],z[3]-z[1]]
def rect(im,box,mode='replace',**kw):
 return dict(uv=pack(im),box=[round(v,2) for v in box],mode=mode,**kw)
def mid(box):return box[0]+box[2]/2
def uppercrop(obj,split,side):
 im=obj[0];w,h=im.size
 if split:
  # Preserve true view; the opposite half comes from the other drawn leg, not a fabricated view.
  m=w//2;return (0,0,m+3,h) if side=='left' else (m-3,0,w,h)
 return None
def shintex(b,w,visible,full):
 # Use the authored knee-to-cuff textile at its intended visible length.
 # Extra lower fabric remains under the separate shoe and permits shorter shoes.
 im=Image.new('RGBA',(w,full));top=fitted(b,(w,visible));im.alpha_composite(top,(0,0))
 if full>visible:
  tail=b.crop((0,max(0,b.height//2),b.width,b.height))
  im.alpha_composite(fitted(tail,(w,full-visible+3)),(0,max(0,visible-3)))
 # Round the knee connection, removing only alpha from the original textile.
 # The original light and fabric detail remain intact.
 a=np.array(im);xx=np.linspace(-1,1,w)
 for y in range(min(18,visible//4)):
  m=(np.abs(xx) <= .68+.32*y/max(1,min(18,visible//4)-1))
  a[y,:,3]=np.where(m,a[y,:,3],0)
 a[a[:,:,3]==0,:3]=0
 return Image.fromarray(a)
def combine(a,b,width,upper_h,lower_h,frac):
 w=int(width);sw=int(w*.76);upper=fitted(a,(w,upper_h+12));lower=shintex(b,sw,int(lower_h*frac)+15,lower_h+18)
 im=Image.new('RGBA',(w,int(upper_h+lower_h)));im.alpha_composite(lower,((w-sw)//2,int(upper_h)-14));im.alpha_composite(upper,(0,0));return im
# Genuine new hunter & farmer; Finn reuses the approved dark leather scout source.
for actor,label,file,kind in [
 ('ranger','芬·暮叶巡林装','../A-male-patrol-scout-equipment/source/duskleaf.png','scout-reuse'),
 ('forest_hunter','洛奎·苔纹猎装','source/hunter.png','hunter'),
 ('farmer','赫克·丰土工作装','source/farmer.png','farmer')]:
 cloth=src[file];ids={s:f'dot-{actor}-{s}' for s in ['coat','skirt','socks','shoes']}
 roles={'coat':label+'上衣','skirt':label+'腰衣','socks':label+'裤装','shoes':label+'鞋靴'}
 for slot,id in ids.items():kit['names'].setdefault(slot,{})[id]=roles[slot]
 proof={}
 for i,d in enumerate(dirs):
  v=kit['views'][d]; proof[d]={};b0=bb(d,'body')
  torso,row=cropart(cloth[0][i],f'{actor}-{d}-torso','upper torso')
  sleeve,sr=cropart(cloth[1][i],f'{actor}-{d}-sleeve','independent sleeve')
  if kind=='farmer':
   # Source top includes a small apron; the separate sash owns the waist.
   torso=torso.crop((0,0,torso.width,int(torso.height*.70)));apron,ar=cropart(cloth[2][i],f'{actor}-{d}-sash','independent utility sash')
  else:
   glove,gr=cropart(cloth[2][i],f'{actor}-{d}-glove','independent gauntlet sleeve and glove')
   apron,ar=cropart(cloth[3][i],f'{actor}-{d}-waist','independent utility waist panel')
  w=b0[2]*(1.04 if d=='right' else 1.13); h=238 if kind=='farmer' else 252
  c={'body':rect(torso,[mid(b0)-w/2,-4,w,h],'coat',hideBelow=14)}
  for bone in ['farArm','nearArm']:
   b=bb(d,bone);w=b[2]*1.10;h=b[3]*.97;c[bone]=rect(sleeve,[mid(b)-w/2,b[1],w,h],'over')
  if kind!='farmer':
   for bone in ['farHand','nearHand']:
    b=bb(d,bone);w=b[2]*1.05;c[bone]=rect(glove,[mid(b)-w/2,b[1],w,b[3]],'replace')
  w=160 if d=='right' else 204;h=90 if kind=='farmer' else 115
  skirt={'skirt':rect(apron,[0,0,w,h])}
  socks={};shoes={}
  if kind=='farmer':
   upperObj=cloth[3][i];lo=cloth[4][i];loim=lo[0]
   # High calf boot begins close to knee. Real lower cloth is a derivative of the
   # bottom of the separate upper trouser, not an invented new art group.
   top=upperObj[0]; start=int(top.height*.54)
   shin,_=cropart(upperObj,f'{actor}-{d}-shin-cloth','lower textile derivative',(0,start,top.width,top.height))
   shoe,_=cropart(lo,f'{actor}-{d}-shoe','separated calf workboot')
   fraction=.14
  else:
   full=cloth[4][i];im=full[0];sep=int(im.height*.73);knee=int(im.height*.53)
   upperObj=full
   shin,_=cropart(full,f'{actor}-{d}-shin-cloth','original lower textile',(0,int(im.height*.43),im.width,sep+3))
   shoe,_=cropart(full,f'{actor}-{d}-shoe','separated leather boot',(0,sep-3,im.width,im.height))
   fraction=.38
  for bone in ['near','far']:
   if kind=='farmer':
    side='left' if bone=='near' else 'right'
    cut=uppercrop(upperObj,d in ['down','up'],side)
   else:
    cut=(0,0,upperObj[0].width,knee)
   upper,ur=cropart(upperObj,f'{actor}-{d}-{bone}-thigh','original upper textile',cut)
   b=bb(d,bone);w=b[2]*1.03;center=mid(b)
   if d in ['down','up']:
    cuff=166+round(184*fraction);merged=combine(upper,shin,round(w),194,184,fraction)
    socks[bone]=rect(merged,[center-w/2,-28,w,378])
    sw=w*.96;shoes[bone]=rect(shoe,[center-sw/2,cuff-4,sw,350-cuff+4],'boot',hideBelow=cuff-1)
   else:
    socks[bone]=rect(upper,[center-w/2,-28,w,216])
    boot=bone+'Boot';b2=bb(d,boot);wc=b2[2]*.72;bc=mid(b2);cuff=-15+round(210*fraction)
    socks[boot]=rect(shintex(shin,round(wc),cuff+33,228),[bc-wc/2,-33,wc,228])
    sw=b2[2]*.98;shoes[boot]=rect(shoe,[bc-sw/2,cuff-4,sw,195-cuff+4],'boot',hideBelow=cuff-1)
  for slot,parts in [('coat',c),('skirt',skirt),('socks',socks),('shoes',shoes)]:
   v.setdefault(slot,{})[ids[slot]]=parts;proof[d][slot]=parts
 selections[actor]=ids;cast[actor]['slots'].update(ids)
 candidates.append(dict(actor=actor,body=cast[actor]['body'],slots=ids,views=proof,countsAsNew=[] if kind=='scout-reuse' else ['coat','skirt','socks','shoes'],sourceKind=kind,mirror={'left':'right','nw':'ne','sw':'se'}))
# Tom's common town shirt remains; reuse the exact accepted Pip lower items.
# Only native test atlas is extended. The actual bound sources remain in the preceding batch.
prior=root.parent/'A-npc-occupational-gear'
old=json.loads((prior/'bindings.json').read_text());tom={}
for p in old['bindings']:
 if p['actor']!='pip' or p['slot'] not in ['skirt','socks','shoes']:continue
 slot=p['slot'];id=p['id'];dir=p['direction'];bone=p['bone'];im=Image.open(prior/p['texture']).convert('RGBA')
 assert sha(prior/p['texture'])==p['sha256']
 kit['names'].setdefault(slot,{})[id]={'skirt':'酒客腰衣（同料派生）','socks':'酒客布裤','shoes':'酒客便鞋'}[slot]
 kit['views'][dir].setdefault(slot,{}).setdefault(id,{})[bone]=rect(im,p['box'],p['mode'],**{k:v for k,v in p.items() if k=='hideBelow'})
 tom[slot]=id
cast['tom']['slots'].update(tom); selections['tom']=tom
candidates.append(dict(actor='tom',body='male',slots=tom,views={},countsAsNew=[],sourceKind='reuse previous Pip binding; existing shirt/hat preserved',existingBindings='../A-npc-occupational-gear/bindings.json'))
out=out.crop((0,0,aw,y+rh+4));out.save(dest/'town-kit.png')
(dest/'town-kit.json').write_text(json.dumps(kit,separators=(',',':')))
(dest/'cast.json').write_text(json.dumps(cast,separators=(',',':')))
(root/'asset-manifest.json').write_text(json.dumps(dict(scope='isolated current shared kit candidates; Finn previous source re-fit/derived, Tom reuses prior Pip exact bound pieces',snapshot={p.name:sha(p)for p in snap.iterdir() if p.is_file()},candidates=candidates,items=items),ensure_ascii=False,indent=2)+'\n')
print('Atlas',out.size,'independent crop pieces',len(items),'new groups',sum(len(c['countsAsNew'])for c in candidates))
