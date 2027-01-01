"""Prepare only missing profession sprites; preserve the standard Mira input and original prop."""
from pathlib import Path
from PIL import Image
import json,hashlib
p=Path(__file__).resolve().parent;repo=p.parents[2];s=p/'source'
im=Image.open(s/'mira-ledger-angles.png').convert('RGBA')
defs={'head-se':((0,0,768,512),(41,38),(.54,.97)),'head-ne':((768,0,1536,512),(38,37),(.51,.97)),'ledger-open':((0,512,768,1024),(34,20),(.5,.52)),'ledger-page':((768,512,1536,1024),(16,19),(.14,.91))}
receipt={}
for id,(bounds,size,pivot) in defs.items():
    crop=im.crop(bounds);b=crop.getchannel('A').point(lambda a:255 if a>=32 else 0).getbbox();assert b
    cut=crop.crop(b).resize(size,Image.Resampling.BOX)
    out=Image.new('RGBA',(size[0]+4,size[1]+4));out.paste(cut,(2,2));out.save(s/(id+'.png'))
    receipt[id]={'size':out.size,'sourceBounds':bounds,'subBounds':b,'pivot':[2+size[0]*pivot[0],2+size[1]*pivot[1]]}
# Preserve original closed ledger and quill; split transparently cropped props so quill does not disappear on opening.
old=repo/'public/assets/ai/interiors/morningstar-guild/guild_v2_closed_ledger.webp'
original=Image.open(old).convert('RGBA');original.save(s/'ledger-original.png')
for id,b in [('ledger-closed',(3,20,51,69)),('quill',(48,0,84,70))]:
    part=original.crop(b);r=part.getchannel('A').getbbox();part=part.crop(r)
    part.save(s/(id+'.png'));receipt[id]={'source':str(old.relative_to(repo)),'sourceBounds':b,'subBounds':r,'size':part.size,'pivot':[part.width*.5,part.height*.5]}
counter=repo/'public/assets/ai/interiors/morningstar-guild/guild_reception_counter.webp'
Image.open(counter).convert('RGBA').save(s/'counter.png')
receipt['counter']={'source':str(counter.relative_to(repo)),'size':Image.open(counter).size}
# Record exact unchanged frozen front source and old resident parts rather than recreating them.
for f in [repo/'art-source/hd-pair/front-walk-v5/mira/input.json',repo/'public/assets/actors/residents/2-parts.png',repo/'public/assets/ai/portraits-hd/mira.png',old,counter]:
    receipt[str(f.relative_to(repo))]={'sha256':hashlib.sha256(f.read_bytes()).hexdigest()}
(p/'parts-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
# Reuse the original frozen front HD part pixels in the profession action.
# Keep the original full arms; subdivide at the actual sleeve turn for separate elbow and wrist.
front=repo/'art-source/hd-pair/front-walk-v5/mira'
frozen=json.loads((front/'input.json').read_text())
scale=.08; actor_origin=[192,192]; native_foot=[352,1041]
def wpos(x,y):return [actor_origin[0]+(x-native_foot[0])*scale,actor_origin[1]+(y-native_foot[1])*scale]
frontmeta={}
for id in ['head','body','skirt','leg','boot','right','left']:
    img=Image.open(front/(id+'.png')).convert('RGBA')
    native=frozen['rig']['bones'][id][1:]
    base=frozen['parts'][next(i for i,v in enumerate(frozen['parts']) if v['id']==id)]['pivot']
    tl=[native[0]-base[0],native[1]-base[1]]
    if id in ['right','left']:
        # native sleeve fold occurs at y=136. Grip stays at lower skin pixels.
        slices=[(id+'-upper',(0,0,img.width,136),(15 if id=='right' else img.width-15,12)),
                (id+'-glove',(0,136,img.width,img.height),(img.width*.53,4))]
    else:
        slices=[(id,(0,0,img.width,img.height),tuple(base))]
    for name,bounds,pivot in slices:
        c=img.crop(bounds);size=(max(1,round(c.width*scale)),max(1,round(c.height*scale)))
        out=c.resize(size,Image.Resampling.BOX);out.save(s/('front-'+name+'.png'))
        px=pivot[0]*size[0]/c.width;py=pivot[1]*size[1]/c.height
        frontmeta[name]={'size':size,'pivot':[px,py],'anchor':wpos(tl[0]+bounds[0]+pivot[0],tl[1]+bounds[1]+pivot[1]),'source':str((front/(id+'.png')).relative_to(repo)),'crop':bounds}
        if name.endswith('-glove'):
            # actual distal palm at the center of the last opaque finger area
            grip=[c.width*.5,c.height-15]
            frontmeta[name]['gripLocal']=[grip[0]*size[0]/c.width-px,grip[1]*size[1]/c.height-py]
receipt['frozenFrontParts']=frontmeta
(p/'parts-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
