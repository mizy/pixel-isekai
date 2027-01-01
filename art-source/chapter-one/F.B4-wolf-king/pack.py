from PIL import Image
from pathlib import Path
import json,hashlib
p=Path(__file__).resolve().parent;s=p/'source';a=json.loads(Path('src/assets/atlases/creatures.json').read_text())['wolf_king'];orig=Path('public/assets/monsters/rigs')/a['file'];sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();assert sha(orig)==a['hash']
old=Image.open(orig).convert('RGBA');im=Image.open(s/'wolf-diagonal-original.png').convert('RGBA');w,h=im.size
# Fit real new diagonal parts to original 4x source density. Neck/base pivot follows each distinct view.
defs=[('se_head',(56,44),(.36,.61)),('se_shoulder',(48,44),(.50,.51)),('se_pelvis',(43,38),(.50,.52)),('ne_head',(52,45),(.44,.64)),('ne_shoulder',(47,46),(.49,.50)),('ne_pelvis',(43,39),(.50,.51))]
out=Image.new('RGBA',(old.width,old.height+2*80));out.paste(old,(0,0));parts=dict(a['rig']['parts']);receipt={}
for i,(part,sz,pv) in enumerate(defs):
 box=(i%3*w//3,i//3*h//2,(i%3+1)*w//3,(i//3+1)*h//2);tile=im.crop(box);bb=tile.getchannel('A').point(lambda x:255 if x>8 else 0).getbbox();assert bb;tile=tile.crop((bb[0]-2,bb[1]-2,bb[2]+2,bb[3]+2));tile.thumbnail(sz,Image.Resampling.LANCZOS);q=Image.new('RGBA',(tile.width+2,tile.height+2));q.paste(tile,(1,1));f=s/(part+'.png');q.save(f);x=i%3*80;y=old.height+i//3*80;out.paste(q,(x,y));parts[part]={'x':x,'y':y,'width':q.width,'height':q.height,'pivotX':1+tile.width*pv[0],'pivotY':1+tile.height*pv[1]};receipt[part]={'sourceCell':box,'crop':bb,'size':q.size,'pivot':[parts[part]['pivotX'],parts[part]['pivotY']],'sha':sha(f)}
assert out.crop((0,0,old.width,old.height)).tobytes()==old.tobytes()
out.save(p/'wolf-atlas.png');(p/'atlas-parts.json').write_text(json.dumps(parts,indent=2)+'\n');(p/'source'/'receipt.json').write_text(json.dumps({'original':{'sha':sha(s/'wolf-diagonal-original.png'),'size':im.size},'official':{'sha':a['hash'],'size':old.size},'preservedOriginalPixels':True,'atlas':{'size':out.size,'sha':sha(p/'wolf-atlas.png')},'parts':receipt},indent=2)+'\n')
