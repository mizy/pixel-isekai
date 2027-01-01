"""Independent projected/contact shadows, derived from the actual caster alpha.
Ground receiver is separate. The original texture, pivot and pose are not changed."""
from pathlib import Path
from PIL import Image,ImageFilter,ImageDraw
import numpy as np, json,hashlib,math
r=Path(__file__).parent;old=r.parent/'dot-interior-atoms-20270101'
assets=json.loads((old/'asset-manifest.json').read_text())['items']
oldKit=json.loads((old/'kit.json').read_text())['kit']
sources=[x for x in oldKit['sources'] if x['id'] in {a['id'] for a in assets}]
D=4;S=64*D;fy=58*D;pad=8*D;W=H=96*D
# Material/physical footprint presets; normalized logical-screen light direction
# is upper-left to lower-right, not a world-space light claim.
spec={
 'writing-desk':(.31,.19,7,0.30,0.36), 'spindle-chair':(.27,.16,5,0.27,0.35),
 'cream-sideboard':(.30,.18,7,0.29,0.34), 'arch-bookcase':(.32,.19,7,0.29,0.35),
 'ivory-fern':(.28,.18,6,0.27,0.40), 'wildflower-vase':(.23,.16,3,0.25,0.39),
 'glazed-jars':(.23,.16,5,0.24,0.37), 'embroidered-runner':(.025,.02,1,0.17,0.22)}
# Retain original caster alpha; blur is actual shading-layer creation, no re-painting source.
def alphaRGBA(mask,color=(32,37,49)):
 z=Image.new('RGBA',mask.size,(*color,0));z.putalpha(mask);return z
def scaled(mask,a):return mask.point(lambda x:round(x*a))
def cap(mask):return Image.fromarray(np.clip(mask,0,255).astype(np.uint8),'L')
def save_mask(slug,kind,mask):
 # Crop whole logical pixels, keep explicit offset relative to untouched original 64x64.
 a=np.array(mask);ys,xs=np.where(a>=1);assert len(xs)>10
 x0=xs.min()//D*D; y0=ys.min()//D*D; x1=math.ceil((xs.max()+1)/D)*D;y1=math.ceil((ys.max()+1)/D)*D
 p=alphaRGBA(mask.crop((x0,y0,x1,y1)))
 box=[int((x0-pad)//D),int((y0-pad)//D),int((x1-x0)//D),int((y1-y0)//D)]
 file=f'shadows/{slug}-{kind}-4x.png';p.save(r/file);p.resize((box[2],box[3]),Image.Resampling.LANCZOS).save(r/f'shadows/{slug}-{kind}-1x.png')
 ref=f'dot-shdw-{slug}-{kind[0]}'+('a' if kind=='cast' else 'o');sources.append(dict(id=ref,label=f'{slug} {kind} 独立阴影',group='已有家具 · 可选独立阴影层',slot='shadow-'+kind,material='透明光照遮蔽',source=f'art-source/scene-kit-v1/{r.name}/{file}'))
 return dict(ref=ref,rect=box,art4x=file,art1x=f'shadows/{slug}-{kind}-1x.png',peakAlpha=int(a.max()),centroid=[float(((xs-pad)/D).mean()),float(((ys-pad)/D).mean())])
records={}
for item in assets:
 slug=item['id'][4:]; ax,ay,depth,opacity,contactOpacity=spec[slug]
 texture=old/item['art4x'];im=Image.open(texture).convert('RGBA');alpha=im.getchannel('A');a=np.array(alpha).astype(float)
 yy,xx=np.where(a>96);xmin,xmax=int(xx.min()),int(xx.max()+1)
 # Actual receiver-space contact footprint from the bottom-most opaque caster rows.
 # Preserve the separate front feet of desk/chair/shelf, narrow pot/ceramic base.
 near=a[max(0,fy-9*D):fy+1,:].max(axis=0)/255
 xs=np.where(near>.3)[0];assert len(xs)>5
 footL,footR=xs.min(),xs.max();center=(footL+footR)/2+pad
 # Soft broad ambient contact under object's base; pressure concentrated at actual opaque feet.
 Y,X=np.mgrid[:H,:W];rx=max(2*D,(footR-footL)/2);ry=depth*D*.55
 broad=np.exp(-((X-center)/(rx*.91+1))**4*.75-((Y-(fy+pad-depth*D*.24))/(ry+1))**2*.85)
 near2=np.zeros(W);near2[pad:pad+S]=near
 tight=near2[None,:]*np.exp(-((Y-(fy+pad))/(1.25*D+1))**2*.9)
 contact=cap((broad*.38+tight*.75)*255*contactOpacity)
 contact=contact.filter(ImageFilter.GaussianBlur(.65*D))
 if slug=='embroidered-runner':
  # Flat fabric has only thin hem contact; do not create a tall cast.
  cast=Image.new('L',(W,H));cast.paste(alpha,(pad+2*D,pad+1*D));cast=scaled(cast.filter(ImageFilter.GaussianBlur(.55*D)),opacity)
  contact=Image.new('L',(W,H));contact.paste(alpha,(pad,pad+D//2));contact=scaled(contact.filter(ImageFilter.GaussianBlur(.5*D)),contactOpacity)
 else:
  # Inverse affine maps the actually painted upright shape to the floor.
  # x' = x + ax*(footY-y) + pad, y' = footY + ay*(footY-y) + pad.
  # A short soft penumbra widens at the end and retains a dark contact.
  cast=alpha.transform((W,H),Image.Transform.AFFINE,(1,-ax/ay,-pad+(ax/ay)*(fy+pad),0,-1/ay,fy+(fy+pad)/ay),resample=Image.Resampling.BICUBIC)
  cast=scaled(cast.filter(ImageFilter.GaussianBlur(1.0*D)),opacity)
 A=save_mask(slug,'cast',cast);B=save_mask(slug,'contact',contact)
 assert A['peakAlpha']>15 and B['peakAlpha']>15
 if slug!='embroidered-runner': assert A['centroid'][0]>B['centroid'][0],(slug,A['centroid'],B['centroid'])
 records[item['id']]=dict(id=item['id'],name=item['name'],caster=item['art4x'],casterSha256=hashlib.sha256(texture.read_bytes()).hexdigest(),anchor=item['anchor'],cast=A,contact=B,lightDirection=[-1,-1],projectedOffset=[ax,ay],groundDepth=depth,receiver='surface under atom; same placement box')
# Wall base AO is a separate optional receiver-space strip, not a light effect on raw artwork.
w,h=240*D,8*D;y=np.arange(h);line=np.exp(-((y-2*D)/(3.5*D))**2)*38
wall=np.tile(line[:,None],(1,w));wm=alphaRGBA(cap(wall));wm.save(r/'shadows/wall-base-4x.png');wm.resize((240,8),Image.Resampling.LANCZOS).save(r/'shadows/wall-base-1x.png')
sources.append(dict(id='dot-wall-base-shadow',label='墙脚接触遮蔽',group='室内 · 可选阴影层',slot='wall-shadow',material='透明光照遮蔽',source=f'art-source/scene-kit-v1/{r.name}/shadows/wall-base-4x.png'))
mods=[]
for base in [x for x in oldKit['modules'] if x['id'] in ['dot-reading-nook','dot-resident-study']]:
 original=base['parts'];new=[];walladded=False
 for layer in original:
  ref=layer['ref']
  if ref in records:
   if not walladded:
    new.append(dict(ref='dot-wall-base-shadow',box=[0,1.91,10,.30],swap=False));walladded=True
   x,y,w,h=layer['box'];assert w==h
   for kind in ['cast','contact']:
    rec=records[ref][kind];dx,dy,sw,sh=rec['rect'];box=[x+dx*w/64,y+dy*h/64,sw*w/64,sh*h/64]
    assert min(box)>-1e-7 and box[0]+box[2]<=base['w']+1e-7 and box[1]+box[3]<=base['h']+1e-7,(ref,kind,box)
    new.append(dict(ref=rec['ref'],box=box,swap=False))
  new.append(layer)
 plantRefs={'dot-ivory-fern','dot-wildflower-vase',records['dot-ivory-fern']['cast']['ref'],records['dot-wildflower-vase']['cast']['ref']}
 for variant,parts in [('off',original),('on',new),('motion',[q for q in new if q['ref'] not in plantRefs])]:
  out=dict(base);out.update(id=base['id']+'-shadow-'+variant,label=base['label']+(' · 无投影' if variant=='off' else ' · 有投影' if variant=='on' else ' · 实际动态基底'),parts=parts)
  mods.append(out)
 assert [x for x in new if not x['ref'].startswith('dot-shdw-') and x['ref']!='dot-wall-base-shadow']==original
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='repair: original 8 furniture, 16 independent lighting masks and wall AO, NOT new scene atom count',light='upper-left, shadows cast lower-right; contact and cast separate',items=list(records.values())),ensure_ascii=False,indent=2)+'\n')
(r/'kit.json').write_text(json.dumps(dict(schema=1,seed=20270104,groups=[],kit=dict(sources=sources,modules=mods)),ensure_ascii=False,indent=2)+'\n')
print('8 contact/cast pairs; 2 actual off/on rooms and exact motion bases, unchanged geometry')
