"""Complete only pixels hidden by other original parts. Source and semantic mask retained."""
from pathlib import Path
import sys
import json,hashlib
import numpy as np
from PIL import Image,ImageDraw
from clothing_completion import split_mantle,complete_sleeves,hand_tool_ownership
from head_completion import clean_hidden_reference_face
from scipy.ndimage import label,binary_dilation,binary_erosion,binary_fill_holes,distance_transform_edt
D=Path(sys.argv[1]).resolve()
R=Path.cwd().resolve()
config=json.loads((D/'character.json').read_text())
V=R/'.verify/character-split'/config['id']
m=json.loads((V/'assembly.json').read_text())
underV=R/'.verify/character-split'/config['underHelmetMaskId'] if config.get('underHelmetMaskId') else None
underM=json.loads((underV/'assembly.json').read_text()) if underV else None
source=np.array(Image.open(D/'standing/concept.png').convert('RGBA'))
sourceFG=np.frombuffer((V/'foreground.bin').read_bytes(),dtype=np.uint8).reshape(source.shape[:2])>0
semanticAssigned=(np.array(Image.open(D/'standing/semantic.png').convert('RGB')).max(2)>64) if config.get('fillOriginalMatteHoles') else None
head=np.array(Image.open(D/'standing/completion-head-legs.png').convert('RGBA'))
legs=np.array(Image.open(D/'standing/completion-legs.png').convert('RGBA')) if (D/'standing/completion-legs.png').exists() else head
garment=np.array(Image.open(D/'standing/completion-garment.png').convert('RGBA'))
hairRef=np.array(Image.open(D/'standing/completion-hair.png').convert('RGBA')) if (D/'standing/completion-hair.png').exists() else None
scalpFile=D/'standing/completion-scalp-detail.png'
if not scalpFile.exists() and config.get('preserveBaldSourceTexture'):scalpFile=D/'standing/completion-head-legs.png'
scalpRef=np.array(Image.open(scalpFile).convert('RGBA')) if scalpFile.exists() else None
sleevePath=D/'standing/completion-sleeves.png';sleeveMaskPath=D/'standing/completion-sleeves-semantic.png'
sleeveRef=np.array(Image.open(sleevePath).convert('RGBA')) if sleevePath.exists() and sleeveMaskPath.exists() else None
sleeveRefMask=np.array(Image.open(sleeveMaskPath).convert('RGB')) if sleeveRef is not None else None
capeMaskPath=D/'standing/mantle-semantic.png'
capeMask=np.array(Image.open(capeMaskPath).convert('RGB')) if capeMaskPath.exists() else None;capeVisiblePath=D/'standing/mantle-visible-semantic.png'
assert source.shape==head.shape==garment.shape==legs.shape, (source.shape,head.shape,garment.shape,legs.shape)
height,width=source.shape[:2]
dirs=['down','se','right','ne','up']
standardPath=R/'art-source/characters/references/profiles/standards/candidate'/config['standard']
standard=json.loads((standardPath/'rig.json').read_text())
near=[1,0,0,1,1]
parts={};reports=[]
def maskfg(a):
 rgb=a[:,:,:3].astype('int16')
 if config.get('fillOriginalMatteHoles'):
  return ((rgb.min(2)<config.get('matteRecoveryMax',242))|(rgb.max(2)-rgb.min(2)>9))&(a[:,:,3]>128)
 return ((rgb.max(2)-rgb.min(2)>12)|(rgb.max(2)<145))&(a[:,:,3]>128)
def largest(z):
 q,n=label(z);counts=np.bincount(q.ravel());counts[0]=0
 return q==counts.argmax() if counts.max()>0 else z
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def load_part(v,p,sx,ex,root=V):
 a=np.zeros((height,ex-sx,4),np.uint8);t=np.array(Image.open(root/v/(p['id']+'.png')).convert('RGBA'));y=p['y'];x=p['x']-sx
 a[y:y+t.shape[0],x:x+t.shape[1]]=t
 return a
def crop(a):
 y,x=np.where(a[:,:,3]>0)
 assert len(x)
 return [int(x.min()),int(y.min()),int(x.max()+1),int(y.max()+1)]
for i,(d,v) in enumerate(zip(dirs,m['views'])):
 start,end=v['start'],v['end'];w=end-start
 src=source[:,start:end];hs=head[:,start:end];ls=legs[:,start:end];gs=garment[:,start:end];G=maskfg(gs);H=maskfg(hs)
 visible={p['id']:load_part(d,p,start,end) for p in m['parts'][d]}
 underParts={p['id']:p for p in underM['parts'][d]} if underM else {}
 blank=lambda:np.zeros((height,w,4),np.uint8)
 zero=np.zeros((height,w),bool)
 yx=np.indices((height,w));Y,X=yx
 owner=lambda k:visible.get(k,blank())[:,:,3]>0
 v_union=np.zeros((height,w),bool)
 for a in visible.values():v_union|=a[:,:,3]>0
 gapPixels=0;matteExtra=0
 if config.get('fillOriginalForegroundGaps'):
  fg=sourceFG[:,start:end].copy()
  matteExtra=0
  if semanticAssigned is not None:
   # Existing conservative matte ignores neutral polished silver pixels.
   # Recover only interior holes enclosed by the real foreground AND
   # assigned to a semantic object, not exterior or open white gaps.
   labelRegion=semanticAssigned[:,start:end]
   rgb=src[:,:,:3].astype('int16')
   nonwhite=(rgb.min(2)<config.get('matteRecoveryMax',242))|(rgb.max(2)-rgb.min(2)>9)
   # Source metallic paint includes neutral light and dark gradient
   # pixels touching the silhouette, not just enclosed holes. Retain
   # the largest actual contiguous figure within a small semantic
   # neighborhood; do not blend white background into it.
   material=largest(nonwhite)&binary_dilation(labelRegion|fg,iterations=8)
   inside=binary_fill_holes(fg|v_union|material)
   extra=(material|(inside&labelRegion))&(~fg)
   matteExtra=int(extra.sum());fg|=extra
  gaps=fg&(~v_union)
  if gaps.any():
   _,nearest=distance_transform_edt(~v_union,return_indices=True)
   for k,a in visible.items():
    select=gaps&(a[nearest[0],nearest[1],3]>0)
    a[select]=src[select];gapPixels+=int(select.sum())
   v_union|=gaps
 # The rear neck is visibly only a thin strip; the general split cleanup
 # merges it into collar/hair. Restore its ownership from the actual
 # source RGB, preserving every visible pixel, not drawing a new nape.
 if d=='up' and 'neck' not in visible and config.get('restoreRearNape'):
  rr,gg,bb=np.moveaxis(src[:,:,:3].astype('int16'),-1,0)
  nape=v_union&(X+start>=1503)&(X+start<=1598)&(Y>=247)&(Y<=253)&(rr>95)&(gg<105)&(rr-gg>=35)&(gg-bb>=10)
  assert nape.sum()>20,('missing actual rear nape',nape.sum())
  visible['neck']=blank()
  for k,a in visible.items():
   if k=='neck':continue
   owns=nape&(a[:,:,3]>0);visible['neck'][owns]=a[owns];a[owns]=0
 far=1-near[i];n=near[i]
 if config.get('restoreShoulderArmorEdgeOwnership') and d=='se':
  # Verified original-source connected components: disconnected sliver
  # labeled cuirass is visibly the near gauntlet outline, and a stray
  # far boot component is really the other foot. Move exactly those
  # original pixels to the adjacent actual owner's part, no deletion.
  for wrong,right,bbox in [('coat','hand0',(476,462,496,503)),('boot1','boot0',(554,757,562,787))]:
   a=visible[wrong];lab,num=label(a[:,:,3]>0);cnt=np.bincount(lab.ravel());cnt[0]=0
   if num<2:continue
   primary=cnt.argmax();sel=np.zeros_like(v_union)
   for li in range(1,num+1):
    if li==primary or not cnt[li]:continue
    yy,xx=np.where(lab==li);x1,y1,x2,y2=bbox
    if xx.min()+start>=x1-3 and xx.max()+start<=x2+3 and yy.min()>=y1-3 and yy.max()<=y2+3:sel|=(lab==li)
   visible[right][sel]=a[sel];a[sel]=0
 # A hand-painted profile rim can be mistaken for the apron below it.
 if config.get('restoreHandOutline') and d=='right' and 'hand0' in visible:
  hand=visible['hand0'];skirt=visible['skirt'];rr,gg,bb=np.moveaxis(src[:,:,:3].astype('int16'),-1,0)
  delta=np.abs(src[:,:,:3].astype('int16')-gs[:,:,:3].astype('int16')).sum(2)
  rim=owner('skirt')&binary_dilation(owner('hand0'),iterations=6)&(Y>=455)&(Y<=566)&(rr<150)&(gg<105)&(delta>45)&G
  hand[rim]=skirt[rim];skirt[rim]=0
 # Correct actual hairline outline ownership (not face pixels), preserving RGB.
 if underV and config.get('metalHelmet', True) and 'cape' in visible:
  # The existing segmentation heuristic reclassifies red at ~30% body
  # height to cape. Here the label is the helmet's low cheek guard,
  # not a separate cape (the red scarf is already torso-owned).
  c=visible['cape'];sel=(c[:,:,3]>0);visible['hat'][sel]=c[sel];c[sel]=0
 if underV and config.get('metalHelmet', True):
  # The original semantic palette's brown boots occasionally get a
  # red label on a few pixels. No genuine helmet pixel lies below the
  # shoulder; reassign those original pixels to their nearest actual
  # non-head object. This is label ownership, no source RGB alteration.
  h=visible['hat'];stray=(h[:,:,3]>0)&(Y>335)
  if stray.any():
   other=np.zeros_like(v_union)
   for k,a in visible.items():
    if k not in ('hat','hair','face','neck'):other|=a[:,:,3]>0
   _,idx=distance_transform_edt(~other,return_indices=True)
   for k,a in visible.items():
    if k in ('hat','hair','face','neck'):continue
    take=stray&(a[idx[0],idx[1],3]>0)
    a[take]=h[take];h[take]=0
  if 'hair' in visible:
   hr=visible['hair'];rr,gg,bb=np.moveaxis(src[:,:,:3].astype('int16'),-1,0)
   fbox=next((p for p in m['parts'][d] if p['id']=='face'),None)
   if fbox:
    x0=fbox['x']-start;x1=x0+fbox['width']
    # Face eyebrows were orange in the generated helmeted label map;
    # the only genuine exposed hair is below the helmet near the nape.
    brow=(hr[:,:,3]>0)&(Y>180)&(Y<250)&(X>=x0)&(X<x1)
    if 'face' not in visible:visible['face']=blank()
    visible['face'][brow]=hr[brow];hr[brow]=0
   # Silver/purple edge on the nape is helmet metal, not scalp hair.
   falseHair=(hr[:,:,3]>0)&(Y>250)&(((bb>=gg)&(rr-gg<35))|((rr-gg)<8)|((rr>145)&((gg-bb)>(rr-gg)*1.15)))
   h[falseHair]=hr[falseHair];hr[falseHair]=0
  if 'face' in visible and 'face' in underParts:
   ff=visible['face'];ref=load_part(d,underParts['face'],start,end,underV);rr,gg,bb=np.moveaxis(src[:,:,:3].astype('int16'),-1,0)
   delta=np.abs(src[:,:,:3].astype('int16')-ref[:,:,:3].astype('int16')).sum(2)
   neutral=(np.abs(rr-gg)<22)&(np.abs(gg-bb)<28)
   metallic=neutral|((bb>=gg+4)&(rr-gg<25))|((gg-bb)>(rr-gg)*1.15)&(rr>130)
   edge=(ff[:,:,3]>0)&binary_dilation(h[:,:,3]>0,iterations=9)&(delta>60)&metallic
   fm=ff[:,:,3]>0;first=np.argmax(fm,axis=0);has=fm.any(0)
   visorRim=fm&has[None,:]&(Y<=first[None,:]+6)&(Y<211)&(delta>40)&((rr<175)&(gg<120)|metallic)&binary_dilation(h[:,:,3]>0,iterations=12)
   edge|=visorRim
   # The original full helmet casts a narrow dark cheek/forehead rim.
   # Move that shadow with the detachable helmet and restore actual
   # corresponding bald-source skin beneath. Eye centers and broad
   # facial values stay original (only the near-helmet rim).
   hsRGB=hs[:,:,:3].astype('int16');srcRGB=src[:,:,:3].astype('int16')
   shade=(hsRGB.mean(2)-srcRGB.mean(2)>18)&maskfg(hs)
   rim=(ff[:,:,3]>0)&binary_dilation(h[:,:,3]>0,iterations=9)&shade
   edge|=rim
   # The common true facial source remains near-identical, and only
   # material-incompatible, helmet-adjacent edge pixels are corrected.
   h[edge]=ff[edge];ff[edge]=0
 if 'face' in visible and 'hair' in visible and not config.get('useSemanticHeadOwnership'):
  f=visible['face'];h=visible['hair'];r,g,b=src[:,:,0],src[:,:,1],src[:,:,2]
  ff=crop(f);limit=ff[1]+(ff[3]-ff[1])*.25
  fringe=(f[:,:,3]>0)&binary_dilation(h[:,:,3]>0,iterations=5)&(Y<limit)&(r<215)&(g<145)&(b<135)
  if config.get('identityHeadRefinement'):
   # Goggle mask hugs the dark hairline; pixels just under it can
   # otherwise land in the face. Preserve original RGB, fix ownership.
   fringe|=(f[:,:,3]>0)&binary_dilation(owner('hat'),iterations=14)&(Y<limit)&(r<150)&(g<97)&(b<82)
   # Transfer the actual upper face rim cast by the original hairline
   # (not eyebrows). Otherwise a wig-shaped shadow remains baked into
   # the bare face after removing that hair. Identify the uppermost
   # original face row per column, and isolate its dark warm rim.
   fm=f[:,:,3]>0
   first=np.argmax(fm,axis=0);has=fm.any(0)
   rim=fm&has[None,:]&(Y<=first[None,:]+9)&(Y<ff[1]+(ff[3]-ff[1])*.21)&(r<220)&(g<140)&(b<115)
   fringe|=rim
   # Visible warm skin islands at the face/hair boundary belong to face,
   # not to hair (a detached hairstyle must not carry a fake forehead).
   rr,gg,bb=np.moveaxis(src[:,:,:3].astype('int16'),-1,0)
   skinPatch=(h[:,:,3]>0)&binary_dilation(f[:,:,3]>0,iterations=8)&(Y<limit+12)&(rr>180)&(gg>100)&(bb>55)&(rr-gg>=25)&(gg-bb>=12)
   if config.get('registerBaldFeatures'):skinPatch|=(h[:,:,3]>0)&binary_dilation(f[:,:,3]>0,iterations=9)&(Y<limit+28)&(rr>175)&(gg>115)&(bb>90)&(rr-bb>26)&(np.abs(src[:,:,:3].astype('int16')-hs[:,:,:3].astype('int16')).sum(2)<60)
   if config.get('strictHairSkinNeutral'):skinPatch|=(h[:,:,3]>0)&(rr>185)&(gg>125)&(bb>95)&(rr-bb>28)&(gg-bb>12)
   f[skinPatch]=h[skinPatch];h[skinPatch]=0
   fringe&=~skinPatch
   if config.get('registerBaldFeatures'):
    cr,cg,cb=np.moveaxis(hs[:,:,:3].astype('int16'),-1,0);lighter=(cr+cg+cb)-(rr+gg+bb)>24
    fringe|=fm&has[None,:]&((Y<=first[None,:]+12)|bool(config.get('strictHairSkinNeutral')))&(Y<(212 if config.get('strictHairSkinNeutral') else 192))&binary_dilation(h[:,:,3]>0,iterations=(24 if config.get('strictHairSkinNeutral') else 14))&lighter&(cr>185)&(cg>100)&(cb>65)
  if config.get('strictHairSkinNeutral') and config.get('identityHeadRefinement'):fringe&=~((rr>215)&(gg>150)&(bb>115)&(rr-bb>28)&(gg-bb>12))
  h[fringe]=f[fringe];f[fringe]=0
 else:fringe=zero.copy()
 if 'skirt' in visible:
  sp=next(p for p in m['parts'][d] if p['id']=='skirt')
  rr,gg,bb=np.moveaxis(src[:,:,:3].astype('int16'),-1,0)
  for side in [0,1]:
   k='leg'+str(side)
   if k not in visible:continue
   wrong=(visible[k][:,:,3]>0)&(Y<=sp['y']+sp['height'])&(bb>rr+7)&(bb>gg+4)&(rr<130)
   visible['skirt'][wrong]=visible[k][wrong];visible[k][wrong]=0
 if capeMask is not None and config.get('hasCapeOverlay'):
  split_mantle(np.array(Image.open(capeVisiblePath).convert('RGB')) if capeVisiblePath.exists() else capeMask,start,end,owner,visible,blank,capeVisiblePath.exists())
 hand_tool_ownership(visible,start,config.get('handArtifactRegions',{}).get(d,[]));full={k:a.copy() for k,a in visible.items()};hidden={k:zero.copy() for k in visible}
 def add(k,allowed,reference):
  if k not in full:full[k]=blank();hidden[k]=zero.copy()
  sel=allowed&(~owner(k))&(reference[:,:,3]>0)
  full[k][sel]=reference[sel];hidden[k]|=sel
 # Complete actual hair beneath an independently removable head accessory.
 if 'hat' in visible and underV:
  # Recover precisely the independent no-helmet source masks, not the
  # entire head image (eyes and skin must never enter the hairstyle).
  for k in ['hair','face','neck']:
   if k not in underParts:continue
   real=load_part(d,underParts[k],start,end,underV)
   if k=='face':
    # The helmetless source's hair casts a baked rim on its own face.
    # The actual bald completion supplies the concealed face instead;
    # keep the exact original visible helmeted face unchanged.
    mask=(real[:,:,3]>0)&maskfg(hs)
    add(k,owner('hat')&mask,hs)
   else:add(k,owner('hat')&(real[:,:,3]>0),real)
 elif 'hat' in visible and hairRef is not None:
  hr=hairRef[:,start:end];hairOnly=owner('hat')&maskfg(hr)
  if config.get('identityHeadRefinement') and 'face' in visible:
   # In the no-goggle completion, exposed forehead is not hair. The
   # face will supply those pixels; remove them from detachable hair.
   rr,gg,bb=np.moveaxis(hr[:,:,:3].astype('int16'),-1,0)
   close=binary_dilation(owner('face'),iterations=22)
   skinOnly=close&(rr>165)&(gg>90)&(bb>50)&(rr-gg>=25)&(gg-bb>=12)
   hairOnly&=~skinOnly
  add('hair',hairOnly,hr)
 # Crown and neck remain original-anchored. The bald completion is limited
 # to the actual hair-covered region; no new pixel is allowed outside it.
 neck=next((p for p in m['parts'][d] if p['id']=='neck'),None)
 if neck is None:
  if 'neck' in visible and visible['neck'][:,:,3].any():
   nx,ny,nr,nb=crop(visible['neck']);neck={'x':nx+start,'y':ny,'width':nr-nx,'height':nb-ny}
  elif 'neck' in underParts:neck=underParts['neck']
  elif config.get('neckAnchors') and d in config['neckAnchors']:
   x,y,nw,nh=config['neckAnchors'][d];neck={'x':x,'y':y,'width':nw,'height':nh}
  else:raise ValueError(d+' missing source neck and anchor evidence')
 faceBox=underParts.get('face') or next((p for p in m['parts'][d] if p['id']=='face'),None)
 chin=(faceBox['y']+faceBox['height']-1 if faceBox else neck['y']+4)
 if d=='up' and config.get('rearChinFromNeck'):
  chin=(underParts.get('neck') or neck)['y']+4
 # The ears on back may be separated; bald head itself is a connected foreground.
 bare=largest(H&(Y<=chin)&(Y>v['top']))
 constraint=None
 if config.get('constrainOccludedScalp'):
  # The original hair covers the scalp; the independent S0/etc head alpha
  # fixes its anatomical silhouette BEFORE binding. Only pixels assigned to
  # hair are filled. Original visible eyes, face and body are never scaled.
  foot0=max(p['y']+p['height'] for p in m['parts'][d] if p['id'].startswith('boot'))
  endY=chin+1;ratio=config['targetHeads'];top=round((ratio*endY-foot0)/(ratio-1));hh=endY-top
  standardHead=next(q for q in standard['views'][d]['layers'] if q['name']=='head');expected=standardHead['bounds'][2]
  ww=round(hh*expected/standardHead['bounds'][3])
  yy,xx=np.where(bare);b0,b1=int(xx.min()),int(xx.max()+1);t0,t1=int(yy.min()),int(yy.max()+1)
  if faceBox:
   if d in ['down','up']:left=round(faceBox['x']+faceBox['width']/2-start-ww/2)
   else:left=faceBox['x']+faceBox['width']-start-ww
  else:left=round((b0+b1-ww)/2)
  # A partial oblique face may end too early under an opaque hairstyle.
  # The visible face remains fixed; use the actual independently drawn
  # bare-head registration for an explicit canonical diagnostic offset.
  left+=config.get('canonicalHeadOffset',{}).get(d,0)
  assert top>=0 and left>=0 and left+ww<=w and endY<=height,(d,top,left,ww,w,endY,height)
  old=hs[t0:t1,b0:b1].copy();oldMask=bare[t0:t1,b0:b1]
  rr,gg,bb=np.moveaxis(old[:,:,:3].astype('int16'),-1,0)
  sy,sx=np.indices(oldMask.shape)
  skin=binary_erosion(oldMask,iterations=4)&(rr>155)&(rr-gg>=12)&(gg-bb>=4)&(sy<old.shape[0]*.55)&(sx>old.shape[1]*.075)&(sx<old.shape[1]*.925)
  assert skin.sum()>1000,(d,'completion has no actual skin texture')
  _,ind=distance_transform_edt(~skin,return_indices=True)
  old[~skin]=old[ind[0][~skin],ind[1][~skin]]
  rgb=np.array(Image.fromarray(old).resize((ww,hh),Image.Resampling.LANCZOS))
  refImage=Image.open(standardPath/(d+'.png')).convert('RGBA')
  ux,uy,uw,uh=standardHead['uv'];ref=refImage.crop((ux,uy,ux+uw,uy+uh)).getchannel('A')
  ref=ref.crop(ref.getbbox()).resize((ww,hh),Image.Resampling.LANCZOS)
  canon=np.array(ref)>=128
  rgb[:,:,3]=np.where(canon,255,0)
  # Reuse the actual dark scalp rim colour only on the canonical exterior.
  oldRaw=hs[t0:t1,b0:b1];edge=oldMask&(~binary_erosion(oldMask,iterations=2))
  dark=edge&(oldRaw[:,:,:3].max(2)<115)
  if dark.any():
   outline=np.median(oldRaw[dark],axis=0).astype('uint8');outline[3]=255
   rgb[canon&(~binary_erosion(canon,iterations=1))]=outline
  template=blank();template[top:top+hh,left:left+ww]=rgb
  fitWidth=None
  if config.get('identityScalpDetail'):
   # Preserve this individual's true bald contour, uniformly fitted to
   # the standard target height, instead of pasting two different
   # skull silhouettes together. Use the actual completion's clean skin
   # texture, and retain the original hair-covered pixel ownership.
   # No visible face, beard, body or already drawn original RGB is scaled.
   fitWidth=round((b1-b0)*hh/(t1-t0));fitLeft=round((b0+b1-fitWidth)/2)
   widthForGate=b1-b0 if d in config.get('registeredWidthGate',[]) and config.get('registerBaldFeatures') else fitWidth
   assert abs(widthForGate/ww-1)<=config.get('sourceContourWidthTolerance',.15),(d,'source skull width outside standard tolerance',widthForGate,ww)
   art=np.array(Image.fromarray(old).resize((fitWidth,hh),Image.Resampling.LANCZOS))
   if scalpRef is not None:
    # The independently painted bald source supplies real skin shading, not a
    # nearest-sample vertical streak in the hidden rear/side face completion.
    # Keep the existing geometry, and only transfer actual skin (no duplicate
    # eyebrows, ears, mouth or beard over the original source features).
    detail=scalpRef[:,start:end];detailMask=largest(maskfg(detail)&(Y<=chin)&(Y>v['top']))
    dy,dx=np.where(detailMask);d0,d1=int(dx.min()),int(dx.max()+1);e0,e1=int(dy.min()),int(dy.max()+1)
    real=np.array(Image.fromarray(detail[e0:e1,d0:d1]).resize((fitWidth,hh),Image.Resampling.LANCZOS))
    rr0,gg0,bb0=np.moveaxis(real[:,:,:3].astype('int16'),-1,0)
    good=(rr0>145)&(rr0-gg0>12)&(gg0-bb0>5)&(gg0>60)
    if d=='up':good=(real[:,:,:3].min(2)<235)&(rr0>105)&(rr0-gg0>10)&(gg0-bb0>3)
    art[good]=real[good]
   alpha=np.array(Image.fromarray((oldMask*255).astype('uint8')).resize((fitWidth,hh),Image.Resampling.LANCZOS))>=128
   art[:,:,3]=np.where(alpha,255,0)
   # Match existing original rim color only along the actual new exterior.
   if dark.any():art[alpha&(~binary_erosion(alpha,iterations=1))]=outline
   template=blank();template[top:top+hh,fitLeft:fitLeft+fitWidth]=art
  if config.get('registerBaldFeatures'):
   # Expand only the unseen crown; the independently painted face/ears at
   # actual source coordinates never shift with the skull fit. This avoids
   # duplicate ghost eyes, eyebrows and ears in the detachable bare head.
   anchorY=round(t0+(chin-t0)*.30)
   sy0=np.clip(np.rint(np.where(Y<anchorY,t0+(Y-top)*(anchorY-t0)/max(1,anchorY-top),Y)).astype('int32'),0,height-1)
   real=hs[sy0,X];actual=maskfg(real)&(Y>=top)&(Y<=chin)
   template=blank();template[actual]=real[actual]
  # Locally match the available original skin at the hidden hairline only.
  if 'face' in visible and not config.get('disableNearestSkinBlend'):
   f=visible['face'];fr,fg,fb=np.moveaxis(f[:,:,:3].astype('int16'),-1,0)
   fskin=(f[:,:,3]>0)&(fr>180)&(fg>120)&(fb>70)&(fr-fg>=12)&(fg-fb>=4)
   if fskin.any():
    dist,ind=distance_transform_edt(~fskin,return_indices=True);blend=(dist<=14)&owner('hair')&(template[:,:,3]>0)
    weights=(1-dist[blend]/14)[:,None];sample=f[ind[0][blend],ind[1][blend],:3].astype(float)
    template[blend,:3]=np.round(template[blend,:3]*(1-weights)+sample*weights).astype('uint8')
  if config.get('cleanHiddenBaldFeatures') and d!='up' and 'face' in visible:
   clean_hidden_reference_face(template,owner('face'),owner('hair'),Y,chin)
  desired=template[:,:,3]>0; covered=owner('hair')|owner('face')|owner('hat')
  coveredFraction=float((desired&covered).sum()/max(1,desired.sum()))
  # Only an invisible source-aligned shape that actually fits within the
  # original drawing may be used; a conflicting visible shape is rejected.
  # The jaw and beard are identity-specific, already visible source art,
  # never reconstructed or forced into a standard face. Gate the actual
  # hidden upper scalp silhouette separately; retain full overlap as a
  # diagnostic (otherwise beards would be spuriously rejected).
  upperScalp=desired&(Y<top+hh*.40)
  scalpFraction=float((upperScalp&covered).sum()/max(1,upperScalp.sum()))
  if scalpFraction<.95:
   debug=src.copy();miss=upperScalp&(~covered);match=upperScalp&covered
   debug[match,:3]=(40,210,110);debug[miss,:3]=(255,40,55)
   Image.fromarray(debug).save(D/'preview'/('scalp-failure-'+d+'.png'))
  assert scalpFraction>=.95 and (coveredFraction>=.95 or config.get('allowIdentityJawVariation')),(d,'canonical hidden scalp not inside original silhouette',scalpFraction,coveredFraction)
  add('face',desired&(owner('hair')|owner('hat'))&(~(full.get('face',blank())[:,:,3]>0) if underV else np.ones_like(desired)),template)
  if config.get('repairHiddenHairCrown') and 'hair' in full:
   # A removable straw hat needs a continuous coiffure beneath it. Extend
   # only real hair pixels over tiny source-aligned crown gaps, never paint
   # into visible forehead/face or outside the original hat silhouette.
   hm=full['hair'][:,:,3]>0;fm=full['face'][:,:,3]>0
   distance=distance_transform_edt(~hm)
   rrh,ggh,bbh=np.moveaxis(full['hair'][:,:,:3].astype('int16'),-1,0)
   trueRim=hm&(rrh<150)&(ggh<105)&(rrh-ggh>12)
   _,nearHair=distance_transform_edt(~trueRim,return_indices=True)
   crown=fm&(~hm)&owner('hat')&(Y<top+hh*.26)&(distance<=16)
   # Replace only bright matte fringe from the hidden hair completion with
   # the nearest genuine dark hair-rim texture; source visible RGB is fixed.
   matte=hidden['hair']&(Y<top+hh*.30)&(rrh>175)&(ggh>135)&(bbh>100)
   corrected=crown|matte
   full['hair'][corrected]=full['hair'][nearHair[0][corrected],nearHair[1][corrected]];hidden['hair']|=crown
  constraint={'source':'existing standard alpha geometry + actual occlusion completion skin','headTarget':[left+start,top,ww,hh],'templateCoveredFraction':coveredFraction,'hiddenUpperScalpCoveredFraction':scalpFraction,'sourceContourFitWidth':fitWidth,'standardWidth':ww,'visibleFaceUntouched':True,'firstBaldBounds':[b0+start,t0,b1-b0,t1-t0]}
 else:add('face',bare&(owner('hair')|owner('hat')),hs)
 if (config.get('fillHairCoveredGarments') or config.get('fillHiddenCollar')) and 'neck' not in visible:
  # True no-hair garment reference exposes the otherwise hidden collar.
  # Keep its registered neck rectangle and only pixels covered by hair.
  nx=neck['x']-start;ny=neck['y'];nw=neck['width'];nh=neck['height']
  add('neck',owner('hair')&(H if config.get('fillHiddenCollar') else G)&(X>=nx)&(X<nx+nw)&(Y>=ny)&(Y<ny+nh),hs if config.get('fillHiddenCollar') else gs)
 # Complete the original vest and skirt underneath the nearer arm using
 # the no-arm original-aligned edit. Leave visible pixels unchanged.
 arm=owner('sleeve'+str(n))|owner('hand'+str(n))
 coatP=next(p for p in m['parts'][d] if p['id']=='coat'); skirtP=next(p for p in m['parts'][d] if p['id']=='skirt');bootY=min(p['y'] for p in m['parts'][d] if p['id'].startswith('boot'));
 if not config.get('fillHairCoveredGarments'):
  add('coat',G&arm&(Y>=coatP['y'])&(Y<min(coatP['y']+coatP['height'],skirtP['y']+22)),gs)
 add('skirt',G&(arm|owner('coat'))&(Y>=skirtP['y'])&(Y<=skirtP['y']+skirtP['height']),gs)
 # Full trousers are opaque clothing. Separate legs at the actual vertical
 # medial seam in the source garment, and preserve all original visible tights.
 rgb=ls[:,:,:3].astype('int16');L=maskfg(ls)
 # No-arm, no-apron completion has only fully clothed trousers in this source band.
 pants=L&(Y>=max(skirtP['y']+5,coatP['y']+coatP['height']-2))&(Y<=bootY+2)
 # In front/diagonal/back, use the midpoint of the observed two lower legs.
 if d=='right':
  add('leg0',pants&(owner('skirt')|owner('coat')|owner('hand0')),ls)
 else:
  p0=next(p for p in m['parts'][d] if p['id']=='leg0')
  p1=next(p for p in m['parts'][d] if p['id']=='leg1')
  cut=(p0['x']+p0['width']+p1['x'])/2-start
  # oblique hips trend slightly towards the source neck relative to lower legs.
  upper=(neck['x']+neck['width']/2-start)
  legTop=min(p0['y'],p1['y']);boundary=cut+(upper-cut)*np.clip((legTop-Y)/max(1,legTop-skirtP['y']),0,1)
  allowed=(owner('skirt')|owner('coat')|owner('hand0')|owner('hand1'))
  add('leg0',pants&allowed&(X<boundary),ls)
  add('leg1',pants&allowed&(X>=boundary),ls)
 # Fill the obscured far sleeve from the symmetric homologous original near
 # sleeve. Never invent visible colour outside the original coat silhouette.
 if sleeveRef is not None:
  complete_sleeves(sleeveRef,sleeveRefMask,start,end,owner,visible,add,maskfg,capeMask,config,gs,G,Y,dict(coatP,y=min(coatP['y'],neck['y'])) if config.get('fillHairCoveredGarments') else coatP,skirtP)
 elif d in ['se','ne']:
  k='sleeve'+str(far);other='sleeve'+str(n)
  a=full[other];box=crop(a);b=crop(full[k]);img=np.array(Image.fromarray(a[box[1]:box[3],box[0]:box[2]]).transpose(Image.Transpose.FLIP_LEFT_RIGHT))
  target=blank();cx=(b[0]+b[2])//2;cy=b[1];dx=cx-img.shape[1]//2
  dx=max(0,min(w-img.shape[1],dx));cy=max(0,min(height-img.shape[0],cy));target[cy:cy+img.shape[0],dx:dx+img.shape[1]]=img
  add(k,owner('coat')&(~owner(k)),target)
 # A small real-skin cap behind the cuff keeps hand layers connected when rotating.
 for side in [0,1]:
  k='hand'+str(side);c='sleeve'+str(side)
  if k not in full or c not in full:continue
  mask=owner(k);dist,idx=distance_transform_edt(~mask,return_indices=True)
  cap=(dist<=5)&(~mask)&owner(c)
  reference=src.copy();reference[cap]=full[k][idx[0][cap],idx[1][cap]]
  add(k,cap,reference)
 # True side has completely hidden limb pairs. They are symmetric derived
 # candidates—not original visible pixels or freshly generated artwork.
 derived=[]
 if d=='right':
  for s in ['sleeve','hand','leg','boot']:
   full[s+'1']=full[s+'0'].copy();hidden[s+'1']=full[s+'1'][:,:,3]>0;derived.append(s+'1')
 if config.get('fillOriginalMatteHoles'):
  # Tiny enclosed holes left in an occlusion-completed metal tile are
  # filled only inside the actual original figure and only where hidden
  # by another source-owned part. Use the nearest actual same-item
  # material, not synthetic colors; the original-visible pixels stay.
  for k in ['coat','skirt','sleeve0','sleeve1','leg0','leg1','boot0','boot1']:
   if k not in full:continue
   a=full[k];maska=a[:,:,3]>0
   holes=binary_fill_holes(maska)&(~maska)&v_union&(~owner(k))
   if not holes.any():continue
   _,idx=distance_transform_edt(~maska,return_indices=True)
   ref=blank();ref[holes]=a[idx[0][holes],idx[1][holes]]
   add(k,holes,ref)
 if config.get('pruneHiddenOnlyComponents'):
  # An isolated fully hidden material island, disconnected from every
  # original-owned visible pixel, cannot become a free-floating shard
  # when a limb moves. Remove only such recovered completion islands.
  for k in ['coat','skirt','leg0','leg1','boot0','boot1']:
   if k not in full or k in derived:continue
   a=full[k];lab,num=label(a[:,:,3]>0)
   orig=owner(k)
   for li in range(1,num+1):
    q=lab==li
    if q.any() and not (q&orig).any() and (q&hidden[k]).sum()==q.sum():
     a[q]=0;hidden[k][q]=False
 # Native layer order for the rest sample: far limbs/legs, skirt, coat,
 # near arm/hand, neck, face and hair. All visible source ownership is
 # independent; hidden fills must be covered by later opaque original pixels.
 order=['leg'+str(far),'boot'+str(far),'leg'+str(n),'boot'+str(n),'sleeve'+str(far),'hand'+str(far),'skirt','coat','sleeve'+str(n),'hand'+str(n),'cape','neck','face','hair','hat']
 # Remove hidden pixels that would show in the original neutral pose, except
 # duplicate far parts already exactly covered by the near layer.
 covered=zero.copy()
 for k in order[::-1]:
  if k not in full:continue
  if k not in derived:
   h=hidden[k]&(~covered)
   full[k][h]=0;hidden[k][h]=False
  covered|=full[k][:,:,3]>0
 # Save independent completed and exclusive original visible/hidden maps.
 out=D/'parts'/d;out.mkdir(parents=True,exist_ok=True);rec=[]
 for k in order:
  if k not in full or not full[k][:,:,3].any():continue
  x0,y0,x1,y1=crop(full[k]);img=full[k][y0:y1,x0:x1]
  Image.fromarray(img).save(out/(k+'.png'))
  Image.fromarray((hidden[k][y0:y1,x0:x1]*255).astype('uint8')).save(out/(k+'-hidden.png'))
  rec.append({'id':k,'rect':[x0+start,y0,x1-x0,y1-y0],'visible':int(owner(k).sum()),'hidden':int(hidden[k].sum()),'derived':k in derived})
 # Real same-layer composite against original source, using completed images.
 canvas=Image.new('RGBA',(w,height))
 for k in order:
  if k in full:canvas.alpha_composite(Image.fromarray(full[k]))
 arr=np.array(canvas);same=np.all(arr[:,:,:3]==src[:,:,:3],axis=2)&(arr[:,:,3]>0)
 rgbchanged=int(np.sum(v_union&~same));extra=int(np.sum((arr[:,:,3]>0)&~v_union))
 maskIoU=float(np.sum((arr[:,:,3]>0)&v_union)/np.sum((arr[:,:,3]>0)|v_union))
 face=full['face'];fb=crop(face);headHeight=fb[3]-fb[1];foot=max(p['y']+p['height'] for p in m['parts'][d] if p['id'].startswith('boot'))
 reports.append({'dir':d,'visiblePixels':int(v_union.sum()),'recoveredOriginalForegroundPixels':gapPixels,'recoveredMatteInteriorPixels':matteExtra,'visibleRgbDifferences':rgbchanged,'extraPixels':extra,'iou':maskIoU,'bareHeadBounds':[fb[0]+start,fb[1],fb[2]-fb[0],fb[3]-fb[1]],'ratio':(foot-fb[1])/headHeight,'headHeight':headHeight,'headWidth':fb[2]-fb[0],'headConstraint':constraint,'sourceFeet':foot,'derived':derived,'hairlineReassigned':int(fringe.sum()),'hiddenPixels':sum(p['hidden'] for p in rec)})
 parts[d]={'start':start,'end':end,'foot':foot,'center':neck['x']+neck['width']/2,'neckY':neck['y']+(neck['height']*.35),'order':order,'parts':rec}
 (D/'preview').mkdir(exist_ok=True)
 canvas.save(D/'preview'/(d+'-reassembled.png'))
 print(reports[-1])
# Original and reassembled at identical crop, 2 rows.
board=Image.new('RGBA',(width,height*2),'#d8d8d8');board.alpha_composite(Image.fromarray(source),(0,0))
for d in dirs:
 p=parts[d];board.alpha_composite(Image.open(D/'preview'/(d+'-reassembled.png')).convert('RGBA'),(p['start'],height))
board.save(D/'preview/reassembled.png')
out={'schema':1,'source':sha(D/'standing/concept.png'),'mask':sha(D/'standing/semantic.png'),'completionHeadLegs':sha(D/'standing/completion-head-legs.png'),'completionGarment':sha(D/'standing/completion-garment.png'),'completionSleeves':sha(sleevePath) if sleeveRef is not None else None,'completionSleevesMask':sha(sleeveMaskPath) if sleeveRef is not None else None,'mantleMask':sha(capeMaskPath) if capeMask is not None else None,**({'mantleVisibleMask':sha(capeVisiblePath)} if capeVisiblePath.exists() else {}),'completionHair':sha(D/'standing/completion-hair.png') if hairRef is not None else None,'completionScalpDetail':sha(scalpFile) if scalpRef is not None else None,'completionLegs':sha(D/'standing/completion-legs.png') if (D/'standing/completion-legs.png').exists() else sha(D/'standing/completion-head-legs.png'),'views':parts,'metrics':reports,'standard':config['standard'],'targetHeads':config['targetHeads'],'ratioTolerance':config['ratioTolerance'],'proportionPass':all(abs(r['ratio']-config['targetHeads'])<=config['ratioTolerance'] for r in reports)}
(D/'assembly-completed.json').write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
assert all(r['visibleRgbDifferences']==0 and r['extraPixels']==0 for r in reports),reports
if not out['proportionPass']: raise SystemExit('裸头比例未达目标±0.08，先返工原画/裸头补全，不进入正式挂点。')
