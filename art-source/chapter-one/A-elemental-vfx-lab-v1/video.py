"""Silent quick proof from true MZ rendered frames; no additional animated effects."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import base64,io,json,sys,subprocess,tempfile
r=Path(__file__).parent;f=json.loads((r/'.frames.json').read_text())
bg=Image.open(r/'preview/game-floor.png').convert('RGBA');data=[('fire-flow','FIRE / FLUID'),('water-wave','WATER / WAVE'),('thunder-chain','THUNDER / BRANCHES'),('earth-shatter','EARTH / PARTICLES')]
imgs={k:[Image.open(io.BytesIO(base64.b64decode(x))).convert('RGBA') for x in f[k]['combination']['images']] for k,_ in data};font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',17)
man=json.loads((r/'asset-manifest.json').read_text());anchors={e['id']:e['anchor'] for e in man['effects']}
def frame(k,t):c=f[k]['combination'];p=min((t%(c['duration']+530))//40,c['count']-1);return imgs[k][p]
with tempfile.TemporaryDirectory(prefix='dot-elemental-video-') as root:
 out=Path(root)
 for i in range(170):
  t=i*40;canvas=Image.new('RGB',(720,760),'#17232a');d=ImageDraw.Draw(canvas)
  if t<4800:
   d.text((12,10),'PIXEL ISEKAI / FIELD + TEXTURED PARTICLE VFX',font=font,fill='#e5c583')
   for idx,(key,label) in enumerate(data):
    x=10+idx%2*355;y=38+idx//2*356;scene=bg.resize((344,344),Image.Resampling.NEAREST);scene.alpha_composite(frame(key,t).resize((320,320),Image.Resampling.LANCZOS),(12,12));canvas.paste(scene.convert('RGB'),(x,y));d.rectangle((x,y,x+344,y+30),fill='#25333e');d.text((x+8,y+4),label,font=font,fill='#e1eee9')
  else:
   d.text((12,10),'SIMULTANEOUS ELEMENTAL CONTEXT / VISUAL ONLY',font=font,fill='#e5c583')
   field=Image.new('RGBA',(700,700),'#243344');tile=bg.resize((350,350),Image.Resampling.NEAREST)
   for x in [0,350]:
    for y in [0,350]:field.alpha_composite(tile,(x,y))
   pts=[(155,365),(305,435),(470,280),(555,435)]
   for idx,(key,_) in enumerate(data):
    image=frame(key,t-4800+idx*120);a=anchors[key];scale=.80;px=round(pts[idx][0]-a[0]*scale);py=round(pts[idx][1]-a[1]*scale);field.alpha_composite(image.resize((307,307),Image.Resampling.LANCZOS),(px,py))
   canvas.paste(field.convert('RGB'),(10,38))
  canvas.save(out/f'{i:04}.png')
 subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate','25','-i',str(out/'%04d.png'),'-c:v','libx264','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart','-an',sys.argv[1]],check=True)
