from PIL import Image
import numpy as np,hashlib,json
from pathlib import Path
p=Path(__file__).resolve().parent/'source'
im=Image.open(p/'ferryman-portrait-original.png').convert('RGBA');a=np.array(im);a[a[:,:,3]<12]=0;s=Image.fromarray(a);s=s.crop(s.getbbox());s.thumbnail((500,500),Image.Resampling.LANCZOS);final=Image.new('RGBA',(512,512));final.paste(s,((512-s.width)//2,(512-s.height)//2));final.save(p/'ferryman-portrait.png')
r={f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in p.glob('*.png')};(p/'receipt.json').write_text(json.dumps({'images':r,'output':[512,512],'bbox':final.getbbox(),'transparent':True},indent=2)+'\n')
