from pathlib import Path
from PIL import Image
import hashlib,json
root=Path(__file__).resolve().parent
src=root/'source';parts=src/'parts';parts.mkdir(exist_ok=True)
meta={'tree':[],'leaves':[]}
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
for i in range(3):
 p=Path(f'public/assets/ai/env/props/tree_{i}.png')
 im=Image.open(p).convert('RGBA');w,h=im.size
 rows=[]
 # Horizontal nonoverlapping original texture bands; trunk and its bottom
 # shadow stay a single untouched lower part. No new geometry or painting.
 cut=int(h*.76)
 for j,y in enumerate(range(0,cut,8)):
  b=min(y+8,cut);id=f'tree{i}_band{j:02d}';crop=im.crop((0,y,w,b))
  padded=Image.new('RGBA',(w+4,b-y+4));padded.paste(crop,(2,2));padded.save(parts/(id+'.png'));rows.append({'id':id,'y':y,'h':b-y,'width':w,'pivot':[w/2+2,2],'weight':round(max(0,1-(y+((b-y)/2))/cut)**1.7,6)})
 id=f'tree{i}_base';padded=Image.new('RGBA',(w+4,h-cut+4));padded.paste(im.crop((0,cut,w,h)),(2,2));padded.save(parts/(id+'.png'));rows.append({'id':id,'y':cut,'h':h-cut,'width':w,'pivot':[w/2+2,2],'weight':0})
 # Exact reconstruction of all original source RGBA pixels.
 rebuilt=Image.new('RGBA',(w,h))
 for r in rows:rebuilt.paste(Image.open(parts/(r['id']+'.png')).crop((2,2,2+w,2+r['h'])),(0,r['y']))
 assert rebuilt.tobytes()==im.tobytes()
 meta['tree'].append({'source':str(p),'sha256':sha(p),'size':[w,h],'cut':cut,'bands':rows})
p=src/'leaves-original.png';im=Image.open(p).convert('RGBA');w,h=im.size
assert im.getchannel('A').getextrema()==(0,255)
# Twelve distinct actual isolated leaves. Six used in the performance
# candidate; all twelve standalone material textures are retained.
for j in range(4):
 for i in range(3):
  box=(int(i*w/3),int(j*h/4),int((i+1)*w/3),int((j+1)*h/4));cut=im.crop(box)
  a=cut.getchannel('A');b=a.point(lambda v:255 if v>=24 else 0).getbbox();assert b
  cut=cut.crop(b);cw,ch=cut.size;size=([13,12,11][(i+j)%3],12);cut.thumbnail(size,Image.Resampling.LANCZOS)
  id=f'leaf{j*3+i:02d}';padded=Image.new('RGBA',(cut.width+4,cut.height+4));padded.paste(cut,(2,2));padded.save(parts/(id+'.png'))
  meta['leaves'].append({'id':id,'sourceBox':[box[0]+b[0],box[1]+b[1],box[0]+b[2],box[1]+b[3]],'size':list(cut.size),'pivot':[cut.width/2+2,cut.height/2+2]})
meta['leavesSource']={'name':p.name,'sha256':sha(p),'size':[w,h],'origin':'new original transparent material illustrations'}
(root/'parts-receipt.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
print('trees',len(meta['tree']),'leaf source variants',len(meta['leaves']))
