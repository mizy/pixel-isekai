"""Author a weapon readability candidate from the existing original parts and rig.
Only authored RGB and sword grip rotation in the sword-specific clips change.
The shoulder, elbow, root, gameplay clock, facing, collision and all other actions
remain identical. Alpha and all initial bind transforms and pivots are preserved.
"""
from pathlib import Path
from PIL import Image
import hashlib,json,argparse
P=argparse.ArgumentParser()
P.add_argument('--atlas',type=Path,required=True)
P.add_argument('--project',type=Path,required=True)
P.add_argument('--out',type=Path,required=True)
a=P.parse_args()
a.out.mkdir(parents=True,exist_ok=True)
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
im=Image.open(a.atlas).convert('RGBA');out=im.copy()
rig=json.loads(a.project.read_text())
def clamp(x):return round(max(0,min(255,x)))
def lum(v):return .2126*v[0]+.7152*v[1]+.0722*v[2]
for name,part in rig['parts'].items():
 if not name.endswith(('_sword','_brush','_paperEdge','_band')):continue
 x,y,w,h=(part[k] for k in ('x','y','width','height'))
 tile=im.crop((x,y,x+w,y+h));pix=[]
 for i,(r,g,b,alpha) in enumerate(tile.getdata()):
  if alpha<48:pix.append((r,g,b,alpha));continue
  value=lum((r,g,b)); row=i//w
  if name.endswith('_sword'):
   # Keep the guard and grip's existing copper. Lift the actual blade,
   # preserving metal shading and adding a violet tint in shadow values.
   if row<part['pivotY']*.78:
    lift=40*(1-value/255)+10
    tint=(7,-3,13)
   else:lift=15*(1-value/255);tint=(6,2,-6)
  elif name.endswith('_brush'):
   # Existing brush fibers near the top get teal pigment; the handle stays wood.
   if row<part['pivotY']*.39:
    lift=43*(1-value/255)+11;tint=(-13,20,27)
   else:lift=11*(1-value/255);tint=(4,1,-3)
  elif name.endswith('_paperEdge'):
   lift=21*(1-value/255);tint=(6,1,-5)
  else:lift=15*(1-value/255);tint=(-6,8,9)
  pix.append((*[clamp(v+lift+t) for v,t in zip((r,g,b),tint)],alpha))
 tile.putdata(pix);out.paste(tile,(x,y))
assert out.size==im.size and out.getchannel('A').tobytes()==im.getchannel('A').tobytes()
out.save(a.out/'parts-readable-v1.png',optimize=True)
# Shoulder and arm already move outward, yet the fixed grip winds the sword
# back across head/torso. Turn the held blade in the hand at anticipation,
# not through translation or a new weapon. Match attack frame zero to lock.
# Each view uses its authored anatomical exterior; left mirrors right.
offsets={'down':(0,14,30,44,55),'right':(0,18,36,55,73),'up':(0,-15,-30,-46,-60)}
frames=(0,4,8,12,16)
changed=[]
for clip in rig['clips']:
 if clip['id'] not in ('sword_windup','sword_attack','phase2_sword_windup','phase2_sword_attack'):continue
 attack=clip['id'].endswith('_attack')
 assert clip['frames']==17
 assert not any(k['bone']=='sword' and k.get('view') in offsets for k in clip['keys'])
 for view,values in offsets.items():
  if attack:values=tuple(round(values[-1]*r,2) for r in (1,.47,.18,0,0))
  for frame,angle in zip(frames,values):
   clip['keys'].append({'bone':'sword','frame':frame,'x':0,'y':0,'angle':angle,'view':view})
 changed.append(clip['id'])
orig=json.loads(a.project.read_text())
assert rig['views']==orig['views'] and rig['parts']==orig['parts']
for old,new in zip(orig['clips'],rig['clips']):
 if old['id'] not in changed:assert old==new
 else:
  assert {k:v for k,v in old.items() if k!='keys'}=={k:v for k,v in new.items() if k!='keys'}
  assert new['keys'][:len(old['keys'])]==old['keys']
p=a.out/'creature-readable-v1.json';p.write_text(json.dumps(rig,indent=2)+'\n')
rec={'sourceAtlas':sha(a.atlas),'sourceRig':sha(a.project),'newAtlas':sha(a.out/'parts-readable-v1.png'),'newRig':sha(p),'alphaSha':hashlib.sha256(im.getchannel('A').tobytes()).hexdigest(),'preserveAlpha':True,'rootUnchanged':True,'clipTimelineUnchanged':True,'changedClips':changed,'viewOffsets':offsets}
(a.out/'readable-v1-provenance.json').write_text(json.dumps(rec,indent=2)+'\n')
print(json.dumps(rec))
