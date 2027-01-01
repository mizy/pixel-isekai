from PIL import Image
import numpy as np
import json,hashlib
from pathlib import Path
root=Path(__file__).resolve().parent
repo=root.parents[2]
roles={'mira':(8,'米拉'),'roland':(2,'罗兰'),'geln':(1,'格伦'),'luna':(4,'露娜'),'aila':(6,'艾拉'),'hero':(0,'主角 · 冒险装'),'hero-civil':(16,'主角 · 冲锋衣')}
expressions=[('speak','说话'),('think','思考'),('surprise','惊讶')]
def sha(f): return hashlib.sha256(f.read_bytes()).hexdigest()
def clean(image):
    a=np.array(image.convert('RGBA'))
    a[a[...,3]<12]=0
    return Image.fromarray(a)
records=[]
for role,(index,name) in roles.items():
    folder=root/role; sheet=folder/'source'/'expression-original.png'
    if not sheet.is_file(): continue
    src=repo/'public/assets/ai/portraits-hd'/f'{role}.png'
    original=clean(Image.open(src))
    bbox=original.getbbox()
    assert original.size==(512,512)
    raw=clean(Image.open(sheet)); w,h=raw.size
    row={'id':role,'index':index,'name':name,'neutral':str(src.relative_to(repo)),'neutralSha256':sha(src),'sheetSha256':sha(sheet),'rawSize':[w,h],'originalBbox':bbox,'variants':[]}
    for n,(expr,label) in enumerate(expressions+[('comparison-neutral','生成中性供比对')]):
        cell=raw.crop((n%2*w//2,n//2*h//2,(n%2+1)*w//2,(n//2+1)*h//2))
        # Geln sheet top row has a wide empty gutter; trim below first-row torso to avoid next-row hair tips.
        if role=='geln' and n<2: cell=cell.crop((0,0,cell.width,round(h*.47)))
        bounds=cell.getbbox()
        assert bounds and bounds[2]-bounds[0]>w*.18 and bounds[3]-bounds[1]>h*.2,(role,expr,bounds)
        # Source output only: crop one panel, preserve its aspect and align bottom/head centre
        aw,ah=bbox[2]-bbox[0],bbox[3]-bbox[1]
        art=cell.crop(bounds)
        ratio=min(aw/art.width,ah/art.height)
        art=art.resize((round(art.width*ratio),round(art.height*ratio)),Image.Resampling.LANCZOS)
        canvas=Image.new('RGBA',(512,512))
        canvas.paste(art,(round((bbox[0]+bbox[2]-art.width)/2),bbox[3]-art.height))
        dst=folder/(expr+'.png')
        canvas.save(dst)
        assert canvas.getextrema()[3][0]==0
        row['variants'].append({'expression':expr,'label':label,'path':str(dst.relative_to(root)),'sha256':sha(dst),'cellBbox':bounds,'packedBbox':canvas.getbbox()})
    records.append(row)
(root/'receipts.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n')
(root/'studio.json').write_text(json.dumps([{'factory':'actor','target':r['id'],'name':f"D.A4 {r['name']} · {v['label']}",'kind':'portrait','version':r['id']+'-'+v['expression'],'image':v['path']} for r in records for v in r['variants'][:3]],ensure_ascii=False,indent=2)+'\n')
assert records
