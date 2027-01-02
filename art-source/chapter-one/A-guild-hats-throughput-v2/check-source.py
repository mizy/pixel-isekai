from pathlib import Path
import hashlib,json
from PIL import Image
import numpy as np
d=Path(__file__).resolve().parent;p=json.loads((d/'source-provenance.json').read_text());rows=[]
assert hashlib.sha256((d/p['source']).read_bytes()).hexdigest()==p['sourceSHA256']
for r in p['records']:
 raw=Image.open(d/r['raw']);base=d/r['raw'].replace('-raw.png','');lo=Image.open(str(base)+'-1x.png');hi=Image.open(str(base)+'-4x.png')
 l=np.array(lo.convert('RGBA'))[:,:,3]>=128;h=np.array(hi.resize(lo.size,Image.Resampling.LANCZOS))[:,:,3]>=128
 original=list(raw.size);ratio=min(original[0]/lo.width,original[1]/lo.height)
 row={'id':r['id'],'direction':r['direction'],'raw':original,'logical':list(lo.size),'actual4x':list(hi.size),'minNativePixelsPerLogical':ratio,'normalizedAlphaIoU':float((l&h).sum()/(l|h).sum()),'rawSha256':hashlib.sha256((d/r['raw']).read_bytes()).hexdigest()}
 assert ratio>=4 and hi.size==(4*lo.width,4*lo.height) and row['normalizedAlphaIoU']>=.98
 rows.append(row)
assert len({r['rawSha256'] for r in rows})==10
(d/'preview/source-density.json').write_text(json.dumps({'scope':'Distinct raw cuts and genuine 1x/4x normalized density; visual geometry is separately measured in native renderer.','rows':rows,'minimumIoU':min(r['normalizedAlphaIoU'] for r in rows),'minimumDensity':min(r['minNativePixelsPerLogical'] for r in rows)},indent=2)+'\n')
print([(x['id'],x['direction'],x['normalizedAlphaIoU']) for x in rows])
