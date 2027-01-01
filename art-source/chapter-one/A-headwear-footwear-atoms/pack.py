"""Four independent five-view headwear/footwear sets. Build a test-only candidate
augmentation of a read-only female wardrobe snapshot, never change main assets."""
from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np,hashlib,json,sys,math
r=Path(__file__).parent; snap=Path(sys.argv[1]); dest=Path(sys.argv[2]);dest.mkdir(exist_ok=True,parents=True)
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
dirs=['down','se','right','ne','up']
sets=[('trail-hat','森径皮帽','hat','hats',0,'leather'),('moon-cap','月华亚麻帽','hat','hats',1,'linen'),('trail-boots','森径系带靴','shoes','shoes',0,'leather'),('moon-boots','月华软革鞋','shoes','shoes',1,'soft leather')]
packs=json.loads((snap/'layers.json').read_text());atlas=Image.open(snap/'layers.webp').convert('RGBA')
origSize=atlas.size; aw=max(atlas.width,2048); new=Image.new('RGBA',(aw,atlas.height+600));new.paste(atlas,(0,0));tx=4;ty=atlas.height+4;rowH=0
items=[];candidates={}
for id,label,slot,file,row,mat in sets:
    original=r/'source'/f'{file}.png';im=Image.open(original).convert('RGBA');w,h=im.size;parts={};packs['catalog'][slot][id]=label
    for i,d in enumerate(dirs):
        rect=(w*i//5,h*row//2,w*(i+1)//5,h*(row+1)//2);cell=im.crop(rect);a=np.array(cell);L,_=ndimage.label(a[:,:,3]>=110,structure=np.ones((3,3)));cnt=np.bincount(L.ravel());cnt[0]=0
        assert cnt.max()>1000;keep=ndimage.binary_dilation(L==cnt.argmax(),iterations=2);a[:,:,3]=np.where(keep,a[:,:,3],0);a[a[:,:,3]<10]=0;a[a[:,:,3]==0,:3]=0
        im2=Image.fromarray(a);bb=im2.getbbox();assert min(bb[0],bb[1],cell.width-bb[2],cell.height-bb[3])>0,(id,d,bb)
        raw=im2.crop(bb);name=id+'-'+d;raw.save(r/f'atoms/{name}-raw.png')
        logical=min(64,max(raw.size)//4);lw,lh=[int(z*logical/max(raw.size)) for z in raw.size];assert lw*4<=raw.width and lh*4<=raw.height
        for den in [1,4]:raw.resize((lw*den,lh*den),Image.Resampling.LANCZOS).save(r/f'atoms/{name}-{den}x.png')
        item=dict(id=name,view=d,set=id,slot=slot,source=f'source/{file}.png',sourceSha256=sha(original),sourceRect=[rect[0]+bb[0],rect[1]+bb[1],rect[0]+bb[2],rect[1]+bb[3]],sourceSize=list(raw.size),logicalSize=[lw,lh],raw=f'atoms/{name}-raw.png',art1x=f'atoms/{name}-1x.png',art4x=f'atoms/{name}-4x.png')
        items.append(item)
        # Only the temporary proof atlas gets original raw art appended. Repo candidate stores
        # independent image paths and per-view boxes, not the current unpublished base body.
        if tx+raw.width+4>aw:tx=4;ty+=rowH+4;rowH=0
        if ty+raw.height+4>new.height:
            bigger=Image.new('RGBA',(aw,ty+raw.height+604));bigger.paste(new,(0,0));new=bigger
        new.paste(raw,(tx,ty));uv=[tx,ty,raw.width,raw.height];tx+=raw.width+4;rowH=max(rowH,raw.height)
        view=packs['views'][d];ref=view['items'][slot]['guild'];mapping={};proof={}
        for bone,value in ref.items():
            x,y,bw,bh=value['box'];ratio=raw.width/raw.height
            if slot=='hat':
                # Head band stays at same reference brow line; for linen ribbon
                # lower tips extend below brim rather than lifting the cap itself.
                targetW=378 if id=='trail-hat' else 380;targetH=255 if id=='trail-hat' else 285
                h2=min(targetH,targetW/ratio);w2=h2*ratio;anchor=.95 if id=='trail-hat' else .79
                mid=x+bw*.5;bottom=y+bh;box=[round(mid-w2*.5),round(bottom-h2*anchor),round(w2),round(h2)]
            else:
                h2=min(bh,bw/ratio);w2=h2*ratio
                box=[round(x+(bw-w2)/2),round(y+bh-h2),round(w2),round(h2)]
                # Existing leg clipping keeps the ankle connected to this shoe start.
                assert box[1]+box[3]==y+bh
            mapping[bone]=dict(uv=uv,box=box,mode=value['mode'])
            proof[bone]=dict(texture=item['raw'],box=box,mode=value['mode'],referenceBox=value['box'])
        view['items'][slot][id]=mapping;parts[d]=proof
    candidates[id]=dict(id=id,name=label,slot=slot,material=mat,views=parts,mirror={'left':'right','sw':'se','nw':'ne'})
new=new.crop((0,0,aw,ty+rowH+4));new.save(dest/'layers.png')
(dest/'layers.json').write_text(json.dumps(packs,separators=(',',':')))
report=dict(scope='independent candidate textures and preview-only retarget boxes against unpublished female wardrobe snapshot, not runtime registration',snapshot=dict(layersJsonSha256=sha(snap/'layers.json'),layersWebpSha256=sha(snap/'layers.webp'),baseSize=list(origSize)),candidates=list(candidates.values()),items=items)
(r/'asset-manifest.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print('20 original independent cutouts / 4 distinct five-view wearable atom groups, augmented preview atlas',new.size)
