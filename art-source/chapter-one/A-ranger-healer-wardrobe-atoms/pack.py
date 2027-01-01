"""Independent five-view garment components, candidate preview only."""
from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np, hashlib, json, sys
r=Path(__file__).parent;snap=Path(sys.argv[1]);dest=Path(sys.argv[2]);dest.mkdir(exist_ok=True,parents=True)
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
dirs=['down','se','right','ne','up']
sets=[('trail-vest','森径蜡布马甲','coat','trail',[(0,'body'),(2,'sleeve')],'waxed cloth, leather'),('trail-skirt','森径野外裙','skirt','trail',[(1,'skirt')],'layered wool, leather'),('moon-blouse','月华医师上衣','coat','moon',[(0,'body'),(2,'sleeve')],'ivory linen, lavender sash'),('moon-skirt','月华织物裙','skirt','moon',[(1,'skirt')],'woven fabric, embroidery')]
packs=json.loads((snap/'layers.json').read_text());atlas=Image.open(snap/'layers.webp').convert('RGBA');aw=max(atlas.width,2048);new=Image.new('RGBA',(aw,atlas.height+1200));new.paste(atlas,(0,0));tx=4;ty=atlas.height+4;rowH=0
items=[];candidates={}
for id,label,slot,stem,rows,mat in sets:
  original=r/'source'/f'{stem}.png';im=Image.open(original).convert('RGBA');w,h=im.size;parts={};packs['catalog'][slot][id]=label
  # Source sheets are divided by measured transparent gutters, optionally supplied per sheet.
  boxes=json.loads((r/'source/cells.json').read_text()).get(stem,{}) if (r/'source/cells.json').exists() else {}
  for i,d in enumerate(dirs):
    mapping={};proof={};ref=packs['views'][d]['items'][slot]['guild']
    for row,kind in rows:
      rect=boxes.get(str(row),{}).get(str(i),[w*i//5,h*row//3,w*(i+1)//5,h*(row+1)//3]);cell=im.crop(rect);a=np.array(cell);L,_=ndimage.label(a[:,:,3]>=100,structure=np.ones((3,3)));cnt=np.bincount(L.ravel());cnt[0]=0
      assert cnt.max()>1000,(id,d,kind);keep=ndimage.binary_dilation(L==cnt.argmax(),iterations=2);a[:,:,3]=np.where(keep,a[:,:,3],0);a[a[:,:,3]<10]=0;a[a[:,:,3]==0,:3]=0
      crop=Image.fromarray(a);bb=crop.getbbox();assert min(bb[0],bb[1],cell.width-bb[2],cell.height-bb[3])>=1,(id,d,kind,bb,cell.size)
      raw=crop.crop(bb);key=id+'-'+kind+'-'+d;raw.save(r/f'atoms/{key}-raw.png')
      logical=min(80,max(raw.size)//4);lw,lh=[max(1,int(z*logical/max(raw.size))) for z in raw.size];assert lw*4<=raw.width and lh*4<=raw.height
      for den in [1,4]:raw.resize((lw*den,lh*den),Image.Resampling.LANCZOS).save(r/f'atoms/{key}-{den}x.png')
      item=dict(id=key,view=d,part=kind,set=id,slot=slot,source=f'source/{stem}.png',sourceSha256=sha(original),sourceRect=[rect[0]+bb[0],rect[1]+bb[1],rect[0]+bb[2],rect[1]+bb[3]],sourceSize=list(raw.size),logicalSize=[lw,lh],raw=f'atoms/{key}-raw.png',art1x=f'atoms/{key}-1x.png',art4x=f'atoms/{key}-4x.png');items.append(item)
      if tx+raw.width+4>aw:tx=4;ty+=rowH+4;rowH=0
      if ty+raw.height+4>new.height:
        large=Image.new('RGBA',(aw,ty+raw.height+1200));large.paste(new,(0,0));new=large
      new.paste(raw,(tx,ty));uv=[tx,ty,raw.width,raw.height];tx+=raw.width+4;rowH=max(rowH,raw.height)
      for bone in ['farArm','nearArm'] if kind=='sleeve' else [kind]:
        value=ref[bone];box=value['box'].copy();entry={k:v for k,v in value.items() if k not in ['uv','box','native']};entry.update(uv=uv,box=box)
        # Use verified shared reference boxes and existing torso occlusion. Skirt itself is an
        # independently mapped full UV surface, deformed by the six-row live skirt mesh.
        mapping[bone]=entry;proof[bone]=dict(texture=item['raw'],box=box,referenceBox=value['box'],**{k:v for k,v in entry.items() if k not in ['uv','box']})
    packs['views'][d]['items'][slot][id]=mapping;parts[d]=proof
  candidates[id]=dict(id=id,name=label,slot=slot,material=mat,views=parts,mirror={'left':'right','sw':'se','nw':'ne'})
new=new.crop((0,0,aw,ty+rowH+4));new.save(dest/'layers.png')
(dest/'layers.json').write_text(json.dumps(packs,separators=(',',':')))
report=dict(scope='independent candidate textures and preview-only retarget boxes against unpublished female wardrobe snapshot, not runtime registration',snapshot=dict(layersJsonSha256=sha(snap/'layers.json'),layersWebpSha256=sha(snap/'layers.webp'),baseSize=list(atlas.size)),candidates=list(candidates.values()),items=items)
(r/'asset-manifest.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(len(items),'original independent cutouts / 4 distinct five-view wearable atom groups, augmented preview atlas',new.size)
