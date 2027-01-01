from pathlib import Path
from PIL import Image
import numpy as np, json, hashlib
r=Path(__file__).parent
defs=[('relay','鸣弦雷链','lightning','sundial',.47),('rime','裂晶葬','ice-shards','compass',.68),('well','坠星井','gravity','swarm',.88),('halo','日蚀界','solar-ring','mirror',.78),('mirror','双生焰','flame','swarm',.66),('sundial','逆时针','time-pulse','halo',.55),('swarm','蜂巢惊鸣','spark-cloud','relay',.72),('compass','四方钉','cross-impact','rime',.40)]
out=[]
for j in range(2):
 f=r/'source'/f'sheet-{j+1}.png'; im=Image.open(f).convert('RGBA'); w,h=im.size
 assert np.mean(np.array(im.getchannel('A'))==0)>.15,(f,'transparent source required')
 for i in range(4):
  ident,name,kind,secondary,duration=defs[j*4+i]; x,y=i%2,i//2
  cell=im.crop((x*w//2,y*h//2,(x+1)*w//2,(y+1)*h//2)); a=np.array(cell)
  floor=28 if ident in ('relay','rime') else 7
  a[:,:,3]=np.clip((a[:,:,3].astype(float)-floor)*255/(255-floor),0,255).astype(np.uint8)
  a[a[:,:,3]==0]=0; pic=Image.fromarray(a); b=pic.getbbox(); assert b,(ident,'blank')
  assert min(b[0],b[1],cell.width-b[2],cell.height-b[3])>=2,(ident,'touching cell edge',b)
  raw=pic.crop(b); raw.save(r/'textures'/f'{ident}-raw.png')
  # one 64 logical canvas; each texture anchored at visual crop center, preserve shape
  factor=min(224/max(raw.size),1); sw,sh=[int(v*factor)//4*4 for v in raw.size]; assert sw>16 and sh>16
  for density in (1,4):
   canvas=Image.new('RGBA',(64*density,64*density)); resized=raw.resize((sw//4*density,sh//4*density),Image.Resampling.LANCZOS)
   x0=(canvas.width-resized.width)//2;y0=(canvas.height-resized.height)//2
   canvas.alpha_composite(resized,(x0,y0));canvas.save(r/'textures'/f'{ident}-{density}x.png')
  out.append(dict(id=ident,name=name,visual=kind,secondary=secondary,durationMs=round(duration*1000/40)*40,source=f'source/sheet-{j+1}.png',sha256=hashlib.sha256(f.read_bytes()).hexdigest(),crop=list(b),sourceSize=list(raw.size),logicalCanvas=[64,64],actualLogicalSize=[sw//4,sh//4],pivot=[32,32],density=[1,4],raw=f'textures/{ident}-raw.png',texture=f'textures/{ident}-4x.png',production=f'textures/{ident}-1x.png'))
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='original texture atoms and standalone editable visual candidates only; no gameplay integration',items=out),ensure_ascii=False,indent=2)+'\n')
print('packed',len(out),'independent high-res effects')
