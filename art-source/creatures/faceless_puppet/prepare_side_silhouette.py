"""Author a modest three-quarter visual profile from the original textured rig.
Only three existing right-facing material pieces are widened within their own
atlas cell. Preserve gameplay, original joints/offsets/actions, transparent
pixels in every other part, alpha edges, left mirroring and feet/root.
"""
from pathlib import Path
from PIL import Image
import argparse,json,hashlib
p=argparse.ArgumentParser()
p.add_argument('--atlas',type=Path,required=True)
p.add_argument('--rig',type=Path,required=True)
p.add_argument('--out',type=Path,required=True)
a=p.parse_args()
a.out.mkdir(parents=True,exist_ok=True)
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
im=Image.open(a.atlas).convert('RGBA');out=im.copy()
old=json.loads(a.rig.read_text());rig=json.loads(a.rig.read_text())
# Keep side material slightly narrower than the authored frontal torso.
# Frontal mask 30, chest 39, waist 37 source pixels.
changes={'right_mask':30,'right_chest':38,'right_waist':36}
def rect(q):return(q['x'],q['y'],q['x']+q['width'],q['y']+q['height'])
def intersects(a,b):return max(a[0],b[0])<min(a[2],b[2]) and max(a[1],b[1])<min(a[3],b[3])
report={}
for name,w in changes.items():
 src=old['parts'][name];new=rig['parts'][name];r=rect(src)
 new['width']=w;new['pivotX']=round(src['pivotX']*w/src['width'],4)
 area=rect(new);assert area[2]<=im.width and area[3]<=im.height
 assert all(not intersects(area,rect(q)) for n,q in old['parts'].items() if n!=name)
 # Crop only the original textured part. RGBA resampling preserves a natural
 # antialiased contour; nothing is painted outside the new authored frame.
 # Leave the authored one-pixel clear gutter intact despite resampling.
 tile=im.crop((r[0]+1,r[1]+1,r[2]-1,r[3]-1)).resize((w-2,src['height']-2),Image.Resampling.LANCZOS)
 out.paste((0,0,0,0),area)
 out.paste(tile,(area[0]+1,area[1]+1))
 assert not any(out.crop(edge).getchannel('A').getbbox() for edge in [(area[0],area[1],area[2],area[1]+1),(area[0],area[3]-1,area[2],area[3]),(area[0],area[1],area[0]+1,area[3]),(area[2]-1,area[1],area[2],area[3])])
 report[name]={'before':src,'candidate':new,'worldWidthBefore':src['width']/rig['density'],'worldWidthCandidate':w/rig['density']}
assert rig['views']==old['views'] and rig['clips']==old['clips'] and rig['density']==old['density']
for n,q in old['parts'].items():
 if n not in changes:
  assert q==rig['parts'][n]
  assert im.crop(rect(q)).tobytes()==out.crop(rect(q)).tobytes()
atlas=a.out/'parts-side-readability-v1.png';project=a.out/'creature-side-readability-v1.json'
out.save(atlas,optimize=True);project.write_text(json.dumps(rig,indent=2)+'\n')
rec={'sourceAtlas':sha(a.atlas),'sourceRig':sha(a.rig),'candidateAtlas':sha(atlas),'candidateRig':sha(project),'dimensions':out.size,'unchangedViewsAndClips':True,'unchangedFeetRoot':True,'unchangedOtherTextures':True,'parts':report,'scope':'right-facing authored visual part width and texture-frame pivot compensation only; no damage, collision, gameplay or echo alpha changes'}
(a.out/'side-readability-v1-provenance.json').write_text(json.dumps(rec,indent=2)+'\n')
print(rec)
