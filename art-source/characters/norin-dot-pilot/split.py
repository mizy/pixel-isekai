"""Candidate five-view original-pixel ownership + AI-only hidden fills.
No output is a formal character registration. All coordinates are explicitly
traced on this actual source; every visible original pixel has one owner.
"""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
from scipy import ndimage
import numpy as np, json, hashlib
r=Path(__file__).parent;cfg=json.loads((r/'landmarks.json').read_text());sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();W,H=320,800
dirs=cfg['directions'];IDs=['leg-far-lower','leg-far-upper','leg-near-lower','leg-near-upper','boot-far','boot-near','torso','pouch','arm-far-upper','arm-far-lower','hand-far','arm-near-upper','arm-near-lower','hand-near','face','hair','hat']
index={k:i+1 for i,k in enumerate(IDs)};palette=np.array([[0,0,0],[78,99,174],[94,119,215],[102,153,205],[77,184,222],[119,79,155],[163,101,172],[53,151,113],[183,121,58],[190,118,69],[221,153,76],[234,201,131],[150,101,183],[190,133,217],[232,189,127],[246,189,155],[113,68,40],[34,142,139]],dtype=np.uint8)
original=Image.open(r/'source/original-five.png').convert('RGBA')
head=np.array(Image.open(r/'source/head-completion-five.png').convert('RGBA'))
body=Image.open(r/'source/body-completion-five.png').convert('RGBA')
def normalized(a):
 a=np.array(a).copy()
 labels,n=ndimage.label(a[:,:,3]>=128);counts=np.bincount(labels.ravel());counts[0]=0
 core=labels==counts.argmax();support=ndimage.binary_dilation(core,iterations=2)
 a[~support]=0;a[:,:,3][a[:,:,3]>=246]=255;a[a[:,:,3]<8]=0
 return a
def full(img,center):return normalized(img.crop((center-160,0,center+160,H)))
def poly(pts,top=False):
 m=Image.new('1',(W,H));d=ImageDraw.Draw(m)
 if pts:
  if top:pts=[(0,pts[0][1]),*pts,(W,pts[-1][1]),(W,0),(0,0)]
  d.polygon(pts,fill=1)
 return np.array(m,dtype=bool)
Y,X=np.mgrid[:H,:W]
# Isolate the ten real AI head-reference components; transparent noise cannot
# become part of the character. Map to the original head local coordinates.
labs,n=ndimage.label(head[:,:,3]>=128);cnt=np.bincount(labs.ravel());cnt[0]=0
components=[]
for i in cnt.argsort()[-10:]:
 ys,xs=np.where(labs==i);components.append((float(ys.mean()),float(xs.mean()),int(i),(int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1))))
components.sort();hairrefs=sorted(components[:5],key=lambda q:q[1]);facerefs=sorted(components[5:],key=lambda q:q[1])
def align_head(ref,kind,i):
 _,_,num,box=ref;a=head.copy();m=ndimage.binary_dilation(labs==num,iterations=2);a[~m]=0;b=Image.fromarray(a).crop(box)
 # Face/bare head geometry uses original chin/neck and same direction;
 # scale is constrained to the head crop, not pasted over visible source.
 if kind=='hair':h=[147,147,149,151,151][i];xc=[160,159,152,157,161][i]
 else:h=[112,115,117,117,116][i];xc=[160,173,177,166,160][i]
 w=round(b.width*h/b.height*([1.16,1.12,1.04,1.09,1.15][i] if kind=='face' else 1));b=b.resize((w,h),Image.Resampling.LANCZOS)
 c=Image.new('RGBA',(W,H));c.alpha_composite(b,(round(xc-w/2),cfg['headBottom'][i]+3-h));return np.array(c)
def composite(layers, omit=()):
 c=Image.new('RGBA',(W,H))
 for name in IDs:
  if name not in omit:c.alpha_composite(Image.fromarray(layers[name]))
 return np.array(c)
def putfill(layers,owner,dest,src,mask,fillid,provenance):
 # ONLY hidden pixels behind an opaque later owner. Never write across a
 # visible source boundary, and never overwrite the part's source pixels.
 dst=index[dest];a=layers[dest];mask=mask&(owner>dst)&(src[:,:,3]>=128)&(a[:,:,3]==0)
 # Source matte alpha may vary; covered pixels are not visible in full assembly.
 a[mask]=src[mask];fillid[mask]=provenance
 return int(mask.sum())
def bbox(a):
 y,x=np.where(a[:,:,3]>0)
 return None if not len(x) else [int(x.min()),int(y.min()),int(x.max()+1),int(y.max()+1)]
def paste(image,a,x,y):image.alpha_composite(Image.fromarray(a),(x,y))
def formatcolor(mask):return Image.fromarray(mask.astype(np.uint8))
manifest={};quality=[];preview={k:[] for k in ['source','rebuilt','owner','barehead','hatless','without-pouch','fills','without-arms','without-boots']};allparts={}
for i,direction in enumerate(dirs):
 src=full(original,cfg['centers'][i]);raw=np.array(original.crop((cfg['centers'][i]-160,0,cfg['centers'][i]+160,H)))
 visible=src[:,:,3]>0;core=src[:,:,3]>=128
 owner=np.zeros((H,W),np.uint8);owner[visible]=index['torso']
 # Assign source visible ownership bottom-to-top and use actual nearest/farther
 # projection semantics. For front/back, use screen left as far convention.
 # The profile near arm is the only visible arm, not a fabricated second arm.
 divs=[[(350,160),(670,160)],[(350,176),(470,171),(530,162),(600,156),(670,155)],[(350,191),(430,188),(500,179),(550,169),(600,162),(670,154)],[(350,158),(480,156),(540,154),(670,153)],[(350,161),(670,161)]][i]
 split=np.interp(Y,[q[0] for q in divs],[q[1] for q in divs]);pants=visible&~poly(cfg['torsoBottom'][i],True)&(Y>315)
 side0=X<split;side1=~side0
 for j,side in enumerate([side0,side1]):
  near=(j==0 and i in (1,2)) or (j==1 and i in (0,3,4));suffix='near' if near else 'far'
  owner[pants&side&(Y<cfg['kneeY'][i][j])]=index['leg-'+suffix+'-upper'];owner[pants&side&(Y>=cfg['kneeY'][i][j])]=index['leg-'+suffix+'-lower'];owner[visible&side&(Y>=cfg['bootStart'][i][j])]=index['boot-'+suffix]
 # Curved shoe overlap seams traced from the actual original, rather than
 # slicing a toe in half at the leg centerline.
 bd=[[(660,160),(780,160)],[(660,155),(700,155),(724,163),(742,178),(780,178)],[(660,155),(700,157),(720,168),(738,202),(750,218),(780,227)],[(660,147),(700,147),(724,147),(748,148),(780,148)],[(660,161),(780,161)]][i]
 bs=np.interp(Y,[q[0] for q in bd],[q[1] for q in bd]);owner[visible&(Y>=min(cfg['bootStart'][i]))&(X<bs)]=index['boot-near' if i in (1,2) else 'boot-far'];owner[visible&(Y>=min(cfg['bootStart'][i]))&(X>=bs)]=index['boot-far' if i in (1,2) else 'boot-near']
 pouch0=poly(cfg['pouch'][i]);R,G,B=[src[:,:,j].astype(int) for j in range(3)]
 leather=(R>G+10)&(G>B+4)&(R<212);roll=(Y<357)&(R>=150)&(G>=.60*R)&(B>=.35*R)
 pouch=ndimage.binary_fill_holes(ndimage.binary_closing((leather|roll)&pouch0&visible,iterations=2))
 pouch=ndimage.binary_dilation(pouch,iterations=1)&pouch0
 owner[visible&pouch]=index['pouch']
 for j,pts in enumerate([cfg['armLeft'][i],cfg['armRight'][i]]):
  a=poly(pts)&visible;near=(j==0 and i in (1,2)) or (j==1 and i in (0,3,4));suffix='near' if near else 'far'
  owner[a&(Y<cfg['elbowY'][i][j])]=index['arm-'+suffix+'-upper'];owner[a&(Y>=cfg['elbowY'][i][j])&(Y<cfg['handStart'][i][j])]=index['arm-'+suffix+'-lower']
  # Skin-supported hand silhouette, including local dark outline, excludes
  # adjacent trousers caught by the loose original arm polygon.
  hand=a&(Y>=cfg['handStart'][i][j])&(R>=148)&(G>=.56*R)&(B>=.32*R)&(R>G)
  hand=ndimage.binary_fill_holes(ndimage.binary_closing(hand,iterations=1))
  hand=ndimage.binary_dilation(hand,iterations=2)&a&(Y>=cfg['handStart'][i][j]);hl,_=ndimage.label(hand);hc=np.bincount(hl.ravel());hc[0]=0;hand=hand&(hl==hc.argmax())
  owner[hand]=index['hand-'+suffix]

 if i==2:owner[visible&pouch&(X<137)&(Y>=329)&(Y<426)]=index['pouch']
 hm=visible&(Y<cfg['headBottom'][i]);owner[hm]=index['hair']
 # Source face skin connected support; close holes for eyes/mouth (dark pixels
 # remain original), rather than treating a whole hand-drawn polygon as skin.
 R,G,B=[src[:,:,j].astype(int) for j in range(3)]
 faceRegion=ndimage.binary_dilation(poly(cfg['face'][i]),iterations=7)&(Y>77)&(Y<cfg['headBottom'][i]+8)
 skin=faceRegion&visible&(R>=190)&(G>=125)&(B>=85)&(G>=.60*R)&(B>=.40*R)&(R>G)
 skin=ndimage.binary_closing(skin,iterations=2);skin=ndimage.binary_fill_holes(skin)
 skinlabels,_=ndimage.label(skin);counts=np.bincount(skinlabels.ravel());counts[0]=0;keep=counts[skinlabels]>=12;skin=skin&keep
 # Keep original dark eyebrows/eyes/mouth through explicitly traced local feature
 # windows; do not grant every hair-adjacent shadow to the bare head.
 features=[
  [[121,99,151,123],[167,99,202,123],[149,118,172,139],[145,134,182,150]],
  [[152,98,181,124],[198,98,221,120],[181,115,214,151]],
  [[192,98,217,125],[204,118,231,150],[143,108,169,136]],
  [[199,110,221,148],[185,105,203,135]],[]][i]
 feature=np.zeros((H,W),bool)
 for x0,y0,x1,y1 in features:feature|=(X>=x0)&(X<x1)&(Y>=y0)&(Y<y1)
 # Actual low-light jaw/neck skin must remain; above eye level only core skin.
 shade=faceRegion&visible&(R>=140)&(G>=82)&(B>=50)&(G>=.54*R)&(Y>=116)
 facial=(skin|shade|(feature&ndimage.binary_dilation(skin,iterations=8))|(ndimage.binary_dilation(skin,iterations=1)&(Y>=123)))&faceRegion&visible
 owner[facial]=index['face']
 # The teal beret is a distinct actual material; include its gold compass
 # and edge darks based on connected observed pixels, not an arbitrary cut.
 teal=visible&(Y<108)&(G>=R+3)&(B>=R-3)&(G>=35)
 pc=[(132,43),(145,43),(160,44),(194,46),None][i]
 if pc:
  cx,cy=pc;pin=((X-cx)/20)**2+((Y-cy)/22)**2<=1
 else:pin=np.zeros((H,W),bool)
 hat=ndimage.binary_fill_holes(ndimage.binary_dilation(teal,iterations=3)|pin|(poly(cfg['hatBottom'][i],True)&ndimage.binary_dilation(teal,iterations=5)&(R<90)))
 owner[hat&visible&(Y<112)]=index['hat']
 # Background can never acquire an owner.
 owner[~visible]=0;assert np.all(owner[visible]>0)
 # Reassign tiny detached source islands to the nearest semantic neighbor;
 # the original pixel is never deleted or repainted.
 for name,no in index.items():
  lm,_=ndimage.label(owner==no);co=np.bincount(lm.ravel());co[0]=0
  tiny=(owner==no)&(co[lm]<15);valid=(owner>0)&(owner!=no)
  if tiny.any() and valid.any():
   dis,ni=ndimage.distance_transform_edt(~valid,return_indices=True)
   pick=tiny&(dis<=4);owner[pick]=owner[ni[0][pick],ni[1][pick]]

 layers={k:np.where((owner==n)[:,:,None],src,0).astype(np.uint8) for k,n in index.items()}
 fillid=np.zeros((H,W),dtype=np.uint8);fills={}
 hair=align_head(hairrefs[i],'hair',i);face=align_head(facerefs[i],'face',i)
 # AI hair only under the visible hat. Reject bright skin if a fringe
 # happens to overlap the hidden patch. Scalp only under actual head layers.
 dark=(hair[:,:,0]<195)|(hair[:,:,1]<125)|(Y<92)
 fills['hair']=putfill(layers,owner,'hair',hair,(owner==index['hat'])&dark&(Y<145),fillid,1)
 # AI bald head has its own eyes, which must never leak into the original
 # eye/cheek region. Repair only hidden scalp with nearest AI skin samples;
 # preserve original eyes, eyebrows, nose and mouth under source ownership.
 ar,ag,ab=[face[:,:,j].astype(int) for j in range(3)]
 pure=(face[:,:,3]>=128)&(ar>=175)&(ag>=.59*ar)&(ab>=.35*ar)
 bad=(face[:,:,3]>=128)&~pure&(Y>=86)&(Y<cfg['headBottom'][i])
 _,nearidx=ndimage.distance_transform_edt(~pure,return_indices=True)
 face[bad,:3]=face[nearidx[0][bad],nearidx[1][bad],:3]
 sourceSkin=(owner==index['face'])&(R>=220)&(G>=155)&(B>=115)
 if sourceSkin.any():
  distance,nearest=ndimage.distance_transform_edt(~sourceSkin,return_indices=True)
  influence=np.clip((13-distance)/13,0,.74)
  expected=src[nearest[0],nearest[1],:3]
  face[:,:,:3]=np.rint(face[:,:,:3]*(1-influence[:,:,None])+expected*influence[:,:,None]).astype(np.uint8)
 # Bridge only holes beneath covered source hair/hat where the independent
 # scalp and actual visible face join. Donor is the real AI completion skin.
 combined=(face[:,:,3]>=128)|(owner==index['face'])
 support=ndimage.binary_fill_holes(ndimage.binary_closing(combined,iterations=4))
 gap=support&(face[:,:,3]<128)&np.isin(owner,[index['hat'],index['hair']])
 face[gap,:3]=face[nearidx[0][gap],nearidx[1][gap],:3];face[gap,3]=255
 fills['face']=putfill(layers,owner,'face',face,((owner==index['hair'])|(owner==index['hat']))&(Y<cfg['headBottom'][i]+4),fillid,2)
 b=full(body,cfg['completionBodyCenters'][i]);shift=np.zeros_like(b);shift[5:]=b[:-5]
 # AI original garment only in hidden pouch/shoulder cover and waist underlay.
 # Exclude external dangling bag silhouette from the completion.
 bounds=[(99,220),(111,229),(127,224),(105,224),(100,222)][i];tmask=(X>=bounds[0])&(X<=bounds[1])&(Y>=170)&(Y<=400)
 fills['torso']=putfill(layers,owner,'torso',shift,tmask&((owner==index['pouch'])|((Y<330)&np.isin(owner,[index[k] for k in IDs if k.startswith('arm-')]))),fillid,3)
 for j,side in enumerate([side0,side1]):
  near=(j==0 and i in (1,2)) or (j==1 and i in (0,3,4));suffix='near' if near else 'far'
  mask=(Y>=365)&(Y<437)&side&((owner==index['pouch'])|(owner==index['torso']))&(shift[:,:,0]<112)&(shift[:,:,1]<105)
  fills['leg-'+suffix+'-upper']=putfill(layers,owner,'leg-'+suffix+'-upper',shift,mask,fillid,4)
 # Fully occluded matching right-profile far sleeve/hand/leg/boot:
 # conservative symmetric reuse of the actual paired source material as
 # hidden donor, never counted as a separately drawn visible original.
 derived={}
 if i==2:
  for near,far in [('arm-near-upper','arm-far-upper'),('arm-near-lower','arm-far-lower'),('hand-near','hand-far'),('leg-near-upper','leg-far-upper'),('leg-near-lower','leg-far-lower'),('boot-near','boot-far')]:
   donor=layers[near];m=(owner==index[near]);derived[far]=putfill(layers,owner,far,donor,m,fillid,5)
 # A short joint underlap using same original adjacent material, not new
 # source artwork; supports future rotations while keeping source ownership.
 for suffix in ['far','near']:
  for top,bottom,band in [('leg-'+suffix+'-lower','leg-'+suffix+'-upper',cfg['kneeY'][i][0 if suffix=='near' and i in (1,2) or suffix=='far' and i in (0,3,4) else 1]),('arm-'+suffix+'-upper','arm-'+suffix+'-lower',cfg['elbowY'][i][0 if suffix=='near' and i in (1,2) or suffix=='far' and i in (0,3,4) else 1])]:
   derived[top+'-underlap']=putfill(layers,owner,top,layers[bottom],(owner==index[bottom])&(abs(Y-band)<10),fillid,5)
  # Preserve the exact original partially transparent boundary: any
 # underlayer below a translucent source owner would change RGB/alpha.
 # Remove only completion there; existing visible RGBA untouched.
 translucent=visible&(src[:,:,3]!=255)
 for k,n in index.items():
  if k not in ['face','hair']:layers[k][translucent&(owner!=n)]=0
 rebuilt=composite(layers);delta=np.abs(rebuilt.astype(int)-src.astype(int)); changed=np.any(delta!=0,axis=2)
 core_union=(rebuilt[:,:,3]>=128)|core;core_inter=(rebuilt[:,:,3]>=128)&core
 iou=float(core_inter.sum()/core_union.sum());exact=float(1-changed[visible].mean());assert iou>=.97 and exact>=.99,(direction,iou,exact,int(changed.sum()))
 # Record each true independent texture, including explicitly invisible
 # parts (no fake empty bitmap in runtime candidate).
 pdir=r/'parts'/direction;pdir.mkdir(exist_ok=True)
 entries=[]
 for k,n in index.items():
  a=layers[k];b0=bbox(a)
  if b0 is None:continue
  x0,y0,x1,y1=b0;Image.fromarray(a[y0:y1,x0:x1]).save(pdir/(k+'.png'))
  observed=int((owner==n).sum());filled=int(((a[:,:,3]>0)&(owner!=n)).sum())
  # Per-part owner mask, and hidden pixels as separate provenance mask.
  Image.fromarray(np.where(owner==n,255,0).astype(np.uint8)).save(r/'mask'/f'{direction}-{k}-visible.png')
  Image.fromarray(np.where((a[:,:,3]>0)&(owner!=n),255,0).astype(np.uint8)).save(r/'mask'/f'{direction}-{k}-filled.png')
  entries.append(dict(id=k,x=x0,y=y0,w=x1-x0,h=y1-y0,observed=observed,filled=filled,sha256=sha(pdir/(k+'.png'))))
 manifest[direction]=entries;allparts[direction]=layers
 # Visible numerical provenance is reported in raw source core retaining RGB.
 rawcore=raw[:,:,3]>=128;rawpreserved=int((rawcore&np.all(src[:,:,:3]==raw[:,:,:3],axis=2)).sum())
 quality.append(dict(direction=direction,referenceCore=int(core.sum()),visiblePixels=int(visible.sum()),rawCorePixels=int(rawcore.sum()),rawCoreRgbPreserved=rawpreserved,visibleSourcePreserved=int(visible.sum()),changedPixels=int(changed.sum()),contourIoU=iou,visibleRebuiltRgbaExact=exact,visibleRgbPreservation=rawpreserved/max(1,int(rawcore.sum())),fills=fills,derivedUnderlap=derived,parts=len(entries),emptyOwner=[k for k in IDs if not (owner==index[k]).any()]))
 for name,a in [('source',src),('rebuilt',rebuilt),('hatless',composite(layers,['hat'])),('barehead',composite(layers,['hat','hair'])),('without-pouch',composite(layers,['pouch'])),('without-arms',composite(layers,[k for k in IDs if k.startswith('arm-') or k.startswith('hand-')])),('without-boots',composite(layers,['boot-near','boot-far']))]:preview[name].append(a);Image.fromarray(a).save(r/'preview'/f'{direction}-{name}.png')
 own=np.empty((H,W,4),dtype=np.uint8);own[:,:,:3]=palette[owner];own[:,:,3]=np.where(visible,255,0);preview['owner'].append(own)
 fm=src.copy();col=np.array([[0,0,0],[67,206,152],[79,173,255],[242,180,87],[196,119,240],[231,232,235]],np.uint8);sel=fillid>0;fm[sel,:3]=col[fillid[sel]];fm[sel,3]=255;preview['fills'].append(fm)
 # Save separately aligned AI references (inputs, not a replacement art).
 for nm,a in [('hair',hair),('face',face),('body',shift)]:Image.fromarray(a).save(r/'reference'/f'{direction}-{nm}.png')
(r/'assembly.json').write_text(json.dumps(manifest,indent=2)+'\n')
(r/'quality.json').write_text(json.dumps(dict(scope='static original-pixel extraction and candidate hidden fills; full dynamic and all-slot independent quality not yet certified',sourceHashes={p.name:sha(p) for p in (r/'source').glob('*.png')},views=quality),indent=2)+'\n')
# Actual source, actual static reassembly and optional removal comparisons.
font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',22)
def board(rows,path,scale=.5):
 cw,ch=round(W*scale),round(H*scale);head=36;out=Image.new('RGBA',(cw*5,ch*len(rows)+head*len(rows)),(30,43,56,255));dr=ImageDraw.Draw(out)
 for j,(label,k) in enumerate(rows):
  y=j*(ch+head);dr.text((14,y+5),label,font=font,fill=(231,238,243,255))
  for i,a in enumerate(preview[k]):out.alpha_composite(Image.fromarray(a).resize((cw,ch),Image.Resampling.LANCZOS),(i*cw,y+head))
 out.convert('RGB').save(path)
board([('01  ORIGINAL FIVE-VIEW','source'),('02  REASSEMBLED FROM ATOMS','rebuilt'),('03  SOURCE PIXEL OWNERSHIP','owner')],r/'preview'/'comparison.png',.65)
board([('01  ORIGINAL','source'),('02  HAT REMOVED','hatless'),('03  HAIR REMOVED','barehead'),('04  POUCH REMOVED','without-pouch'),('05  AI HIDDEN-FILL PROVENANCE','fills')],r/'preview'/'removal.png',.60)
board([('01  NO ARMS','without-arms'),('02  NO BOOTS','without-boots')],r/'preview'/'limitations.png',.50)
# Five columns x 17 independent atomic layers, crop-to-fit but maintain same
# per-row scale, for visual inspection only (not packed runtime atlas).
cw=186;ch=180;head=28;out=Image.new('RGBA',(cw*5,ch*len(IDs)),(30,43,56,255));dr=ImageDraw.Draw(out);small=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',15)
for j,k in enumerate(IDs):
 bs=[bbox(allparts[d][k]) for d in dirs];mx=max([b[2]-b[0] for b in bs if b] or [1]);my=max([b[3]-b[1] for b in bs if b] or [1]);s=min(1,(cw-12)/mx,(ch-head-8)/my)
 dr.text((6,j*ch+3),k,font=small,fill=(232,237,241,255))
 for i,d in enumerate(dirs):
  b=bs[i]
  if not b:continue
  im=Image.fromarray(allparts[d][k]).crop(b);im=im.resize((max(1,round(im.width*s)),max(1,round(im.height*s))),Image.Resampling.LANCZOS);out.alpha_composite(im,(i*cw+(cw-im.width)//2,j*ch+head+(ch-head-im.height)//2))
out.convert('RGB').save(r/'preview'/'atoms-five.png')
print(json.dumps(quality,indent=2))
