from PIL import Image
from pathlib import Path
import hashlib,json
p=Path(__file__).resolve().parent;s=p/'source';sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();meta={}
def split(fname,cols,rows,defs):
 im=Image.open(s/fname).convert('RGBA');w,h=im.size;meta[fname]={'size':im.size,'sha':sha(s/fname)}
 for i,(id,sz,pivot)in enumerate(defs):
  box=(i%cols*w//cols,i//cols*h//rows,(i%cols+1)*w//cols,(i//cols+1)*h//rows);a=im.crop(box);alpha=a.getchannel('A');bb=alpha.point(lambda x:255 if x>48 else 0).getbbox();assert bb
  a=a.crop((bb[0]-2,bb[1]-2,bb[2]+2,bb[3]+2));a.putalpha(a.getchannel('A').point(lambda x:0 if x<24 else x));a.thumbnail(sz,Image.Resampling.LANCZOS);out=Image.new('RGBA',(a.width+2,a.height+2));out.paste(a,(1,1));f=s/(id+'.png');out.save(f)
  meta[id]={'source':fname,'box':box,'crop':bb,'size':out.size,'pivot':[1+a.width*pivot[0],1+a.height*pivot[1]],'sha':sha(f)}
heads=[('down_head',(43,38),(.5,.88)),('se_head',(45,38),(.48,.87)),('right_head',(43,39),(.43,.88)),('ne_head',(43,39),(.45,.88)),('up_head',(43,38),(.5,.88))]
bodies=[('down_body',(38,31),(.5,.94)),('se_body',(45,32),(.5,.94)),('right_body',(48,32),(.5,.94)),('ne_body',(44,32),(.5,.94)),('up_body',(37,32),(.5,.94))]
split('cat-parts-original.png',4,3,heads+bodies+[('tail_base',(27,18),(.13,.48)),('tail_tip',(16,15),(.24,.76))])
split('cat-expressions-original.png',3,2,[('down_happy',(43,38),(.5,.88)),('se_happy',(45,38),(.48,.87)),('right_happy',(43,39),(.43,.88)),('down_surprised',(43,38),(.5,.88)),('se_surprised',(45,38),(.48,.87)),('star',(12,12),(.5,.5))])
(p/'source'/'receipt.json').write_text(json.dumps(meta,indent=2)+'\n')
