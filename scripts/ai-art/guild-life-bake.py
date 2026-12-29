"""Bake additive guild-specific art variants; original common library stays untouched."""
import hashlib,json,sys
from pathlib import Path
from PIL import Image
root=Path(sys.argv[1])
dest=root/'baked';dest.mkdir(exist_ok=True)
atlas=root/'original-atlas.png'
im=Image.open(atlas).convert('RGBA');assert im.size==(1262,1246)
spec=(
 ('guild_v2_desk_bell',12,'prop'),('guild_v2_closed_ledger',24,'prop'),('guild_v2_notice_board',50,'wall-decor'),
 ('guild_v2_waiting_bench',48,'furniture'),('guild_v2_strategy_table',64,'furniture'),('guild_v2_scroll_archive',43,'furniture'),
 ('guild_v2_book_archive',43,'furniture'),('guild_v2_dispatch_crate',29,'furniture'),('guild_v2_wax_station',20,'prop'),
)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
assets=[]
for i,(id,w,kind) in enumerate(spec):
 row,col=divmod(i,3)
 # The bottom two right cells are individually isolated at x836 rather
 # than nominal grid x841; the actual transparent gap is measured there.
 xs=[0,421,836,1262] if row==2 else [0,421,841,1262]
 ys=[0,415,831,1246]
 bounds=(xs[col],ys[row],xs[col+1],ys[row+1]);cell=im.crop(bounds)
 alpha=cell.getchannel('A').point(lambda x:0 if x<16 else x)
 cell.putalpha(alpha);b=alpha.getbbox();assert b
 cropped=cell.crop(b);h=round(w*cropped.height/cropped.width)
 assert h>=9
 sprite=cropped.resize((w*3,h*3),Image.Resampling.LANCZOS)
 sprite.putalpha(sprite.getchannel('A').point(lambda x:0 if x<5 else x))
 out=Image.new('RGBA',((w+4)*3,(h+4)*3));out.paste(sprite,(6,6));file=id+'.png';out.save(dest/file,optimize=True)
 assets.append({'id':id,'kind':kind,'source':0,'sourceBBox':[bounds[0]+b[0],bounds[1]+b[1],b[2]-b[0],b[3]-b[1]],'logicalWidth':w+4,'logicalHeight':h+4,'artWidth':w,'artHeight':h,'pad':2,'anchor':{'x':w//2+2,'y':h+2},'file':file,'hdScale':3,'collision':'not-defined','family':'morningstar-guild-v2','sourceSha256':sha(dest/file)})
(dest/'interior-art.json').write_text(json.dumps({'schema':'pixel-isekai.guild-life-art.v1','scope':'standalone-art-only','logicalTileSize':16,'hdScale':3,'sources':[{'file':'original-atlas.png','sha256':sha(atlas)}],'assets':assets},indent=2)+'\n')
print([(a['id'],a['logicalWidth'],a['logicalHeight']) for a in assets])
