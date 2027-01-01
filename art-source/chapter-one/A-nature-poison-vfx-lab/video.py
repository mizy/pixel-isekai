"""Silent true native rendered frames, no extra animated effects."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import base64,io,json,sys,subprocess,tempfile
r=Path(__file__).parent;f=json.loads((r/'.frames.json').read_text());bg=Image.open(r/'preview/game-floor.png').convert('RGBA')
data=[('nature-root','NATURE / ROOTED GROWTH'),('poison-bloom','POISON / LOW MIST + BUBBLES')]
imgs={k:[Image.open(io.BytesIO(base64.b64decode(x))).convert('RGBA') for x in f[k]['combination']['images']] for k,_ in data}
font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',20)
with tempfile.TemporaryDirectory(prefix='dot-nature-poison-video-') as root:
 out=Path(root)
 for i in range(150):
  t=i*40; canvas=Image.new('RGB',(960,550),'#17232a');d=ImageDraw.Draw(canvas)
  d.text((16,10),'PIXEL ISEKAI / TWO REUSABLE ELEMENTAL ATOMS',font=font,fill='#e5c583')
  for idx,(key,label) in enumerate(data):
   x=12+idx*474;y=52;scene=bg.resize((460,460),Image.Resampling.NEAREST);c=f[key]['combination'];p=min((t%(c['duration']+600))//40,c['count']-1);scene.alpha_composite(imgs[key][p].resize((420,420),Image.Resampling.LANCZOS),(20,20));canvas.paste(scene.convert('RGB'),(x,y));d.rectangle((x,y,x+460,y+34),fill='#25333e');d.text((x+8,y+5),label,font=font,fill='#e1eee9')
  d.text((16,518),'Native MZ Animate frames / visual preview only',font=font,fill='#b6c8c2')
  canvas.save(out/f'{i:04}.png')
 subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate','25','-i',str(out/'%04d.png'),'-c:v','libx264','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart','-an',sys.argv[1]],check=True)
