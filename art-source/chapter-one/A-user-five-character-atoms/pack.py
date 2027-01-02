"""Preserve the user-supplied sheets; adapt actual source pixels to the categorized native atlas."""
import json,sys,hashlib
from pathlib import Path
from PIL import Image,ImageDraw,ImageOps
import numpy as np
from scipy.ndimage import label,binary_dilation,distance_transform_edt,map_coordinates
R=Path(__file__).resolve().parent;REPO=R.parents[2];MAIN=Path(sys.argv[1])
D=['down','se','right','ne','up']
profiles=json.loads((R/'source/profiles.json').read_text());atoms=json.loads((R/'source/atoms.json').read_text())
COMMON=json.loads((MAIN/'public/assets/actors/parts/common.json').read_text());KIT=json.loads((MAIN/'public/assets/actors/catalog.json').read_text())
commonimg=Image.open(MAIN/'public/assets/actors/parts/common.webp').convert('RGBA')
slots={'face':'faces','hair':'hair','coat':'coats','skirt':'skirts','socks':'socks','shoes':'shoes'}
pages={s:Image.new('RGBA',(2048,2048))for s in slots};positions={s:[3,3,0]for s in slots};entry={s:[]for s in slots};seen={s:{}for s in slots}
record=[];recipes={};issues=[]
def trim(im):
 b=im.getbbox();assert b is not None;return im.crop(b)
def defringe(a):
 # Unmatte pale export fringes only where an opaque interior pixel is darker;
 # preserve white/silver materials and source alpha.
 alpha=a[:,:,3];inside=alpha>180
 dist=distance_transform_edt(inside)
 inner=(dist>=2.35)&(alpha>215)
 if not np.any(inner):return a
 _,ix=distance_transform_edt(~inner,return_indices=True)
 neighbor=a[ix[0],ix[1],:3].astype(float)
 rgb=a[:,:,:3].astype(float);bright=rgb.mean(2)-neighbor.mean(2)
 edge=(alpha>0)&(dist<2.35)
 fix=edge&((bright>24)&((rgb.max(2)-rgb.min(2))<100) | (alpha<120)&(bright>12))
 a[fix,:3]=np.rint(neighbor[fix]).astype('uint8')
 return a
def source(who,slot,d):
 p=R/'source'/who/slot/'directions'/f'{d}.png';im=Image.open(p).convert('RGBA');a=np.array(im)
 l,n=label(a[:,:,3]>96);cnt=np.bincount(l.ravel());cnt[0]=0;largest=int(cnt.argmax());assert cnt[largest]>200
 # Remove spillover from adjacent cell; retain nearby contiguous details.
 main=(l==largest);yy,xx=np.where(main);x0,x1=xx.min(),xx.max();y0,y1=yy.min(),yy.max()
 for k in np.where(cnt>8)[0]:
  if k==largest:continue
  yy2,xx2=np.where(l==k)
  if (xx2.min()>=x0-4 and xx2.max()<=x1+4 and yy2.min()>=y0-5 and yy2.max()<=y1+5): main|=l==k
 mask=binary_dilation(main,iterations=1)
 a[:,:,3]=np.where(mask,a[:,:,3],0);a[a[:,:,3]<8]=0
 if slot=='hair':
  w=(a[:,:,:3].min(2)>236)&(a[:,:,3]>96)
  ll,_=label(w);cc=np.bincount(ll.ravel());cc[0]=0
  remove=np.zeros(w.shape,bool)
  for k in np.where(cc>500)[0]:remove|=ll==k
  if who!='tower_scribe':
   rgb=a[:,:,:3];ww=(rgb.min(2)>200)&((rgb.max(2)-rgb.min(2))<45)&(a[:,:,3]>96);l2,_=label(ww);c2=np.bincount(l2.ravel());c2[0]=0
   for k in np.where(c2>5)[0]:remove|=l2==k
  if np.any(remove):
   remove=binary_dilation(remove,iterations=3 if who in ('tower_scribe','forest_scout','portal_keeper') else 1);a[remove,3]=0
   issues.append({'role':who,'slot':slot,'direction':d,'correction':'removed opaque white dummy face/ears using source pixel alpha mask','pixels':int(remove.sum())})
 if who=='portal_keeper' and slot=='coat':
  rgb=a[:,:,:3];white=(rgb.min(2)>215)&((rgb.max(2)-rgb.min(2))<35)&(a[:,:,3]>90)
  if np.any(white):
   a[binary_dilation(white,iterations=1),3]=0
   issues.append({'role':who,'slot':slot,'direction':d,'correction':'removed white dummy fill between blazer sleeves and torso','pixels':int(white.sum())})
 # Retain exact original source elsewhere, this is native working crop.
 a=defringe(a);im=trim(Image.fromarray(a));im.save(R/'working'/f'{who}-{slot}-{d}.png')
 return im
def put(slot,img,box,mode,**extra):
 img=img.convert('RGBA');key=hashlib.sha256(img.tobytes()+str(img.size).encode()).hexdigest()
 if key not in seen[slot]:
  x,y,rh=positions[slot]
  if x+img.width+3>2048:x=3;y+=rh+3;rh=0
  assert y+img.height+3<=2048,(slot,img.size,y)
  pages[slot].alpha_composite(img,(x,y));seen[slot][key]=[x,y,img.width,img.height]
  positions[slot]=[x+img.width+3,y,max(rh,img.height)]
 return {'uv':seen[slot][key],'box':[round(float(v),4) for v in box],'mode':mode,**extra}
def split_mask(im,poly,remove=False):
 a=np.array(im);h,w=a.shape[:2];m=Image.new('L',(w,h));draw=ImageDraw.Draw(m);draw.polygon([(round(x*(w-1)),round(y*(h-1)))for x,y in poly],fill=255)
 mask=np.array(m)>0;a[:,:,3]=np.where(~mask if remove else mask,a[:,:,3],0)
 if np.any(a[:,:,3]):return Image.fromarray(a)
 return None
def clipped(im,box):
 x0,y0,x1,y1=box;return trim(im.crop((max(0,round(x0*im.width)),max(0,round(y0*im.height)),min(im.width,round(x1*im.width)),min(im.height,round(y1*im.height)))))
def resize(im,wh):return im.resize((max(1,round(wh[0])),max(1,round(wh[1]))),Image.Resampling.LANCZOS)
def bones(body,d):
 b=json.loads((MAIN/'art-source/animation/rigs'/body/f'{d}.json').read_text())
 return {x['id']:x for x in b['parts']},b['rig']['bones']
def shape(body,d,slot):
 v=COMMON['views'][d]
 if body=='female':return v[slot][{'coat':'guild','skirt':'guild','socks':'navy','shoes':'guild'}[slot]]
 return KIT['views'][d][slot][{'coat':'shirt-forest','skirt':'roland','socks':'dot-balo-socks','shoes':'dot-balo-shoes'}[slot]]
def posebox(raw):return [-raw['pivot'][0],-raw['pivot'][1],raw['width'],raw['height']]
def shoes(who,body,d,img):
 ref=shape(body,d,'shoes'); result={}
 for b,p in ref.items():
  x,y,w,h=p['box'];floor=y+h
  # User source depicts real tall boot, so preserve shaft rather than compress it to an ankle shoe.
  H=min(213 if b.endswith('Boot') else 225, img.height*1.3)
  # Rig toe actual width, boot sole aligns exactly to existing foot bottom. Taller shaft stays on shin bone.
  new_w=max(w*.74,min(w*1.08,img.width/img.height*H*1.22))
  new_h=H;top=floor-new_h
  result[b]=put('shoes',img,[x+(w-new_w)/2,top,new_w,new_h],'boot',hideBelow=round(top+7,3))
 return result
def socks(who,body,d,img,raw_slot):
 ref=shape(body,d,'socks');result={}
 # Source shorts/trousers and socks are not one rigid skirt. Preserve real paired leg halves
 # where two legs are visible. Use source profile side crop for overlapping views.
 pair=(who in ['tower_scribe','market_perfumer','portal_keeper'])
 sides={}
 if pair and d in ['down','se','up','ne']:
  halves=[clipped(img,(0,0,.52,1)),clipped(img,(.48,0,1,1))]
  if min(h.width*h.height for h in halves)>200:sides={'near':halves[0],'far':halves[1]}
 for b,p in ref.items():
  side='near' if b.startswith('near') else 'far';i=sides.get(side,img)
  box=p['box'].copy()
  if body=='male':box=[box[0]+box[2]*.06,box[1],box[2]*.88,box[3]]
  if who in ('forest_scout','tower_scribe'):
   # Supplied calf guard is a single shell, not a complete leg; retain the existing real leg stocking
   # as an underlay and composite the original shell only on the appropriate leg/boot zone.
   xx,yy,ww,hh=p['uv'];base=commonimg.crop((xx,yy,xx+ww,yy+hh)).convert('RGBA')
   if who=='tower_scribe':
    i=clipped(img,(0,0,1,.69))
   if b.endswith('Boot') or d in ['down','up']:
    height=int(base.height*(.66 if b.endswith('Boot') else .38));new=resize(i,(base.width*.88,height))
    y=max(0,base.height-height-(15 if b.endswith('Boot') else 45));base.alpha_composite(new,((base.width-new.width)//2,y))
   result[b]=put('socks',base,box,'replace');continue
  if d not in ['down','up']:i=clipped(i,(0,.43,1,1)) if b.endswith('Boot') else clipped(i,(0,0,1,.57))
  result[b]=put('socks',i,box,'replace')
 return result
def hair_occlusion(who,body,d,img,box):
 if who not in ('portal_keeper','market_perfumer','forest_scout','tower_scribe') or d not in ('down','se','right'):return img
 if who in ('forest_scout','tower_scribe') and d=='right':return img
 face=Image.open(R/'working'/f'{who}-face-{d}.png').convert('RGBA')
 # Body-specific head box in logical units; hair factor is already normalized for the shared runtime.
 i=D.index(d);f=1 if body=='female' else 1.16
 fx,fy,fw,fh=fb[i] if body=='female' else [male_cent[i]-male_width[i]/2,-347,male_width[i],350]
 hx,hy,hw,hh=[v*f for v in box];a=np.array(img).astype(float);h,w=a.shape[:2]
 x=hx+np.linspace(0,hw,w);y=hy+np.linspace(0,hh,h)
 alpha=np.array(face)[:,:,3]/255.
 X=np.broadcast_to((x-fx)/fw*(alpha.shape[1]-1),(h,w));Y=np.broadcast_to(((y-fy)/fh*(alpha.shape[0]-1))[:,None],(h,w))
 cover=map_coordinates(alpha,[Y,X],order=1,mode='constant',cval=0)
 # In front protect lower facial features; in profile clear only the far-side occluded lock.
 if d=='down':
  half=(65 if who=='forest_scout' else 73 if who=='tower_scribe' else 80) if body=='female' else 104
  horizontal=np.clip((half-np.abs(x))/20,0,1)
  vertical=np.clip((y+((125 if who=='forest_scout' else 145) if body=='female' else 174))/28,0,1)
 else:
  horizontal=np.clip((x-(22 if body=='female' else -7))/25,0,1)
  vertical=np.clip((y+(152 if body=='female' else 177))/27,0,1)
 a[:,:,3]*=1-cover*vertical[:,None]*horizontal[None,:]
 return Image.fromarray(defringe(np.uint8(np.rint(np.clip(a,0,255)))))
def portal_vest_lining(img,d):
 # Original Qwen source uses a feminine deep-cut jacket. Preserve the original source, but
 # close its central chest opening with its own violet inner fabric in this male fit candidate.
 if d in ('ne','up'):return img
 a=np.array(img).astype(float);h,w=a.shape[:2];y=np.arange(h)[:,None]/h
 r,g,b=a[:,:,0],a[:,:,1],a[:,:,2]
 m=(a[:,:,3]>96)&(r>146)&(g>105)&(b<g+14)&(r>g+14)&(y>.13)&(y<.46)
 # Use texture colour sampled from the actual purple waistcoat, preserve source luminance variations.
 fabric=np.array([77.,48.,128.])
 light=np.clip((r-200)*.18,-14,14)
 a[m,:3]=np.clip(fabric[None,:]+light[m,None],0,255)
 return Image.fromarray(np.uint8(np.rint(a)))
def coat(who,body,d,img):
 c=shape(body,d,'coat');raw,_=bones(body,d);result={}
 if who in ['market_perfumer','portal_keeper']:
  # Separate attached source sleeves with direction-aware alpha masks, retaining original raw.
  # Remove baked shoulder/arm artwork from the body candidate. Polygon positions are
  # measured against the five actual supplied coat cells; full originals are unchanged.
  if who=='portal_keeper':img=portal_vest_lining(img,d)
  if d in ['down','up','ne']:
   if who=='portal_keeper':
    ls=[(0,.08),(.25,.08),(.26,.30),(.31,.55),(.24,.78),(.22,.86),(0,.86)]
    cp=[(.28,0),(.72,0),(.78,.13),(.75,.36),(.70,.61),(.77,.81),(.86,1),(.14,1),(.23,.81),(.30,.61),(.25,.36),(.22,.13)]
   else:
    ls=[(0,.17),(.22,.17),(.32,.36),(.25,.48),(.17,.52),(0,.52)]
    cp=[(.25,0),(.75,0),(.78,.25),(.78,.42),(.69,.60),(.86,1),(.14,1),(.31,.60),(.22,.42),(.22,.25)]
   rs=[(1-x,y)for x,y in ls];sleeves=[split_mask(img,ls),split_mask(img,rs)];core=split_mask(img,cp)
  else:
   if who=='portal_keeper':
    poly=[(0,0),(.38,0),(.44,.17),(.44,.35),(.31,.66),(.23,.90),(0,.98)]
    cp=[(.25,0),(.90,0),(1,.28),(.91,.52),(.82,.75),(.93,1),(.16,1),(.31,.59),(.43,.28)]
   else:
    poly=[(0,.10),(.40,.10),(.49,.27),(.47,.45),(.26,.52),(0,.52)]
    cp=[(.2,0),(.91,0),(1,.35),(.93,.48),(.75,.62),(.93,1),(.02,1),(.35,.6),(.45,.40),(.44,.20)]
   near=split_mask(img,poly);sleeves=[near,near];core=split_mask(img,cp)
  if core is None or any(s is None for s in sleeves):raise ValueError((who,d,'sleeve split empty'))
  core=trim(core)
 else:core=img;sleeves=None
 # Use current body anchor, underlying factory raw skin for open/sleeveless designs.
 box=c['body']['box'].copy()
 if body=='female':
  # User cropped bodice is narrow; scale to the real torso width, cover shoulder seams and waistband.
  w=box[2]*(1.07 if who=='market_perfumer' else 1.00);box=[box[0]+(box[2]-w)/2,-7,w,245]
  result['body']=put('coat',core,box,'over')
 else:
  # Tailor the Qwen coat texture to the existing male torso contour: maintain
  # the lapels/vest and preserve longer skirt tails, rather than the original
  # strongly shaped feminine side silhouette. Use the native male alpha, not
  # painted geometry; fill uncovered interior from nearest actual source texel.
  bp=MAIN/'art-source/actor-parts/bodies'/body/d
  bx,by,bw,bh=json.loads(bp.with_suffix('.json').read_text())['body']
  base=Image.open(bp.with_suffix('.png')).convert('RGBA').crop((bx,by,bx+bw,by+bh))
  x0,y0,x1,y1=base.getbbox();extra=28
  mapped=Image.new('RGBA',(bw,bh+extra))
  mapped.alpha_composite(resize(core,(x1-x0,y1-y0+extra)),(x0,y0))
  A=np.array(mapped);M=np.array(base)[:,:,3]
  # Original torso alpha provides a real male silhouette above hip seam.
  cut_y=max(y0,y1-25)
  target=np.zeros(A.shape[:2],dtype=np.uint8);target[:bh]=M
  target[cut_y:]=A[cut_y:,:,3]
  good=A[:,:,3]>120
  _,indices=distance_transform_edt(~good,return_indices=True)
  near=A[indices[0],indices[1],:3]
  missing=(target>20)&(A[:,:,3]<130);A[missing,:3]=near[missing];A[:,:,3]=target
  result['body']=put('coat',Image.fromarray(A),[-raw['body']['pivot'][0],-raw['body']['pivot'][1],bw,bh+extra],'replace')
 if sleeves:
  for idx,b in enumerate(['farArm','nearArm']):
   sleeve=trim(sleeves[idx])
   if who=='market_perfumer':
    p=c[b];box=p['box'];result[b]=put('coat',sleeve,box,'over')
   else:
    # Sleeve seam on separately moving upper arm and forearm; preserve a glove-free hand via underlay.
    upper=clipped(sleeve,(0,0,1,.58));lower=clipped(sleeve,(0,.42,1,1));p=c[b];box=p['box'];w=box[2]*.86
    result[b]=put('coat',upper,[box[0]+(box[2]-w)/2,box[1],w,box[3]],'replace')
    hb=b.replace('Arm','Hand');rp=raw[hb];bb=posebox(rp)
    # Existing actual hand texture establishes the wrist and elbow, with the source sleeve
    # covering its upper forearm. Use that hand alpha to close sleeve seam, no exposed wedge.
    basepath=MAIN/'art-source/actor-parts/bodies'/body/d
    bx,by,bw,bh=json.loads(basepath.with_suffix('.json').read_text())[hb]
    hand=Image.open(basepath.with_suffix('.png')).convert('RGBA').crop((bx,by,bx+bw,by+bh))
    x0,y0,x1,y1=hand.getbbox();handw=x1-x0;handh=y1-y0
    upper_h=int(handh*.74);wid=min(hand.width,max(handw+15,round(handw*1.13)));xx=max(0,min(hand.width-wid,round((x0+x1-wid)/2)))
    yy=max(0,y0-4);hh=min(hand.height-yy,upper_h+5)
    patch=resize(lower,(wid,hh));cover=Image.new('RGBA',hand.size);cover.alpha_composite(patch,(xx,yy))
    # Fill only residual underlying actual forearm pixels with continuous dark source fabric.
    ha=np.array(hand);ca=np.array(cover);yygrid=np.arange(hand.height)[:,None]
    missing=(ha[:,:,3]>80)&(ca[:,:,3]<180)&(yygrid<y0+upper_h-5)
    ins=lower.crop((max(0,int(lower.width*.31)),max(0,int(lower.height*.15)),max(1,int(lower.width*.70)),max(1,int(lower.height*.65))))
    tex=np.array(resize(ins,hand.size));ca[missing,:3]=tex[missing,:3];ca[missing,3]=ha[missing,3]
    hand.alpha_composite(Image.fromarray(ca));result[hb]=put('coat',hand,bb,'replace')
  issues.append({'role':who,'slot':'coat','direction':d,'correction':'split actual source sleeve masks into native arm bones'})
 return result
fb=[[-139,-298,278,310],[-113,-299,258,311],[-95,-299,250,311],[-115,-298,247,310],[-130,-299,260,311]]
male_cent=[3.5,6,7,19,-1];male_width=[334,321,333,325,335]
for profile in profiles:
 who=profile['id'];body=profile['body'];name=profile['name'];recipes[who]={'body':body,'slots':{}}
 for oldslot in atoms[who]:
  slot='socks' if who=='portal_keeper' and oldslot=='skirt' else oldslot
  vid='zip-'+who.replace('_','-')+'-'+slot;views={}
  for i,d in enumerate(D):
   img=source(who,oldslot,d)
   if oldslot=='face':
    box=fb[i] if body=='female' else [male_cent[i]-male_width[i]/2,-347,male_width[i],350]
    views[d]={'head':put(slot,img,box,'replace')}
   elif oldslot=='hair':
    # Actual source length and fit are preserved; user-provided source is lower native resolution.
    w=[326,310,312,315,310][i] if body=='female' else [374,365,372,372,370][i]
    if who=='tavern_singer':h=[428,426,430,430,423][i]
    elif who=='tower_scribe':h=[400,402,405,406,409][i]
    elif who=='market_perfumer':h=[320,322,320,322,324][i]
    elif who=='forest_scout':h=[306,306,311,312,312][i]
    else:h=[344,344,345,348,348][i]
    center=[0,9,14,0,0][i] if body=='female' else male_cent[i]
    top=-333 if body=='female' else -384
    f=1 if body=='female' else 1.16
    box=[(center-w/2)/f,top/f,w/f,h/f];img=hair_occlusion(who,body,d,img,box);img.save(R/'working'/f'{who}-hair-{d}-bound.png');views[d]={'head':put(slot,img,box,'over')}
   elif oldslot=='coat':views[d]=coat(who,body,d,img)
   elif oldslot=='skirt' and slot=='skirt':
    p=shape(body,d,'skirt')['skirt'];box=p['box'].copy()
    box[3]={'tavern_singer':337,'tower_scribe':218,'market_perfumer':165,'forest_scout':121}[who]
    box[2]*=1.02 if who=='tavern_singer' else .92 if who=='tower_scribe' else .94 if who=='forest_scout' else 1.0
    views[d]={'skirt':put(slot,img,box,'replace')}
   elif slot=='socks':views[d]=socks(who,body,d,img,oldslot)
   elif slot=='shoes':views[d]=shoes(who,body,d,img)
  # Source UV/texture stays intact. Apply measured native fit only to the two calibrated socks.
  fit_file=R/'sock-fit-overrides.json'
  if fit_file.exists():
   fit=json.loads(fit_file.read_text()).get('targets',{}).get(vid)
   if fit:
    for direction,bones in fit.items():
     for bone,measurement in bones.items():
      assert views[direction][bone]['box']==measurement['before'],(vid,direction,bone,'source binding drift')
      views[direction][bone]['box']=measurement['after']
  entry[slot].append({'slot':slot,'id':vid,'name':name+'·'+{'face':'脸型','hair':'发型','coat':'上衣','skirt':'裙/腰衣','socks':'裤袜/腿部','shoes':'鞋靴'}[slot],'views':views})
  recipes[who]['slots'][slot]=vid;record.append({'role':who,'sourceSlot':oldslot,'nativeSlot':slot,'id':vid,'sourceViews':5,'totalBoneBindings':sum(map(len,views.values()))})
for slot,folder in slots.items():
 assert entry[slot]
 x,y,rh=positions[slot];page=pages[slot].crop((0,0,2048,y+rh+3));dest=REPO/'art-source/actor-parts'/folder;dest.mkdir(exist_ok=True)
 page.save(dest/'user-five-npc-atoms.png',optimize=True)
 (dest/'user-five-npc-atoms.json').write_text(json.dumps(entry[slot],ensure_ascii=False,indent=2)+'\n')
 print(slot,len(entry[slot]),page.size)
(R/'candidate-recipes.json').write_text(json.dumps(recipes,ensure_ascii=False,indent=2)+'\n')
(R/'source-map.json').write_text(json.dumps({'scope':'original user zip 28 atoms, no invented new source; current native mapped candidates, some asymmetric markers remain source-only mirrored by runtime','sourceSlots':record,'corrections':issues},ensure_ascii=False,indent=2)+'\n')
print('total normalized',len(record),'bindings',sum(r['totalBoneBindings']for r in record))
