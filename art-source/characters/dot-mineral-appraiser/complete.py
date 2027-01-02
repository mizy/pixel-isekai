"""Complete only pixels hidden by other original parts. Source and semantic mask retained."""
from pathlib import Path
import json,hashlib
import numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import label,binary_dilation,distance_transform_edt
D=Path(__file__).resolve().parent
R=D.parents[2]
V=R/'.verify/character-split/dot-mineral-appraiser'
m=json.loads((V/'assembly.json').read_text())
source=np.array(Image.open(D/'standing/concept.png').convert('RGBA'))
head=np.array(Image.open(D/'standing/completion-head-legs.png').convert('RGBA'))
legs=np.array(Image.open(D/'standing/completion-legs.png').convert('RGBA'))
garment=np.array(Image.open(D/'standing/completion-garment.png').convert('RGBA'))
assert source.shape==head.shape==garment.shape==legs.shape
height,width=source.shape[:2]
dirs=['down','se','right','ne','up']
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
 far=1-near[i];n=near[i]
 # Correct actual hairline outline ownership (not face pixels), preserving RGB.
 if 'face' in visible:
  f=visible['face'];h=visible['hair'];r,g,b=src[:,:,0],src[:,:,1],src[:,:,2]
  fringe=(f[:,:,3]>0)&binary_dilation(h[:,:,3]>0,iterations=3)&(Y<210)&(r<183)&(g<133)&(b<108)
  h[fringe]=f[fringe];f[fringe]=0
 else:fringe=zero.copy()
 full={k:a.copy() for k,a in visible.items()};hidden={k:zero.copy() for k in visible}
 def add(k,allowed,reference):
  if k not in full:full[k]=blank();hidden[k]=zero.copy()
  sel=allowed&(~owner(k))&(reference[:,:,3]>0)
  full[k][sel]=reference[sel];hidden[k]|=sel
 # Crown and neck remain original-anchored. The bald completion is limited
 # to the actual hair-covered region; no new pixel is allowed outside it.
 neck=next(p for p in m['parts'][d] if p['id']=='neck')
 chin=[307,310,311,308,306][i]
 bare=largest(H&(Y<=chin)&(Y>65))
 add('face',bare&owner('hair'),hs)
 # Complete the original vest and skirt underneath the nearer arm using
 # the no-arm original-aligned edit. Leave visible pixels unchanged.
 arm=owner('sleeve'+str(n))|owner('hand'+str(n))
 add('coat',G&arm&(Y>=310)&(Y<491),gs)
 add('skirt',G&(arm|owner('coat'))&(Y>=467)&(Y<=690),gs)
 # Full trousers are opaque clothing. Separate legs at the actual vertical
 # medial seam in the source garment, and preserve all original visible tights.
 rgb=ls[:,:,:3].astype('int16');L=maskfg(ls)
 pants=L&(Y>=470)&(Y<=758)&(rgb[:,:,2]>rgb[:,:,0]+2)&(rgb[:,:,2]>rgb[:,:,1]+3)&(rgb.max(2)<133)
 # Include outline pixels contiguous with actual navy cloth, not the grey backdrop.
 pants=binary_dilation(pants,iterations=2)&L&(Y>=470)&(Y<=758)
 # In front/diagonal/back, use the midpoint of the observed two lower legs.
 if d=='right':
  add('leg0',pants&(owner('skirt')|owner('coat')|owner('hand0')),ls)
 else:
  p0=next(p for p in m['parts'][d] if p['id']=='leg0')
  p1=next(p for p in m['parts'][d] if p['id']=='leg1')
  cut=(p0['x']+p0['width']+p1['x'])/2-start
  # oblique hips trend slightly towards the source neck relative to lower legs.
  upper=(neck['x']+neck['width']/2-start)
  boundary=cut+(upper-cut)*np.clip((680-Y)/210,0,1)
  allowed=(owner('skirt')|owner('coat')|owner('hand0')|owner('hand1'))
  add('leg0',pants&allowed&(X<boundary),ls)
  add('leg1',pants&allowed&(X>=boundary),ls)
 # Fill the obscured far sleeve from the symmetric homologous original near
 # sleeve. Never invent visible colour outside the original coat silhouette.
 if d in ['se','ne']:
  k='sleeve'+str(far);other='sleeve'+str(n)
  a=full[other];box=crop(a);b=crop(full[k]);img=np.array(Image.fromarray(a[box[1]:box[3],box[0]:box[2]]).transpose(Image.Transpose.FLIP_LEFT_RIGHT))
  target=blank();cx=(b[0]+b[2])//2;cy=b[1];dx=cx-img.shape[1]//2
  target[cy:cy+img.shape[0],dx:dx+img.shape[1]]=img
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
 order=['leg'+str(far),'boot'+str(far),'leg'+str(n),'boot'+str(n),'sleeve'+str(far),'hand'+str(far),'skirt','coat','sleeve'+str(n),'hand'+str(n),'neck','face','hair']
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
 reports.append({'dir':d,'visiblePixels':int(v_union.sum()),'visibleRgbDifferences':rgbchanged,'extraPixels':extra,'iou':maskIoU,'bareHeadBounds':[fb[0]+start,fb[1],fb[2]-fb[0],fb[3]-fb[1]],'ratio':(foot-fb[1])/headHeight,'headHeight':headHeight,'headWidth':fb[2]-fb[0],'sourceFeet':foot,'derived':derived,'hairlineReassigned':int(fringe.sum()),'hiddenPixels':sum(p['hidden'] for p in rec)})
 parts[d]={'start':start,'end':end,'foot':foot,'center':neck['x']+neck['width']/2,'order':order,'parts':rec}
 (D/'preview').mkdir(exist_ok=True)
 canvas.save(D/'preview'/(d+'-reassembled.png'))
 print(reports[-1])
# Original and reassembled at identical crop, 2 rows.
board=Image.new('RGBA',(1774,1774),'#d8d8d8');board.alpha_composite(Image.fromarray(source),(0,0))
for d in dirs:
 p=parts[d];board.alpha_composite(Image.open(D/'preview'/(d+'-reassembled.png')).convert('RGBA'),(p['start'],887))
board.save(D/'preview/reassembled.png')
out={'schema':1,'source':sha(D/'standing/concept.png'),'mask':sha(D/'standing/semantic.png'),'completionHeadLegs':sha(D/'standing/completion-head-legs.png'),'completionGarment':sha(D/'standing/completion-garment.png'),'completionLegs':sha(D/'standing/completion-legs.png'),'views':parts,'metrics':reports}
(D/'assembly-completed.json').write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
assert all(r['visibleRgbDifferences']==0 and r['extraPixels']==0 for r in reports),reports
