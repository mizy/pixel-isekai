"""Export actual atlas cuts as portable independently addressable PNG textures."""
from pathlib import Path
from PIL import Image
import json,sys,hashlib
r=Path(__file__).parent;aug=Path(sys.argv[1]);a=Image.open(aug/'town-kit.png').convert('RGBA')
m=json.loads((r/'asset-manifest.json').read_text())
out=r/'bound';out.mkdir(exist_ok=True)
bindings=[];files={}
for c in m['candidates']:
 for d,slots in c['views'].items():
  for slot,bones in slots.items():
   for bone,p in bones.items():
    u,v,w,h=p['uv'];image=a.crop((u,v,u+w,v+h));key=hashlib.sha256(image.tobytes()+str(image.size).encode()).hexdigest()
    if key not in files:
     file=out/(key[:24]+'.png');image.save(file);files[key]=str(file.relative_to(r))
    bindings.append(dict(actor=c['actor'],slot=slot,id=c['slots'][slot],direction=d,bone=bone,texture=files[key],sha256=hashlib.sha256((r/files[key]).read_bytes()).hexdigest(),localUv=[0,0,w,h],box=p['box'],mode=p['mode'],**{k:v for k,v in p.items() if k not in ['uv','box','mode']}))
(r/'bindings.json').write_text(json.dumps({'scope':'Independent candidate PNGs; no shared asset registration, place these exact textures into current kit using localUv and preserve boxes/modes. Waist and down/up composite pieces are derived from stated raw sources.', 'candidateAtlasSha256':hashlib.sha256((aug/'town-kit.png').read_bytes()).hexdigest(),'bindings':bindings},ensure_ascii=False,indent=2)+'\n')
print(len(bindings),'bindings,',len(files),'unique PNG')
