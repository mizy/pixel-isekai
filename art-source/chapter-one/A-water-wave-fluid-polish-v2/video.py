"""Same-time V1/V2 native MZ clip proof and optional background refraction."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import io,json,sys,subprocess,tempfile
r=Path(__file__).parent;m=json.loads((r/'review-manifest.json').read_text())
def frames(key):
 q=m[key];a=Image.open(r/q['file']).convert('RGBA')
 return [a.crop((i%q['cols']*384,i//q['cols']*384,(i%q['cols']+1)*384,(i//q['cols']+1)*384)) for i in range(q['count'])]
old=frames('old');new=frames('combination');ref=frames('refraction');bg=Image.open(r/'preview/game-floor.png').convert('RGBA')
font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',19);small=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',14)
with tempfile.TemporaryDirectory(prefix='water-proof-') as root:
 out=Path(root)
 for i in range(150):
  j=min(43,(i%57));a=bg.copy();a.alpha_composite(old[min(j,len(old)-1)]);b=ref[j].copy();b.alpha_composite(new[j])
  c=Image.new('RGB',(960,550),'#142129');d=ImageDraw.Draw(c);d.text((14,9),'PIXEL ISEKAI / WATER BEFORE & AFTER',font=font,fill='#bfe4df');d.text((14,38),'V1 - luminous wave ring',font=font,fill='#d8e1df');d.text((494,38),'V2 - water film, crown & droplets',font=font,fill='#d8e1df')
  c.paste(a.convert('RGB').resize((470,470),Image.Resampling.LANCZOS),(5,66));c.paste(b.convert('RGB').resize((470,470),Image.Resampling.LANCZOS),(485,66));d.text((14,534),f'{j*40} ms | synchronized MZ frames | refraction preview, no gameplay integration',font=small,fill='#a6c9cc')
  c.save(out/f'{i:04}.png')
 subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate','25','-i',str(out/'%04d.png'),'-c:v','libx264','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart','-an',sys.argv[1]],check=True)
