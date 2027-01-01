"""Pack real transparent original furniture atoms and actual kit recipes."""
from pathlib import Path
from PIL import Image
import numpy as np,json,hashlib
from scipy import ndimage
r=Path(__file__).parent;repo=r.parents[2]
defs=[
 ('writing-desk','蜂蜜木书桌','table','蜂蜜橡木、黄铜',56),
 ('spindle-chair','青绒曲背椅','chair','橡木、青绒',54),
 ('cream-sideboard','米白雕花边柜','shelf','彩漆、橡木',56),
 ('arch-bookcase','拱顶胡桃木书架','shelf','胡桃木、纸',58),
 ('ivory-fern','象牙釉盆蕨','plant','釉陶、蕨叶',55),
 ('wildflower-vase','暮紫花瓶','vase','釉陶、花叶',54),
 ('glazed-jars','三色窑釉陶罐','storage','陶、釉',56),
 ('embroidered-runner','绣金蔷薇织毯','rug','织物',56)]
items=[];sources=[]
rects=[[(40,49,689,520),(842,25,1120,520),(47,616,661,1156),(739,536,1220,1169)],[(50,4,616,585),(739,69,1178,576),(71,618,585,1187),(627,714,1278,1075)]]
for j in range(2):
 f=r/'source'/f'sheet-{j+1}.png';im=Image.open(f).convert('RGBA');W,H=im.size
 assert np.mean(np.array(im.getchannel('A'))==0)>.15
 for i in range(4):
  slug,label,slot,material,desired=defs[4*j+i];x,y=i%2,i//2
  rect=rects[j][i];cell=im.crop(rect);a=np.array(cell);mask=a[:,:,3]>=125
  lab,_=ndimage.label(mask);counts=np.bincount(lab.ravel());counts[0]=0;assert counts.max()>80
  support=ndimage.binary_dilation(counts[lab]>=max(10,counts.max()*.003),iterations=3)
  a[:,:,3]=np.where(support,a[:,:,3],0);a[a[:,:,3]<10]=0;a[a[:,:,3]==0,:3]=0
  cleaned=Image.fromarray(a);b=cleaned.getbbox();assert b and min(b[0],b[1],cell.width-b[2],cell.height-b[3])>=1,(slug,'clipped',b)
  crop=cleaned.crop(b);crop.save(r/f'{slug}-raw.png')
  length=min(desired,max(crop.size)//4)
  w,h=[int(v*length/max(crop.size)) for v in crop.size];assert w*4<=crop.width and h*4<=crop.height
  # Bottom-centered physical footprint anchor shared between both densities.
  x0=(64-w)//2;y0=58-h
  for den in (1,4):
   can=Image.new('RGBA',(64*den,64*den));can.alpha_composite(crop.resize((w*den,h*den),Image.Resampling.LANCZOS),(x0*den,y0*den));can.save(r/f'{slug}-{den}x.png')
  ident='dot-'+slug
  items.append(dict(id=ident,name=label,slot=slot,material=material,source=f'source/sheet-{j+1}.png',sourceSha256=hashlib.sha256(f.read_bytes()).hexdigest(),sourceRect=list(rect),crop=list(b),sourceSize=list(crop.size),logicalSize=[w,h],logicalCanvas=[64,64],anchor=[32,58],raw=f'{slug}-raw.png',art1x=f'{slug}-1x.png',art4x=f'{slug}-4x.png'))
  sources.append(dict(id=ident,label=label,group='原子 · 室内家具',slot=slot,material=material,source=f'art-source/scene-kit-v1/{r.name}/{slug}-4x.png'))
# Native original V2 motion frames, copied as separate QA controls only; not new atoms.
v2=repo/'art-source/chapter-one/A-scene-ambient-polish/review-frames'
st=Image.open(v2/'lamp-static.png').convert('RGBA');st.save(r/'lamp-proof/static.png')
sheet=Image.open(v2/'lamp.webp').convert('RGBA')
baseline=np.array(st).astype(np.int16)
frame_candidates=[]
for i in range(100):
 z=sheet.crop((i%6*384,i//6*384,(i%6+1)*384,(i//6+1)*384))
 d=np.abs(np.array(z).astype(np.int16)-baseline)
 frame_candidates.append((float(d[:,:,3].mean()+d[:,:,:3].mean()/4),i))
peak=max(frame_candidates)[1];frm=sheet.crop((peak%6*384,peak//6*384,(peak%6+1)*384,(peak//6+1)*384));frm.save(r/'lamp-proof/peak.png')
for name,label in [('static','V2壁灯·静态控制'),('peak','V2壁灯·实际峰值帧')]:
 sources.append(dict(id='dot-lamp-proof-'+name,label=label,group='已有壁灯实际摆位QA，不计新增',slot='light', material='已有MZ原生帧',source=f'art-source/scene-kit-v1/{r.name}/lamp-proof/{name}.png'))
# Locations below use same compatible atom in two actual kit-built compositions.
# Flat rugs and floor render first; furniture placed further back earlier.
def layer(ref,x,y,w,h=None,swap=False):return dict(ref=ref,box=[x,y,w,w if h is None else h],swap=swap)
mods=[]
def module(id,label,w,h,parts,slot='interior-corner'):mods.append(dict(id=id,label=label,group='原子 · 场景复用证据',slot=slot,w=w,h=h,parts=parts))
def room_base(wall):
 return [layer('floor',2.5*x,1.75*y,2.5,1.75) for y in range(4) for x in range(4)]+[layer(wall,2.5*x,0,2.5,2.1) for x in range(4)]
# The room views are deliberately 10x7 tiles to preserve realistic proportion. Walls use
# existing front elevations; foreground is a real existing wood floor texture.
module('dot-reading-nook','晨星公会 · 阅读一隅',10,7,room_base('frame')+[
 layer('dot-embroidered-runner',3.4,3.8,3.2),layer('dot-arch-bookcase',.55,.55,2.35,swap=True),
 layer('dot-cream-sideboard',6.75,1.2,2.6,swap=True),layer('dot-glazed-jars',7.35,.95,1.1),
 layer('dot-writing-desk',3.35,1.9,3.05,swap=True),layer('dot-wildflower-vase',4.95,2.35,.87),
 layer('dot-spindle-chair',6.4,3.7,1.45,swap=True),layer('dot-ivory-fern',.45,4.3,2.0)])
module('dot-resident-study','异世界民居 · 小书房',10,7,room_base('stone')+[
 layer('dot-embroidered-runner',1.15,3.7,3.2),layer('dot-cream-sideboard',.60,1.2,2.65,swap=True),
 layer('dot-glazed-jars',1.35,.95,1.1),layer('dot-arch-bookcase',6.60,.55,2.4,swap=True),
 layer('dot-writing-desk',3.7,1.9,3.1,swap=True),layer('dot-wildflower-vase',4.1,2.36,.84),
 layer('dot-spindle-chair',2.7,3.7,1.45,swap=True),layer('dot-ivory-fern',7.25,4.3,2.0)])
# Use exact renderer placement for old and corrected centered position. Transparent masks
# are separate actual kit modules, so measurement is independent of the wall backdrop.
for version,x in [('old',1.38),('centered',1.49)]:
 for mode in ['static','peak']:
  for base in ['frame','stone']:
   module(f'dot-lamp-{version}-{mode}-{base}',f'壁灯 {version} {mode} {base}',4,3,[layer(base,0,0,4,3),layer('dot-lamp-proof-'+mode,x,.48,1.05)],'lamp-wall-qa')
 module('dot-lamp-'+version+'-mask','壁灯实际摆位透明测量 '+version,4,3,[layer('dot-lamp-proof-static',x,.48,1.05)],'lamp-wall-qa')
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='eight new static independent scene atoms; existing lamp proof not counted',items=items,lampPeakFrame=peak),ensure_ascii=False,indent=2)+'\n')
(r/'kit.json').write_text(json.dumps(dict(schema=1,seed=20270103,groups=[],kit=dict(sources=sources,modules=mods)),ensure_ascii=False,indent=2)+'\n')
print('8 new atom sources,',len(mods),'modules; old lamp peak frame',peak)
