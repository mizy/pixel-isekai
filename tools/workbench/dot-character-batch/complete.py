"""Complete only pixels hidden by other original parts. Source and semantic mask retained."""
from pathlib import Path
import sys
import json,hashlib
import numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import label,binary_dilation,binary_erosion,distance_transform_edt
D=Path(sys.argv[1]).resolve()
R=Path.cwd().resolve()
config=json.loads((D/'character.json').read_text())
V=R/'.verify/character-split'/config['id']
m=json.loads((V/'assembly.json').read_text())
source=np.array(Image.open(D/'standing/concept.png').convert('RGBA'))
sourceFG=np.frombuffer((V/'foreground.bin').read_bytes(),dtype=np.uint8).reshape(source.shape[:2])>0
head=np.array(Image.open(D/'standing/completion-head-legs.png').convert('RGBA'))
legs=np.array(Image.open(D/'standing/completion-legs.png').convert('RGBA')) if (D/'standing/completion-legs.png').exists() else head
garment=np.array(Image.open(D/'standing/completion-garment.png').convert('RGBA'))
hairRef=np.array(Image.open(D/'standing/completion-hair.png').convert('RGBA')) if (D/'standing/completion-hair.png').exists() else None
assert source.shape==head.shape==garment.shape==legs.shape, (source.shape,head.shape,garment.shape,legs.shape)
height,width=source.shape[:2]
dirs=['down','se','right','ne','up']
standardPath=R/'art-source/characters/references/profiles/standards/candidate'/config['standard']
standard=json.loads((standardPath/'rig.json').read_text())
near=[1,0,0,1,1]
parts={};reports=[]
def maskfg(a):
 rgb=a[:,:,:3].astype('int16')
 return ((rgb.max(2)-rgb.min(2)>12)|(rgb.max(2)<145))&(a[:,:,3]>128)
def largest(z):
 q,n=label(z);counts=np.bincount(q.ravel());counts[0]=0
 return q==counts.argmax() if counts.max()>0 else z
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def load_part(v,p,sx,ex):
 a=np.zeros((height,ex-sx,4),np.uint8);t=np.array(Image.open(V/v/(p['id']+'.png')).convert('RGBA'));y=p['y'];x=p['x']-sx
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
 blank=lambda:np.zeros((height,w,4),np.uint8)
 zero=np.zeros((height,w),bool)
 yx=np.indices((height,w));Y,X=yx
 owner=lambda k:visible.get(k,blank())[:,:,3]>0
 v_union=np.zeros((height,w),bool)
 for a in visible.values():v_union|=a[:,:,3]>0
 gapPixels=0
 if config.get('fillOriginalForegroundGaps'):
  gaps=sourceFG[:,start:end]&(~v_union)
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
 # Correct actual hairline outline ownership (not face pixels), preserving RGB.
 if 'face' in visible:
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
   f[skinPatch]=h[skinPatch];h[skinPatch]=0
   fringe&=~skinPatch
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
 full={k:a.copy() for k,a in visible.items()};hidden={k:zero.copy() for k in visible}
 def add(k,allowed,reference):
  if k not in full:full[k]=blank();hidden[k]=zero.copy()
  sel=allowed&(~owner(k))&(reference[:,:,3]>0)
  full[k][sel]=reference[sel];hidden[k]|=sel
 # Complete actual hair beneath an independently removable head accessory.
 if 'hat' in visible and hairRef is not None:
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
  nx,ny,nr,nb=crop(visible['neck']);neck={'x':nx+start,'y':ny,'width':nr-nx,'height':nb-ny}
 faceBox=next((p for p in m['parts'][d] if p['id']=='face'),None)
 chin=(faceBox['y']+faceBox['height']-1 if faceBox else neck['y']+4)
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
  assert top>=0 and left>=0 and left+ww<=w and endY<=height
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
   assert abs(fitWidth/ww-1)<=.15,(d,'source skull width outside standard tolerance',fitWidth,ww)
   art=np.array(Image.fromarray(old).resize((fitWidth,hh),Image.Resampling.LANCZOS))
   alpha=np.array(Image.fromarray((oldMask*255).astype('uint8')).resize((fitWidth,hh),Image.Resampling.LANCZOS))>=128
   art[:,:,3]=np.where(alpha,255,0)
   # Match existing original rim color only along the actual new exterior.
   if dark.any():art[alpha&(~binary_erosion(alpha,iterations=1))]=outline
   template=blank();template[top:top+hh,fitLeft:fitLeft+fitWidth]=art
  # Locally match the available original skin at the hidden hairline only.
  if 'face' in visible:
   f=visible['face'];fr,fg,fb=np.moveaxis(f[:,:,:3].astype('int16'),-1,0)
   fskin=(f[:,:,3]>0)&(fr>180)&(fg>120)&(fb>70)&(fr-fg>=12)&(fg-fb>=4)
   if fskin.any():
    dist,ind=distance_transform_edt(~fskin,return_indices=True);blend=(dist<=14)&owner('hair')&(template[:,:,3]>0)
    weights=(1-dist[blend]/14)[:,None];sample=f[ind[0][blend],ind[1][blend],:3].astype(float)
    template[blend,:3]=np.round(template[blend,:3]*(1-weights)+sample*weights).astype('uint8')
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
  assert scalpFraction>=.95 and (coveredFraction>=.95 or config.get('allowIdentityJawVariation')),(d,'canonical hidden scalp not inside original silhouette',scalpFraction,coveredFraction)
  add('face',desired&(owner('hair')|owner('hat')),template)
  constraint={'source':'existing standard alpha geometry + actual occlusion completion skin','headTarget':[left+start,top,ww,hh],'templateCoveredFraction':coveredFraction,'hiddenUpperScalpCoveredFraction':scalpFraction,'sourceContourFitWidth':fitWidth,'standardWidth':ww,'visibleFaceUntouched':True,'firstBaldBounds':[b0+start,t0,b1-b0,t1-t0]}
 else:add('face',bare&(owner('hair')|owner('hat')),hs)
 # Complete the original vest and skirt underneath the nearer arm using
 # the no-arm original-aligned edit. Leave visible pixels unchanged.
 arm=owner('sleeve'+str(n))|owner('hand'+str(n))
 coatP=next(p for p in m['parts'][d] if p['id']=='coat'); skirtP=next(p for p in m['parts'][d] if p['id']=='skirt');bootY=min(p['y'] for p in m['parts'][d] if p['id'].startswith('boot'));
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
 if d in ['se','ne']:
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
 # Native layer order for the rest sample: far limbs/legs, skirt, coat,
 # near arm/hand, neck, face and hair. All visible source ownership is
 # independent; hidden fills must be covered by later opaque original pixels.
 order=['leg'+str(far),'boot'+str(far),'leg'+str(n),'boot'+str(n),'sleeve'+str(far),'hand'+str(far),'skirt','coat','sleeve'+str(n),'hand'+str(n),'neck','face','hair','hat']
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
 reports.append({'dir':d,'visiblePixels':int(v_union.sum()),'recoveredOriginalForegroundPixels':gapPixels,'visibleRgbDifferences':rgbchanged,'extraPixels':extra,'iou':maskIoU,'bareHeadBounds':[fb[0]+start,fb[1],fb[2]-fb[0],fb[3]-fb[1]],'ratio':(foot-fb[1])/headHeight,'headHeight':headHeight,'headWidth':fb[2]-fb[0],'headConstraint':constraint,'sourceFeet':foot,'derived':derived,'hairlineReassigned':int(fringe.sum()),'hiddenPixels':sum(p['hidden'] for p in rec)})
 parts[d]={'start':start,'end':end,'foot':foot,'center':neck['x']+neck['width']/2,'neckY':neck['y']+(neck['height']*.35),'order':order,'parts':rec}
 (D/'preview').mkdir(exist_ok=True)
 canvas.save(D/'preview'/(d+'-reassembled.png'))
 print(reports[-1])
# Original and reassembled at identical crop, 2 rows.
board=Image.new('RGBA',(width,height*2),'#d8d8d8');board.alpha_composite(Image.fromarray(source),(0,0))
for d in dirs:
 p=parts[d];board.alpha_composite(Image.open(D/'preview'/(d+'-reassembled.png')).convert('RGBA'),(p['start'],height))
board.save(D/'preview/reassembled.png')
out={'schema':1,'source':sha(D/'standing/concept.png'),'mask':sha(D/'standing/semantic.png'),'completionHeadLegs':sha(D/'standing/completion-head-legs.png'),'completionGarment':sha(D/'standing/completion-garment.png'),'completionHair':sha(D/'standing/completion-hair.png') if hairRef is not None else None,'completionLegs':sha(D/'standing/completion-legs.png') if (D/'standing/completion-legs.png').exists() else sha(D/'standing/completion-head-legs.png'),'views':parts,'metrics':reports,'standard':config['standard'],'targetHeads':config['targetHeads'],'ratioTolerance':config['ratioTolerance'],'proportionPass':all(abs(r['ratio']-config['targetHeads'])<=config['ratioTolerance'] for r in reports)}
(D/'assembly-completed.json').write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
assert all(r['visibleRgbDifferences']==0 and r['extraPixels']==0 for r in reports),reports
if not out['proportionPass']: raise SystemExit('裸头比例未达目标±0.08，先返工原画/裸头补全，不进入正式挂点。')
