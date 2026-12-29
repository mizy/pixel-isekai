"""Bake additive workshop/tower variants using measured transparent inter-object gaps."""
import hashlib,json,sys
from pathlib import Path
from PIL import Image
root=Path(sys.argv[1]);dest=root/'baked';dest.mkdir(exist_ok=True)
atlas=root/'original-atlas.png';im=Image.open(atlas).convert('RGBA');assert im.size==(1278,1230)
spec=(
 ('smithy_v2_hearth',58,'furniture',(23,0,427,405),None),
 ('smithy_v2_anvil',35,'furniture',(463,72,806,414),None),
 ('smithy_v2_bellows',36,'prop',(861,87,1264,380),None),
 ('smithy_v2_tool_rack',43,'wall-decor',(37,470,392,782),None),
 ('smithy_v2_workbench',67,'furniture',(407,475,856,784),None),
 ('tower_v2_bookshelf',45,'furniture',(884,390,1241,797),None),
 ('tower_v2_open_tome',24,'prop',(25,879,440,1162),None),
 ('tower_v2_armillary',36,'furniture',(479,786,804,1209),None),
 ('tower_v2_crystal',24,'furniture',(958,797,1154,1216),47),
)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
assets=[]
for id,w,kind,bounds,cap in spec:
 cell=im.crop(bounds);alpha=cell.getchannel('A').point(lambda x:0 if x<16 else x);cell.putalpha(alpha)
 b=alpha.getbbox();assert b;crop=cell.crop(b)
 h=round(w*crop.height/crop.width)
 if cap and h>cap:w=round(cap*crop.width/crop.height);h=cap
 sprite=crop.resize((w*3,h*3),Image.Resampling.LANCZOS)
 sprite.putalpha(sprite.getchannel('A').point(lambda x:0 if x<5 else x))
 out=Image.new('RGBA',((w+4)*3,(h+4)*3));out.paste(sprite,(6,6));file=id+'.png';out.save(dest/file,optimize=True)
 assets.append({'id':id,'kind':kind,'source':0,'sourceBBox':[bounds[0]+b[0],bounds[1]+b[1],b[2]-b[0],b[3]-b[1]],'logicalWidth':w+4,'logicalHeight':h+4,'artWidth':w,'artHeight':h,'pad':2,'anchor':{'x':w//2+2,'y':h+2},'file':file,'hdScale':3,'collision':'not-defined','family':'workshop-tower-v2','sourceSha256':sha(dest/file)})
(dest/'interior-art.json').write_text(json.dumps({'schema':'pixel-isekai.workshop-tower-life.v1','scope':'standalone-art-only','logicalTileSize':16,'hdScale':3,'sources':[{'file':'original-atlas.png','sha256':sha(atlas)}],'assets':assets},indent=2)+'\n')
print([(a['id'],a['logicalWidth'],a['logicalHeight']) for a in assets])
