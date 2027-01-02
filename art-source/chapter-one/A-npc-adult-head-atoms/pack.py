"""Build two categorized importable pages from ten separate source layers per identity.
Use actual crops, no redraw; preserve alpha, retain original source density.
Coordinates use current native male head origin; hair boxes normalize profile.hair 1.16.
"""
import json
from pathlib import Path
import numpy as np
from scipy.ndimage import label, binary_dilation, binary_fill_holes
from PIL import Image,ImageDraw,ImageFont
HERE=Path(__file__).resolve().parent
REPO=HERE.parents[2]
dirs=['down','se','right','ne','up']
people={'geln':('格伦·赤铜络腮胡','赤铜·蓬松短发'),'balo':('巴洛·栗色卷胡','栗色·波浪卷发'),'pip':('老皮·银白胡须','银白·花白短发')}
# Native male skull reference bounds are measured from the actual five base texture cells.
centers=[3.5,6,7,19, -1]
widths=[334,321,333,325,335]
# Hair should cover the top of the head, while leaving forehead, cheeks and ears readable.
# Layout calibrated against the actual standalone face cutouts and profile.hair.
hair_width=[378,373,385,381,375]
hair_top=[-380,-381,-385,-388,-386]
hair_height=[272,270,292,314,317]
def crop_component(im,cell):
    a=np.array(im.crop(cell).convert('RGBA'))
    mask=a[:,:,3]>96
    l,n=label(mask); counts=np.bincount(l.ravel()); counts[0]=0
    largest=int(counts.argmax()); assert counts[largest]>25000, (cell,counts[largest])
    mask=binary_dilation(l==largest,iterations=2);a[:,:,3]=np.where(mask,a[:,:,3],0)
    a[a[:,:,3]<7]=0
    out=Image.fromarray(a);return out.crop(out.getbbox())
entries={'face':[],'hair':[]}; assets={'face':[],'hair':[]}; density=[]
canvas=Image.new('RGBA',(5*500,3*470),(35,43,57,255));d=ImageDraw.Draw(canvas)
for ri,(who,names) in enumerate(people.items()):
    im=Image.open(HERE/'source'/f'{who}.png').convert('RGBA')
    assert im.size==(2172,724)
    atom={slot:{'slot':slot,'id':f'dot-{who}-{slot}','name':names[k],'views':{}} for k,slot in enumerate(['face','hair'])}
    for di,di_name in enumerate(dirs):
        for si,slot in enumerate(['face','hair']):
            # All source heads' lower edge < 395 and hair begins > 398.
            y0,y1=(0,396) if si==0 else (396,724)
            x0,x1=round(di*im.width/5),round((di+1)*im.width/5)
            c=crop_component(im,(x0,y0,x1,y1))
            stem=f'{who}-{di_name}-{slot}'
            c.save(HERE/'atoms'/f'{stem}-raw.png')
            low=(c.width//4,c.height//4);high=(low[0]*4,low[1]*4)
            for density_name,dim in [('1x',low),('4x',high)]:
                c.resize(dim,Image.Resampling.LANCZOS).save(HERE/'atoms'/f'{stem}-{density_name}.png')
            density.append({'atom':f'dot-{who}-{slot}','dir':di_name,'sourcePixels':list(c.size),'logical1x':list(low),'native4x':list(high),'upscale':False})
            assets[slot].append((atom[slot],di_name,c))
            if slot=='face':
                box=[centers[di]-widths[di]/2,-347,widths[di],350]
                mode='replace'
            else:
                w=hair_width[di];h=hair_height[di];x=centers[di]-w/2;top=hair_top[di]
                box=[round(v/1.16,5) for v in [x,top,w,h]]
                # Seat the two high hairlines on the front and side scalp bands.
                if who in ('balo','pip') and di_name in ('down','se','right'):
                    box[1]=round(box[1]+12,5)
                mode='over'
            atom[slot]['views'][di_name]={'head':{'uv':None,'box':box,'mode':mode}}
        # Display measured face + hair in actual male profile size, with anchor at (250,415).
        for slot,factor in [('face',1),('hair',1.16)]:
            a=atom[slot]['views'][di_name]['head']['box'];x,y,w,h=[round(v*factor) for v in a]
            c=assets[slot][-1][2].resize((w,h),Image.Resampling.LANCZOS)
            canvas.alpha_composite(c,(di*500+250+x,ri*470+425+y))
    for s in entries:entries[s].append(atom[s])
for slot,folder in [('face','faces'),('hair','hair')]:
    output=REPO/'art-source/actor-parts'/folder
    output.mkdir(parents=True,exist_ok=True)
    page=Image.new('RGBA',(2172,1280))
    for i,(a,di,c) in enumerate(assets[slot]):
        x=(i%5)*432+4;y=(i//5)*424+4
        assert c.width <=424 and c.height <=416
        a['views'][di]['head']['uv']=[x,y,c.width,c.height]
        page.alpha_composite(c,(x,y))
    page.save(output/'dot-adult-npc-heads.png',optimize=True)
    (output/'dot-adult-npc-heads.json').write_text(json.dumps(entries[slot],ensure_ascii=False,indent=2)+'\n')
canvas.save(HERE/'preview'/'fit-original-scale.png')
(HERE/'density.json').write_text(json.dumps(density,ensure_ascii=False,indent=2)+'\n')
print('30 genuine source components; 6 atoms; 2 categorized pages')
