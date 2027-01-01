from PIL import Image
from pathlib import Path
import hashlib,json,math
p=Path(__file__).resolve().parent;s=p/'source';im=Image.open(s/'petals-original.png').convert('RGBA');w,h=im.size
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
r={'original':{'size':[w,h],'sha256':sha(s/'petals-original.png')},'petals':{},'curtain':{}}
for i in range(6):
 box=(i%3*w//3,i//3*h//2,(i%3+1)*w//3,(i//3+1)*h//2);a=im.crop(box);alpha=a.getchannel('A');bb=alpha.point(lambda x:255 if x>8 else 0).getbbox();assert bb
 a=a.crop((bb[0]-3,bb[1]-3,bb[2]+3,bb[3]+3));a.thumbnail((38,38),Image.Resampling.LANCZOS);pad=Image.new('RGBA',(a.width+4,a.height+4));pad.paste(a,(2,2));f=s/f'petal_{i}.png';pad.save(f);r['petals'][str(i)]={'sourceCell':box,'crop':bb,'size':pad.size,'pivot':[pad.width/2,pad.height/2],'sha256':sha(f)}
# Keep exact original source textile: crop small overlapping patches inside curtain.
# Feather only alpha at edges, original sampled RGB retained. No change to background/room.
im=Image.open(p/'native-modern-room.png').convert('RGBA')
for i,(x0,y0,x1,y1) in enumerate([(7,16,62,85),(6,69,63,139),(7,123,64,193),(8,177,65,246),(9,229,66,298)]):
 a=im.crop((x0,y0,x1,y1));w,h=a.size
 alpha=Image.new('L',(w,h));alpha.putdata([round(255*min(1,x/7,(w-1-x)/7,y/10,(h-1-y)/10)) for y in range(h) for x in range(w)]);a.putalpha(alpha);f=s/f'curtain_{i}.png';a.save(f);r['curtain'][str(i)]={'box':[x0,y0,x1,y1],'size':a.size,'pivot':[0,0],'sha256':sha(f)}
(p/'materials.json').write_text(json.dumps(r,indent=2)+'\n')
