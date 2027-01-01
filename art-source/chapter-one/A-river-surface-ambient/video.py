from pathlib import Path
from PIL import Image
import subprocess,sys,json
r=Path(__file__).parent;dest=r/'.proof/video/combined';dest.mkdir(exist_ok=True)
# Two consecutive 3.2 s loops, paired real MZ scene compositions. Silent.
for j in range(128):
 i=j%64;c=Image.new('RGB',(960,384))
 for x,k in enumerate(['riverside','village']):c.paste(Image.open(r/'.proof/video'/k/f'{i:02d}.png').convert('RGB'),(x*480,0))
 c.save(dest/f'{j:04d}.png')
out=Path(sys.argv[1]);subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-framerate','20','-i',str(dest/'%04d.png'),'-an','-c:v','libx264','-pix_fmt','yuv420p','-crf','19',str(out)],check=True)
f=json.loads(subprocess.check_output(['ffprobe','-v','error','-count_frames','-show_streams','-show_format','-of','json',str(out)]))
s=f['streams'][0];assert len(f['streams'])==1 and s['codec_type']=='video' and int(s['nb_read_frames'])==128 and s['width']==960 and s['height']==384 and abs(float(f['format']['duration'])-6.4)<.01
(r/'video-report.json').write_text(json.dumps({'width':s['width'],'height':s['height'],'fps':s['avg_frame_rate'],'frames':int(s['nb_read_frames']),'seconds':float(f['format']['duration']),'audio':False},indent=2)+'\n')
