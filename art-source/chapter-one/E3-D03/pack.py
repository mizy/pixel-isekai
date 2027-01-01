"""Extract exact original generated pixels and retain the untouched smithy props."""
from pathlib import Path
from PIL import Image
import json
root=Path(__file__).resolve().parent
repo=root.parents[2]
src=root/'source'
sheet=Image.open(src/'geln-angles-hammer-sparks.png').convert('RGBA')
parts={
 'head-se':((0,0,768,512),(40,35),(0.5,0.97),32),
 'head-ne':((768,0,1536,512),(38,33),(0.5,0.97),32),
 'hammer':((0,512,768,1024),(38,21),(0.18,0.5),32),
 'sparks':((768,512,1536,1024),(36,24),(0.085,0.94),12),
}
receipt={}
for name,(box,size,pivot,threshold) in parts.items():
    part=sheet.crop(box)
    b=part.getchannel('A').point(lambda a:255 if a>=threshold else 0).getbbox()
    assert b
    cropped=part.crop(b).resize(size,Image.Resampling.BOX)
    out=Image.new('RGBA',(size[0]+4,size[1]+4));out.paste(cropped,(2,2))
    out.save(src/(name+'.png'))
    receipt[name]={'sourceBounds':box,'subBounds':b,'size':out.size,'pivot':[2+size[0]*pivot[0],2+size[1]*pivot[1]]}
    if name=='hammer':
        # Lower metal strike face: actual source alpha crop bottom, head center (not handle).
        receipt[name]['strikeFace']=[2+size[0]*0.85,2+size[1]*0.98]
    if name=='sparks':receipt[name]['origin']=receipt[name]['pivot']
for name in ['anvil','hearth']:
    im=Image.open(repo/'public/assets/ai/interiors/morningstar-smithy'/f'smithy_v2_{name}.webp').convert('RGBA')
    # Keep full original asset pixels, native scene scales are 56×50 and 124×126.
    im.save(src/(name+'.png'))
    receipt[name]={'size':im.size,'pixelSource':f'smithy_v2_{name}.webp'}
# Pulse reuses only existing high-luminance ember pixels within the native furnace
# opening; no new environment light, unchanged surrounding masonry.
flame_bounds=(55,116,125,145)
flame=Image.open(src/'hearth.png').crop(flame_bounds).convert('RGBA')
pixels=[]
for r,g,b,a in flame.getdata():
    alpha=min(a,max(0,round((r-105)*1.9))) if r>g*1.15 and g>b*1.45 else 0
    pixels.append((min(255,round(r*1.18)),min(255,round(g*1.28)),min(255,round(b*1.2)),alpha))
flame.putdata(pixels)
flame.save(src/'firePulse.png')
receipt['firePulse']={'size':flame.size,'pivot':[0,0],'sourceBounds':flame_bounds,'source':'original hearth flame only'}
receipt['anvil']['strikeTop']=[73,20] # exact visible horizontal anvil face in original 117×117
(root/'parts-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
