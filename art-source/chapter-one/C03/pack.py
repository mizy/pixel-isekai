from PIL import Image
from pathlib import Path
import json,hashlib
p=Path(__file__).resolve().parent;src=p/'lost-clasp-original.png';a=Image.open(src).convert('RGBA')
assert a.getchannel('A').getextrema()[0]==0
b=a.getchannel('A').point(lambda x:255 if x>=32 else 0).getbbox();a=a.crop(b);a.thumbnail((22,22),Image.Resampling.BOX)
out=Image.new('RGBA',(24,24));out.paste(a,((24-a.width)//2,(24-a.height)//2));out.save(p/'lost-clasp.png')
(p/'asset-receipt.json').write_text(json.dumps({'id':'tavern_lost_clasp','source':src.name,'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'crop':b,'size':[24,24],'usage':'proposed quest item icon only; original traveler pack is a fixed clue, no new runtime item registration'},indent=2)+'\n')
