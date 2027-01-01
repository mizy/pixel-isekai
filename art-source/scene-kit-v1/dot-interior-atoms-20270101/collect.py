from pathlib import Path
from PIL import Image
import numpy as np, json,shutil,base64,io,math
r=Path(__file__).parent;repo=r.parents[2];m=repo/'art-source/chapter-one/A-interior-plant-motion'
batch=json.loads((r/'build-receipt.json').read_text())['batch'];source=repo/'.verify/scene-v2/assets'/batch
index=json.loads((source/'index.json').read_text())
mods=[x for x in json.loads((r/'kit.json').read_text())['kit']['modules']]
for x in mods:
 f='kit-'+x['id']+'.png';shutil.copyfile(source/f,r/'preview'/f)
report={}
for v in ['old','centered']:
 f=r/'preview'/f'kit-dot-lamp-{v}-mask.png';im=Image.open(f).convert('RGBA');a=np.array(im)[:,:,3];ys,xs=np.where(a>=32)
 b=[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)];center=(b[0]+b[2])/2
 layer=next(x for x in index['pieces'] if x['id']=='kit-dot-lamp-'+v+'-mask')['layers'][0]['box']
 def mapped(p):return [layer[0]+p[0]*layer[2]/384,layer[1]+p[1]*layer[3]/384]
 report[v]=dict(visibleBounds=b,actualCenterX=center,wallCenterX=im.width/2,offset=center-im.width/2,actualBoxPixels=layer,mount=mapped([96,64]),emitter=mapped([236,244]))
# Same exact native body alpha bounds, translate only the recipe box, not the emitter/texture.
assert abs(report['centered']['offset'])<=1 and abs(report['old']['offset'])>=4
assert report['old']['visibleBounds'][2]-report['old']['visibleBounds'][0]==report['centered']['visibleBounds'][2]-report['centered']['visibleBounds'][0]
assert report['old']['actualBoxPixels'][1:]==report['centered']['actualBoxPixels'][1:]
for v in ['old','centered']:
 for wall in ['frame','stone']:
  a=np.array(Image.open(r/'preview'/f'kit-dot-lamp-{v}-static-{wall}.png'))
  b=np.array(Image.open(r/'preview'/f'kit-dot-lamp-{v}-peak-{wall}.png'))
  assert np.count_nonzero(a!=b)>0
(r/'lamp-proof'/'actual-placement.json').write_text(json.dumps(dict(batch=batch,source='V2 identical source frame',wallWidth=192,measured=report,note='actual recipe-rendered mask measurement, not game runtime'),indent=2)+'\n')
# Native lossless frame atlas, actual MZ sampling, no simulated CSS movement.
raw=json.loads((m/'.frames.json').read_text());meta={}
for ident,fr in raw.items():
 n=fr['count'];cols=8;w=256;out=Image.new('RGBA',(cols*w,math.ceil(n/cols)*w))
 for i,b in enumerate(fr['frames']):
  z=Image.open(io.BytesIO(base64.b64decode(b))).convert('RGBA');out.paste(z,(i%cols*w,i//cols*w))
 f=r/'preview'/f'{ident}-motion.webp';out.save(f,lossless=True,method=2,exact=True);assert Image.open(f).convert('RGBA').tobytes()==out.tobytes()
 shutil.copyfile(m/'preview'/f'{ident}-static.png',r/'preview'/f'{ident}-static.png')
 meta[ident]={'file':'preview/'+f.name,'static':f'preview/{ident}-static.png','count':n,'duration':fr['duration'],'cols':cols,'size':w}
(r/'motion-manifest.json').write_text(json.dumps(meta,indent=2)+'\n')
print('lamp actual',report,'motion',[(k,v['count']) for k,v in meta.items()])
