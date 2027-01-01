"""Cethiel CC0 fantasy game texture crops for existing cosmetic attachment slots.
Coordinates are image pixels only. Original files retained; no generated art, no real objects."""
from pathlib import Path
from PIL import Image
import numpy as np,hashlib,json,zipfile
from scipy import ndimage
r=Path(__file__).parent
source=Path('/tmp/dot-open-art-20270101')
spec=[
 dict(id='auric-crest',name='辉冠',family='sword',archive='cethiel2.zip',page='swords-set-2',download='Swords%20-%20Set%202.zip',member='Sword_3/34.png',seam=132,grip=150),
 dict(id='crimson-prism',name='绯晶',family='sword',archive='cethiel3.zip',page='swords-set-3',download='Swords%20-%20Set%203.zip',member='Sword_2/76.png',seam=143,grip=161),
 dict(id='amber-tower',name='琥珀塔',family='staff',archive='cethielstaff.zip',page='magic-staffs-set-1',download='Magic%20Staffs%20-%20Set%201.zip',member='Magic Staff 5/1.png',seam=67,grip=145),
 dict(id='solar-crest',name='日冕',family='staff',archive='cethielstaff.zip',page='magic-staffs-set-1',download='Magic%20Staffs%20-%20Set%201.zip',member='Magic Staff 6/1.png',seam=76,grip=151)
]
def sha(b): return hashlib.sha256(b).hexdigest()
def center(a,y):
 row=a[max(0,y-1):y+2,:,3]
 xx=np.nonzero(row>=100)[1];assert len(xx)>0
 return float(np.median(xx)+.5)
def badge(s):
 # Source page license is read from the actual author's OGA listing, not an aggregator.
 return 'creativecommons.org/publicdomain/zero/1.0' in s
items=[]; receipts=[];lookup={}; labels={}
for s in spec:
 id=s['id'];fam=s['family'];orig=r/'source'/f'{id}.png';receipt=r/'source'/f'{id}.json'
 if not orig.exists():
  z=source/s['archive'];p=source/(s['page']+'.html');html=p.read_text()
  assert badge(html) and 'Cethiel' in html
  with zipfile.ZipFile(z) as ar:
   assert ar.testzip() is None;raw=ar.read(s['member'])
  orig.write_bytes(raw)
  receipt.write_text(json.dumps(dict(author='Cethiel',license='CC0-1.0',licenseURL='https://creativecommons.org/publicdomain/zero/1.0/',page='https://opengameart.org/content/'+s['page'],download='https://opengameart.org/sites/default/files/'+s['download'],archiveSha256=sha(z.read_bytes()),member=s['member'],originalSha256=sha(raw),sourcePageSha256=sha(p.read_bytes()),verifiedDate='2027-01-01'),ensure_ascii=False,indent=2)+'\n')
 rec=json.loads(receipt.read_text());assert rec['originalSha256']==sha(orig.read_bytes());receipts.append(rec)
 im=Image.open(orig).convert('RGBA');a=np.array(im); assert (a[:,:,3]==0).mean()>.05
 y=s['seam'];g=s['grip'];sx=center(a,y);gx=center(a,g);print(id,im.size,sx,gx)
 # Upper visual atom includes decorative guard/crown; lower atom includes the grip/shaft.
 # Tiny retained seam overlap preserves alpha coverage without invented detail.
 topRole,lowerRole,topY,socket,hand,base=('blade','hilt',10,34,38,'iron_sword') if fam=='sword' else ('crown','shaft',10,22,40,'star_staff')
 labels[id]=s['name'];lookup[id]={}
 for role,top in [(topRole,True),(lowerRole,False)]:
  scale=y/(socket-topY) if top else (g-y)/(hand-socket)
  assert scale>=4,(id,role,scale)
  mask=a.copy()
  if top:mask[y+4:,:,3]=0
  else:
   mask[:max(0,y-4),:,3]=0
   # Retain only the visual grip/shaft connected to the selected hand region.
   # Tiny disconnected guard-wing ends belong to the other layer and must not float.
   lab,_=ndimage.label(mask[:,:,3]>=32,structure=np.ones((3,3),int))
   ids=lab[max(0,g-2):g+3];vals,cnt=np.unique(ids[ids>0],return_counts=True);assert len(vals)
   keep=ndimage.binary_dilation(lab==vals[np.argmax(cnt)],iterations=1)
   mask[:,:,3]=np.where(keep,mask[:,:,3],0)
  mask[mask[:,:,3]==0,:3]=0;src=Image.fromarray(mask);bb=src.getbbox()
  p=r/'parts'/id;p.mkdir(exist_ok=True);src.crop(bb).save(p/f'{role}-raw.png')
  # Preserve source proportions; directly resample originals at 1x/4x, not fake source highs.
  for d in (1,4):
   m=scale/d;offx=sx-m*32*d;offy=y-m*socket*d
   out=src.transform((64*d,64*d),Image.Transform.AFFINE,(m,0,offx,0,m,offy),Image.Resampling.BICUBIC);bb2=out.getbbox();assert bb2 and min(bb2[0],bb2[1],64*d-bb2[2],64*d-bb2[3])>=0,(id,role,d,bb2)
   out.save(p/f'{role}-{d}x.png');lookup[id][role,d]=out
  items.append(dict(id=id+'-'+role,design=id,name=s['name']+'·'+role,role=role,family=fam,source=f'source/{id}.png',receipt=f'source/{id}.json',sourceSize=list(im.size),sourceCrop=list(bb),sourceSeam=[sx,y],sourceGrip=[gx,g],sourcePixelsPerLogicalPixel=scale,logicalCanvas=[64,64],socket=[32,socket],grip=[32,hand],densities=[1,4],raw=f'parts/{id}/{role}-raw.png',art={str(d):f'parts/{id}/{role}-{d}x.png'for d in [1,4]}))
studio=[];matrix={}
oldSword=r.parent/'A-atomic-sword-ornaments'/'parts'
oldStaff=r.parent/'A-atomic-magic-parts'
for fam,ids,roles,oldTop,oldBottom,oldRoot,base,grip,tip in [
 ('sword',['auric-crest','crimson-prism'],('blade','hilt'),['astral-glass','tidecrest'],['lily-crescent','pearl-moon'],oldSword,'iron_sword',38,28),
 ('staff',['amber-tower','solar-crest'],('crown','shaft'),['pearl-shell','frost-bloom'],['brass-burgundy','nightwood-vines'],oldStaff,'star_staff',40,30)]:
 topIds=ids+oldTop;bottomIds=ids+oldBottom;r0,r1=roles
 for k in oldTop+oldBottom:labels[k]=k
 def get(id,role,d):
  if id in lookup:return lookup[id][role,d].copy()
  f=oldRoot/id/(f'art-{d}x.png'if fam=='sword'else f'{role}-{d}x.png')
  return Image.open(f).convert('RGBA')
 combinations=[]
 for d in [1,4]:
  n=64*d;atlas=Image.new('RGBA',(n*4,n*4));hashes=set()
  for bi,b in enumerate(topIds):
   for hi,h in enumerate(bottomIds):
    top=get(b,r0,d);bottom=get(h,r1,d)
    overlap=int(((np.array(top)[:,:,3]>35)&(np.array(bottom)[:,:,3]>35)).sum())
    assert overlap>0,(fam,b,h,d,'visual seam gap')
    bottom.alpha_composite(top);atlas.alpha_composite(bottom,(hi*n,bi*n))
    hh=sha(bottom.tobytes());assert hh not in hashes;hashes.add(hh)
    combinations.append(dict(top=b,bottom=h,density=d,overlapPixels=overlap,sha=hh))
    if d==4 and bi<2 and hi<2 and fam=='sword':
     key=f'{fam}-{bi}-{hi}';img=r/'factory-art'/f'{key}.png';bottom.save(img)
     cfg=r/'factory-art'/f'{key}.json';cfg.write_text(json.dumps(dict(rect=[0,0,256,256,128,grip*4],density=4,tipLength=tip*4),indent=2)+'\n')
     studio.append(dict(factory='weapon',target='dot-cc0-'+b,base=base,kind='weapon',version=key,name=labels[b]+' × '+labels[h]+' · Cethiel CC0',image=str(img.relative_to(r)),file=str(cfg.relative_to(r))))
  atlas.save(r/f'{fam}-combinations-{d}x.png')
 matrix[fam]=dict(topIds=topIds,bottomIds=bottomIds,combinations=combinations,roleNames=roles,grip=[32,grip],tipLength=tip)
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='8 separate visual atoms from 4 CC0 fantasy artworks; original source preserved; supplemental not replacing original art or gameplay assets',author='Cethiel',license='CC0-1.0',items=items,labels=labels,matrix=matrix,sourceReceipts=receipts,runtimeIntegrated=False),ensure_ascii=False,indent=2)+'\n')
previous=json.loads((r/'studio.json').read_text()) if (r/'studio.json').exists() else []
(r/'studio.json').write_text(json.dumps(studio+[x for x in previous if x.get('kind')=='project'],ensure_ascii=False,indent=2)+'\n')
print('8 independent source-derived visual parts; 32 unique combinations, 8 source-only /16 cross /8 earlier pairs; 1x and 4x direct source sampling')
