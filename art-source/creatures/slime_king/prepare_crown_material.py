"""Author a restrained texture-only small-screen grade of the original gold crown and gel.

Keep the native rig, all animation/positions, source atlas boundaries except for
the three crown sprite widths, and a one-pixel transparent gutter.
This produces a *candidate*; it is not registered.
"""
from pathlib import Path
from PIL import Image
import colorsys, hashlib, json
import argparse

p=argparse.ArgumentParser()
p.add_argument('--atlas',type=Path,required=True)
p.add_argument('--rig',type=Path,required=True)
p.add_argument('--out',type=Path,required=True)
p.add_argument('--profile',choices=('v1','v2'),default='v1')
a=p.parse_args()
a.out.mkdir(parents=True,exist_ok=True)
old=Image.open(a.atlas).convert('RGBA'); new=old.copy()
rig=json.loads(a.rig.read_text()); original=json.loads(a.rig.read_text())
def rect(q):
    return q['x'],q['y'],q['x']+q['width'],q['y']+q['height']
def intersects(r,s):
    return max(r[0],s[0])<min(r[2],s[2]) and max(r[1],s[1])<min(r[3],s[3])
def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
def grade(tile, mode):
    pixels=[]
    for r,g,b,alpha in tile.getdata():
        if not alpha:
            pixels.append((r,g,b,alpha)); continue
        h,s,v=colorsys.rgb_to_hsv(r/255,g/255,b/255)
        if mode=='crown' and .035<=h<=.18 and s>.16:
            # Deep ochre shadows, warmer pale-gold highlight; no extra painted
            # geometry or solid outline. Preserve green stone and metal relief.
            v=max(0,min(1,v+(v-.48)*.19+.035)) if a.profile=='v1' else max(0,min(.97,.75+(v-.58)*1.23))
            s=max(0,min(1,s*(1.08 if v<.67 else .81)))
        elif mode=='gel' and .19<=h<=.47 and s>.2:
            # More jade-green separation from yellow field/amber warnings.
            # Preserve value relief; avoid mint-white or artificial neon.
            h=min(.48,h+.026)
            v=max(0,min(1,v+(v-.42)*.06)) if a.profile=='v1' else max(0,min(.96,.71+(v-.57)*1.15))
            s=max(0,min(1,s*(.97 if a.profile=='v1' else .91)))
        rr,gg,bb=colorsys.hsv_to_rgb(h,s,v)
        pixels.append((round(rr*255),round(gg*255),round(bb*255),alpha))
    out=tile.copy();out.putdata(pixels);return out
changed={}
for name,part in rig['parts'].items():
    if name=='shadow' or name.endswith('_shine') or name.endswith('_core'):
        continue
    r=rect(part)
    mode='crown' if name.endswith('_crown') else 'gel'
    tile=grade(old.crop(r),mode)
    if mode=='crown':
        width=56 # 12 -> 14 logical px, no increase in vertical height
        part['width']=width
        part['pivotX']=round(original['parts'][name]['pivotX']*width/original['parts'][name]['width'],4)
        b=rect(part)
        assert b[2]<=old.width and b[3]<=old.height
        assert all(not intersects(b,rect(q)) for n,q in original['parts'].items() if n!=name)
        inner=tile.crop((1,1,tile.width-1,tile.height-1)).resize((width-2,tile.height-2),Image.Resampling.LANCZOS)
        tile=Image.new('RGBA',(width,tile.height));tile.paste(inner,(1,1))
    else:
        assert tile.getchannel('A').tobytes()==old.crop(r).getchannel('A').tobytes()
    assert not any(tile.crop(e).getchannel('A').getbbox() for e in ((0,0,tile.width,1),(0,tile.height-1,tile.width,tile.height),(0,0,1,tile.height),(tile.width-1,0,tile.width,tile.height)))
    new.paste(tile,r[:2])
    changed[name]={'before':original['parts'][name],'candidate':part,'mode':mode}
assert all(rig[k]==original[k] for k in rig if k!='parts')
for name,q in original['parts'].items():
    if name not in changed:
        assert rig['parts'][name]==q
        assert old.crop(rect(q)).tobytes()==new.crop(rect(q)).tobytes()
atlas=a.out/f'parts-crown-material-{a.profile}.png'
project=a.out/f'creature-crown-material-{a.profile}.json'
new.save(atlas,optimize=True);project.write_text(json.dumps(rig,indent=2)+'\n')
receipt={'profile':a.profile,'state':'unregistered-candidate','sourceAtlas':sha(a.atlas),'sourceRig':sha(a.rig),'candidateAtlas':sha(atlas),'candidateRig':sha(project),'dimensions':new.size,'unchangedViewsClipsAndRoot':True,'unchangedGelAlpha':True,'unchangedOtherTextures':True,'changed':changed,'notes':'Original authored crown art — horizontal widening 12→14 logical px only, local gold relief grade; outer gel subtle cooler jade, transparent edge preserved. Core/shine/shadow/track cadence and all gameplay untouched.'}
(a.out/f'crown-material-{a.profile}-provenance.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(receipt['sourceAtlas'],receipt['candidateAtlas'],receipt['candidateRig'],len(changed))
