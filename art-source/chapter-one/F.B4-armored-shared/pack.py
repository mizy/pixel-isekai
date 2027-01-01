from PIL import Image
from pathlib import Path
import json,hashlib,sys
kind=sys.argv[1];by={'goblin_king':'F.B4-goblin-king','broken_thread_knight':'F.B4-knight','stone_guardian':'F.B4-stone-guardian','moon_water_demon':'F.B4-moon-water','faceless_puppet':'F.B4-faceless','chroma_devourer':'F.B4-chroma','unfinished_self':'F.B4-unfinished'}
p=Path(__file__).resolve().parent.parent/by[kind];s=p/'source';a=json.loads(Path('src/assets/atlases/creatures.json').read_text())[kind];orig=Path('public/assets/monsters/rigs')/a['file'];sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();assert sha(orig)==a['hash'];old=Image.open(orig).convert('RGBA');im=Image.open(s/'diagonal-original.png').convert('RGBA');w,h=im.size
defs=[('se_head','head','down'),('ne_head','head','up'),('se_chest','chest','down'),('ne_chest','chest','up')];
cols=2
if kind=='chroma_devourer':
 cols=3;defs=[(d+'_'+b,b,v) for d,v in [('se','down'),('ne','up')] for b in ['skull','shoulder','pelvis']]
if kind=='moon_water_demon':
 cols=3;defs=[(d+'_'+b,b,v) for d,v in [('se','down'),('ne','up')] for b in ['head','chest','skirtTop']]
if kind=='faceless_puppet':defs=[(part.replace('head','mask'),body.replace('head','mask'),view) for part,body,view in defs]
out=Image.new('RGBA',(old.width,old.height+2*96));out.paste(old,(0,0));parts=dict(a['rig']['parts']);receipt={}
for i,(part,body,view)in enumerate(defs):
 box=(i%cols*w//cols,i//cols*h//2,(i%cols+1)*w//cols,(i//cols+1)*h//2);tile=im.crop(box);bb=tile.getchannel('A').point(lambda x:255 if x>30 else 0).getbbox();assert bb;tile=tile.crop((bb[0]-2,bb[1]-2,bb[2]+2,bb[3]+2));tile.putalpha(tile.getchannel('A').point(lambda x:0 if x<20 else x))
 r=parts['right_'+body];q=parts[view+'_'+body];sz=(round(.50*r['width']+.5*q['width']),round(.50*r['height']+.5*q['height']));vx=(r['pivotX']/r['width']+q['pivotX']/q['width'])/2;vy=(r['pivotY']/r['height']+q['pivotY']/q['height'])/2
 tile.thumbnail(sz,Image.Resampling.LANCZOS);pad=Image.new('RGBA',(tile.width+2,tile.height+2));pad.paste(tile,(1,1));f=s/(part+'.png');pad.save(f);x=i%cols*96;y=old.height+i//cols*96;out.paste(pad,(x,y));parts[part]={'x':x,'y':y,'width':pad.width,'height':pad.height,'pivotX':1+tile.width*vx,'pivotY':1+tile.height*vy};receipt[part]={'sourceCell':box,'crop':bb,'size':pad.size,'pivot':[parts[part]['pivotX'],parts[part]['pivotY']],'sha':sha(f)}
assert out.crop((0,0,old.width,old.height)).tobytes()==old.tobytes()
out.save(p/'atlas.png');(p/'atlas-parts.json').write_text(json.dumps(parts,indent=2)+'\n');(s/'receipt.json').write_text(json.dumps({'source':{'sha':sha(s/'diagonal-original.png'),'size':im.size},'official':{'sha':a['hash'],'size':old.size},'preservedOriginalPixels':True,'atlas':{'size':out.size,'sha':sha(p/'atlas.png')},'parts':receipt},indent=2)+'\n')
