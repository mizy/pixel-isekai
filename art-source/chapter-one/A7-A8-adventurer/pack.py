"""Extract exact production base-adventurer garment rectangles; do not recolor or redraw."""
from pathlib import Path
from PIL import Image
import json, math, hashlib
p=Path(__file__).resolve().parent
src=Path('public/assets/actors/production.webp')
meta=json.loads(Path('src/assets/atlases/production.json').read_text())
im=Image.open(src).convert('RGBA')
report={'source':str(src),'sourceSha256':hashlib.sha256(src.read_bytes()).hexdigest(),'variant':0,'parts':{}}
for slot in ['coat','trousers']:
 ids=[i for i,k in enumerate(meta['parts']) if k.get('slot')==slot]
 tilew=max(meta['parts'][i]['variants'][0][2] for i in ids)+10;tileh=max(meta['parts'][i]['variants'][0][3] for i in ids)+10
 atlas=Image.new('RGBA',(tilew*5,tileh*math.ceil(len(ids)/5)));parts={}
 for idx,i in enumerate(ids):
  k=meta['parts'][i];x,y,w,h=k['variants'][0];crop=im.crop((x,y,x+w,y+h))
  anchors={(row[6],row[7]) for frames in meta['clips'].values() for f in frames for row in f if row[0]==i}
  assert len(anchors)==1,(i,anchors);px,py=next(iter(anchors));tx=idx%5*tilew+5;ty=idx//5*tileh+5
  atlas.paste(crop,(tx,ty));parts[str(i)]=[tx,ty,w,h,px,py]
  assert atlas.crop((tx,ty,tx+w,ty+h)).tobytes()==crop.tobytes()
  report['parts'][str(i)]={'slot':slot,'id':k['id'],'originalRect':[x,y,w,h],'candidateRect':[tx,ty,w,h],'pivot':[px,py],'rgbaSha256':hashlib.sha256(crop.tobytes()).hexdigest()}
 atlas.save(p/('adventurer-'+slot+'.png'));(p/('adventurer-'+slot+'.json')).write_text(json.dumps({'parts':parts},indent=2)+'\n')
(p/'pack-report.json').write_text(json.dumps(report,indent=2)+'\n');print(len(report['parts']),'verified exact original base rgba rectangles')
