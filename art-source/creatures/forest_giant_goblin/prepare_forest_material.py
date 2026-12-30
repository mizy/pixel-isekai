"""Original green skin / warm hide / pale wood readability candidate.
The existing authored 4x materials are tuned in value and hue. No opacity,
rectangle, bone, new outline geometry, sprite position or clip is changed.
"""
from pathlib import Path
from PIL import Image
import argparse,colorsys,hashlib,json

p=argparse.ArgumentParser()
p.add_argument('--atlas',type=Path,required=True)
p.add_argument('--rig',type=Path,required=True)
p.add_argument('--out',type=Path,required=True)
p.add_argument('--profile',choices=('v1','v2'),default='v1')
a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
im=Image.open(a.atlas).convert('RGBA');out=im.copy()
j=json.loads(a.rig.read_text())
def rect(v):return (v['x'],v['y'],v['x']+v['width'],v['y']+v['height'])
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def clamp(v):return max(0,min(1,v))
reports=[]
for name,q in j['parts'].items():
    if name=='shadow' or name.endswith('_moss') or name.endswith('_knot'):continue
    part=im.crop(rect(q));px=[];n=0
    for r,g,b,alpha in part.getdata():
        if alpha==0:
            px.append((r,g,b,alpha));continue
        h,s,v=colorsys.rgb_to_hsv(r/255,g/255,b/255)
        original=(h,s,v)
        # Green skin is selectively separated from yellow-green leaves;
        # brown seams are not blindly mapped to green.
        if .155<h<.42 and s>.16 and not name.endswith('_mallet'):
            h=min(.43,h+.046)
            s=clamp(s*1.08)
            v=clamp(v+(v-.40)*.15+.045) if a.profile=='v1' else min(.96,clamp(.64+(v-.47)*1.20))
        # The wooden hammer is the attack-reading endpoint. Preserve grain
        # and dark bindings, lift existing cut-face highlights instead of glow.
        elif name.endswith('_mallet') and .04<h<.19 and s>.10:
            v=clamp(v+(v-.42)*.32+.075) if a.profile=='v1' else min(.97,clamp(.72+(v-.58)*1.25));s=clamp(s*(.85 if v>.65 else 1.05))
        # Belt and hide keep their original earth tones and dark edges.
        elif .04<h<.20 and s>.12 and any(k in name for k in ('waist','chest','collar','boot','thigh','patch')):
            v=clamp(v+(v-.48)*.2+.015) if a.profile=='v1' else min(.94,clamp(.54+(v-.48)*1.19));s=clamp(s*1.13)
        if (h,s,v)==original:
            px.append((r,g,b,alpha));continue
        rgb=tuple(round(x*255) for x in colorsys.hsv_to_rgb(h,s,v))
        px.append((*rgb,alpha));n+=rgb!=(r,g,b)
    part.putdata(px);out.paste(part,rect(q)[:2])
    if n:reports.append({'part':name,'changedPixels':n})
assert im.getchannel('A').tobytes()==out.getchannel('A').tobytes()
assert im.size==out.size
for name,q in j['parts'].items():
    if not any(r['part']==name for r in reports):
        assert out.crop(rect(q)).tobytes()==im.crop(rect(q)).tobytes()
atlas=a.out/f'parts-forest-material-{a.profile}.png';out.save(atlas,optimize=True)
receipt={'profile':a.profile,'state':'unregistered-candidate','sourceAtlas':sha(a.atlas),'sourceRig':sha(a.rig),'candidateAtlas':sha(atlas),'alphaSha':hashlib.sha256(im.getchannel('A').tobytes()).hexdigest(),'unchangedAlpha':True,'unchangedRig':True,'dimensions':out.size,'changed':reports}
(a.out/f'forest-material-{a.profile}-provenance.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(receipt['sourceAtlas'],receipt['candidateAtlas'],len(reports))
