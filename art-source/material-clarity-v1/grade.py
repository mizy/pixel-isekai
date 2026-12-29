"""World-scale material grade for original 4x textures.

Reads an existing authored atlas and its unchanged rig. Preserves every alpha,
part rectangle, pivot and pixel outside explicit part rectangles. No geometry,
procedural effects, new shadows, hit animation or renderer change.
"""
from pathlib import Path
from PIL import Image, ImageFilter
import argparse,hashlib,json,math
p=argparse.ArgumentParser()
p.add_argument('kind',choices=['stone_guardian','faceless_puppet','bandit_leader'])
p.add_argument('--input',type=Path)
p.add_argument('--output',type=Path,required=True)
p.add_argument('--profile',choices=['v1','v2'],default='v1')
a=p.parse_args()
root=Path(__file__).resolve().parent.parent/'creatures'/a.kind
src=a.input or root/'parts.png'
rig=json.loads((root/'creature.json').read_text())
im=Image.open(src).convert('RGBA');out=im.copy()
def lum(v):return 0.2126*v[0]+0.7152*v[1]+0.0722*v[2]
def clamp(v):return int(max(0,min(255,round(v))))
def percent(v,t):return sorted(v)[min(len(v)-1,round(t*(len(v)-1)))]
def material(name):
 if any(s in name for s in ('shadow','strings','cord','rift')):return 'fine'
 if a.kind=='stone_guardian':
  return 'luminous' if 'core' in name else 'stone'
 if a.kind=='faceless_puppet':
  if 'mask' in name:return 'porcelain'
  return 'cloth' if any(s in name for s in ('mantle','waist')) else 'wood'
 if any(s in name for s in ('blade','guard')):return 'steel'
 if any(s in name for s in ('bandana','scarf','mantle')):return 'cloth'
 return 'leather'
# Contrast amount, saturation, grade direction and underpaint edge strength.
profiles={'fine':(1.0,1.08,7,0),'luminous':(1.12,1.18,8,5),
 'stone':(1.23,1.15,8,19),'porcelain':(1.20,1.02,13,30),
 'wood':(1.24,1.15,9,27),'cloth':(1.25,1.28,10,23),
 'steel':(1.24,1.03,10,23),'leather':(1.23,1.19,11,25)}
# V2 groups existing authored surfaces by material, not by an arbitrary outline.
# Large value group changes are visible after native world-scale minification.
# Residual colour from the original is preserved; fine/transparent cords unchanged.
def v2_profile(n,typ):
 if typ=='fine': return (None,1,1,0,0,(0,0,0))
 if a.kind=='stone_guardian':
  if 'core' in n:return (185,1.45,.80,4,12,(-32,15,12))
  if 'plaque' in n:return (159,1.28,1.00,6,20,(25,2,-25))
  if any(x in n for x in ['waist','boot','fist']):return (137,1.22,.70,5,18,(10,5,-8))
  return (174,1.20,.60,4,17,(14,7,-9))
 if a.kind=='bandit_leader':
  if typ=='cloth':return (140,1.25,1.12,2,16,(35,-3,-7))
  if typ=='steel':return (176,1.20,.55,4,23,(-7,3,12))
  if any(x in n for x in ['head','ear','palm','fist','forearm']):return (167,1.15,.80,3,17,(8,5,-5))
  if any(x in n for x in ['boot','thigh','waist']):return (122,1.20,.82,2,19,(8,2,-5))
  return (154,1.20,.83,3,15,(12,4,-8))
 if typ=='porcelain':return (228,1.15,.64,1,27,(1,0,-2))
 if typ=='cloth':return (144,1.20,.70,0,19,(3,-8,27))
 if any(x in n for x in ['bar','collar','chest']):return (173,1.18,.73,1,22,(10,3,-10))
 return (180,1.14,.85,1,19,(12,4,-10))
reports=[]
for n,b in rig['parts'].items():
 if n=='shadow':continue
 rect=(b['x'],b['y'],b['x']+b['width'],b['y']+b['height'])
 tile=im.crop(rect);alpha=tile.getchannel('A')
 mask=alpha.point(lambda v:255 if v>=48 else 0)
 interior=mask.filter(ImageFilter.MinFilter(5))
 core=mask.filter(ImageFilter.MinFilter(9))
 pix=list(tile.getdata());m=list(mask.getdata());inside=list(interior.getdata());solid=list(core.getdata())
 mids=[lum(x) for x,k in zip(pix,inside) if k and x[3]>170]
 if len(mids)<10:mids=[lum(x) for x in pix if x[3]>100]
 if len(mids)<4:continue
 q20=percent(mids,.20);q80=percent(mids,.80);center=(q20+q80)*.5
 typ=material(n);contrast,saturation,lift,edge=profiles[typ]
 graded=[]
 target,c2,s2,l2,e2,tint=v2_profile(n,typ)
 for old,on,ii,cc in zip(pix,m,inside,solid):
  r,g,bv,opacity=old
  if not opacity or not on:graded.append(old);continue
  y=lum(old)
  # Existing visible material contour only: 1–4 source pixels, never alpha expansion.
  strength=0 if cc else .36 if ii else .86
  adj=center+(y-center)*contrast-y+lift-edge*strength
  # Preserve highlight detail instead of clipping all metallic/porcelain whites.
  if adj>0:adj*=min(1,(255-y)/38)
  if a.profile=='v2' and target is not None:
   adj=target+(y-center)*c2-y+l2-e2*strength
   if adj>0:adj*=min(1,(255-y)/26)
   rgb=tuple(clamp(y+(v-y)*s2+adj+t) for v,t in zip((r,g,bv),tint))
  elif a.profile=='v2':rgb=(r,g,bv)
  else:rgb=tuple(clamp(y+(v-y)*saturation+adj) for v in (r,g,bv))
  graded.append((*rgb,opacity))
 tile.putdata(graded);out.paste(tile,rect[:2])
 reports.append({'part':n,'material':typ,'q20':round(q20,2),'q80':round(q80,2),'sourceCore':len(mids)})
assert im.size==out.size
assert im.getchannel('A').tobytes()==out.getchannel('A').tobytes()
a.output.parent.mkdir(parents=True,exist_ok=True);out.save(a.output,optimize=True)
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
rec={'profile':a.profile,'kind':a.kind,'source':str(src.name),'sourceSha':sha(src),'outputSha':sha(a.output),'rigSha':sha(root/'creature.json'),'alphaSha':hashlib.sha256(im.getchannel('A').tobytes()).hexdigest(),'preservedAlpha':True,'dimensions':im.size,'parts':reports}
a.output.with_suffix('.json').write_text(json.dumps(rec,indent=2)+'\n')
print(a.kind,im.size,len(reports),rec['outputSha'])
