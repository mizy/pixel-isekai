from pathlib import Path
from PIL import Image
import json,hashlib
root=Path(__file__).resolve().parent
src=root/'source';p=src/'fire-smoke-original.png';parts=src/'parts';parts.mkdir(exist_ok=True)
im=Image.open(p).convert('RGBA');w,h=im.size
assert im.getchannel('A').getextrema()[0]==0
rows=[]
# Actual flame islands at the first two rows, smoke at the third.
y_edges=[0,365,700,h];x_edges=[0,440,880,w]
for r in range(3):
 for c in range(3):
  x0,x1=x_edges[c:c+2];y0,y1=y_edges[r:r+2]
  cut=im.crop((x0,y0,x1,y1));b=cut.getchannel('A').point(lambda x:255 if x>=28 else 0).getbbox();assert b
  cut=cut.crop(b);idx=r*3+c;id=('flame'+str(idx)) if r<2 else 'smoke'+str(c)
  max_size=[(15,20),(17,24),(18,27),(17,23),(18,26),(19,29),(10,15),(12,20),(15,25)][idx]
  cut.thumbnail(max_size,Image.Resampling.LANCZOS)
  # Flame tip can move but bottom center remains the same heat-source point.
  padded=Image.new('RGBA',(cut.width+4,cut.height+4));padded.paste(cut,(2,2))
  pivot=[cut.width/2+2,cut.height+1] if r<2 else [cut.width/2+2,cut.height/2+2]
  padded.save(parts/(id+'.png'));rows.append({'id':id,'box':[x0+b[0],y0+b[1],x0+b[2],y0+b[3]],'size':list(cut.size),'pivot':pivot})
(root/'parts-receipt.json').write_text(json.dumps({'source':str(p.relative_to(root)),'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'originalSize':[w,h],'parts':rows},indent=2)+'\n')
print('flame six, smoke three',[(r['id'],r['size']) for r in rows])
