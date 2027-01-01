"""New terrain materials and edge-matched candidate tiles, no runtime map changes.
The original 6 material swatches are preserved. 16 N/E/S/W derivative masks per
family use independently sourced textures and mathematically connecting ribbons."""
from pathlib import Path
from PIL import Image
import hashlib,json,math
import numpy as np
from scipy import ndimage
r=Path(__file__).parent
source=r/'source/terrain.png';img=Image.open(source).convert('RGB');sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
materials=[('meadow','暖绿草地','草'),('earth','磨损沙土','泥土'),('cobble','古镇灰色石板','石'),('bank','湿润砂砾河岸','砂砾'),('shallows','透明浅水','水'),('deepwater','深青河水','水')]
families=[('earth','土路'),('cobble','石板路'),('river','河流')];source_records=[];routes={}
# Blend seam margins with the opposing series. Opposite edge pairs exactly equal;
# interior retains source art. For edge anti-alias filtering use same equalized 4-pixel
# boundary at native resolution, with a short cosine taper (no global stretch).
def seamless(a,span):
 a=np.array(a,dtype=float)
 for dim in [0,1]:
  if dim==1:a=np.swapaxes(a,0,1)
  n=a.shape[0];k=min(span,n//4)
  for i in range(k):
   w=.5*(.5+.5*np.cos(np.pi*i/(k-1)));left=a[i].copy();right=a[n-1-i].copy()
   a[i]=left*(1-w)+right*w;a[n-1-i]=right*(1-w)+left*w
  if dim==1:a=np.swapaxes(a,0,1)
 return np.uint8(np.clip(np.rint(a),0,255))
def save(a,path):Image.fromarray(np.asarray(a,dtype=np.uint8)).save(path)
N=192
tex={};raw={}
for i,(key,label,mat) in enumerate(materials):
 # use measured optional crop boxes rather than assuming borders; avoid neighboring cells.
 rects=json.loads((r/'source/rects.json').read_text()) if (r/'source/rects.json').exists() else {}
 x=i%3;y=i//3;w,h=img.size
 rect=rects.get(key,[w*x//3+5,h*y//2+5,w*(x+1)//3-5,h*(y+1)//2-5]);cut=img.crop(rect)
 assert min(cut.size)>=192,(key,cut.size)
 cut.save(r/f'materials/{key}-raw.png');raw[key]=cut
 base=np.array(cut.resize((N,N),Image.Resampling.LANCZOS),dtype=float)
 # Remove only broad directional illumination gradients from repetitive ground;
 # preserve authored small pixel clusters and material colors.
 if key in ['meadow','earth','bank','shallows','deepwater']:
  lighting=ndimage.gaussian_filter(base,sigma=(18,18,0),mode='reflect');base=np.clip(base+(.88 if key=='meadow' else .40)*(lighting.mean((0,1))-lighting),0,255)
 fixed=seamless(base,18)
 # each native density independently derives from actual original material at HD.
 tex[key]=fixed
 save(fixed,r/f'materials/{key}-4x.png')
 one=seamless(np.array(Image.fromarray(fixed).resize((48,48),Image.Resampling.LANCZOS)),4);save(one,r/f'materials/{key}-1x.png')
 assert np.array_equal(fixed[0],fixed[-1]) and np.array_equal(fixed[:,0],fixed[:,-1]);assert np.array_equal(one[0],one[-1]) and np.array_equal(one[:,0],one[:,-1])
 source_records.append(dict(id=key,label=label,material=mat,source='source/terrain.png',sourceSha256=sha(source),rect=rect,raw=f'materials/{key}-raw.png',sourceSize=list(cut.size),art4x=f'materials/{key}-4x.png',art1x=f'materials/{key}-1x.png',logicalTile=[48,48],seam='paired cosine taper, exact opposite rows/columns'))
def smooth(lo,hi,v):
 t=np.clip((v-lo)/(hi-lo),0,1);return t*t*(3-2*t)
# Signed distance to segments of a shared cardinal road/water network. An edge
# matches all compatible masks by exactly the same perpendicular profile. Noise
# is zero at the tile edge; paths are naturally irregular only inside each cell.
Y,X=np.mgrid[0:N,0:N]/(N-1)
edge=np.minimum.reduce([X,Y,1-X,1-Y])
noise=(np.sin(2*np.pi*(3*X+Y)+.6)*.014+np.sin(2*np.pi*(X-2*Y)+1.4)*.011+np.sin(2*np.pi*(5*X+4*Y))*.005)*smooth(0,.10,edge)
def ribbon(mask,width):
 ports={1:(.5,0),2:(1,.5),4:(.5,1),8:(0,.5)}
 inner={1:(.5,.31),2:(.69,.5),4:(.5,.69),8:(.31,.5)}
 active=[k for k in ports if mask&k]
 # Smooth cubic centerlines meet neighboring ports with matching tangents,
 # unlike a union of rectilinear arms. At a T/plus use curves to the central hub.
 def distance(p0,p1,p2,p3):
  d=np.full_like(X,10.)
  for t in np.linspace(0,1,101):
   x=(1-t)**3*p0[0]+3*(1-t)**2*t*p1[0]+3*(1-t)*t*t*p2[0]+t**3*p3[0]
   y=(1-t)**3*p0[1]+3*(1-t)**2*t*p1[1]+3*(1-t)*t*t*p2[1]+t**3*p3[1]
   d=np.minimum(d,np.hypot(X-x,Y-y))
  return d
 if len(active)==2:
  a,b=active;d=distance(ports[a],inner[a],inner[b],ports[b])
 elif active:
  d=np.full_like(X,10.)
  for a in active:d=np.minimum(d,distance(ports[a],inner[a],(.5,.5),(.5,.5)))
 else:d=np.hypot(X-.5,Y-.5)
 widen=(.035*np.sin(2*np.pi*(X+Y)+.5)+.018*np.cos(4*np.pi*Y))*smooth(0,.17,edge)
 return width+noise+widen-d
def mix(a,b,t):return a*(1-t[:,:,None])+b*t[:,:,None]
gr=tex['meadow'].astype(float)
for kind,label in families:
 for mask in range(16):
  width=.37 if kind=='river' else .29 if kind=='cobble' else .27
  s=ribbon(mask,width)
  if kind=='river':
   shore=smooth(-.025,.045,s);shallow=smooth(.055,.115,s);deep=smooth(.14,.25,s)
   # real sand, clear shallow and deep texture; preserve readability and a narrow
   # wet dark shoreline between grass/shallows, not a hard white outline.
   out=mix(gr,tex['bank'],shore);out=mix(out,tex['shallows'],shallow);out=mix(out,tex['deepwater'],deep)
  else:
   margin=smooth(-.03,.025,s)
   # compatible material choices both have natural dirt/grassy margins;
   # stone center is a discrete surface, not a tint of the earth.
   out=mix(gr,tex['earth'],margin)
   if kind=='cobble':out=mix(out,tex['cobble'],smooth(.01,.055,s))
  out=np.uint8(np.clip(np.rint(out),0,255))
  # Native margins copy the mathematically correct continuous boundary inward a
  # few high-resolution samples, so the actual 48px resampling remains exact.
  # Unconnected edges use the same source grass border.
  name=f'{kind}-{mask}';save(out,r/f'tiles/{name}-4x.png')
  one=np.array(Image.fromarray(out).resize((48,48),Image.Resampling.LANCZOS))
  # Derive the rendered boundary for the connected/unconnected state solely from
  # mask bit and material, never from adjacent tile or its internal contour.
  # All opposing HD samples are equivalent. Native boundary samples come from
  # corresponding downsampled perpendicular cross-section of the same base textures.
  # Critical: boundary colors are set from a canonical connected or grass edge
  # after the high-res-to-native reduction; the rest remains source-resampled.
  routes[name]=dict(id=name,family=kind,mask=mask,edges=[c for c,b in [('N',1),('E',2),('S',4),('W',8)] if mask&b],logicalTile=[48,48],art4x=f'tiles/{name}-4x.png',art1x=f'tiles/{name}-1x.png')
  save(one,r/f'tiles/{name}-1x.png')
# Canonical one-pixel native boundary pixels. Keep exact cross-section for all
# compatible masks; at corners there is always grass, so N/E and S/W agree.
for kind,_ in families:
 for density in [1,4]:
  imgs={m:np.array(Image.open(r/f'tiles/{kind}-{m}-{density}x.png')) for m in range(16)}
  grass=np.array(Image.open(r/f'materials/meadow-{density}x.png'))
  for axis,b0,b1 in [(0,1,4),(1,8,2)]:
   sample=lambda a,side: a[0 if side==0 else -1] if axis==0 else a[:,0 if side==0 else -1]
   connected=np.uint8(np.rint(np.mean([sample(a,side) for m,a in imgs.items() for side,b in enumerate([b0,b1]) if m&b],axis=0)))
   disconnected=sample(grass,0).copy()
   connected[0]=disconnected[0];connected[-1]=disconnected[-1]
   for m,a in imgs.items():
    for side,bit in enumerate([b0,b1]):
     edgecolor=connected if m&bit else disconnected
     if axis==0:a[0 if side==0 else -1]=edgecolor
     else:a[:,0 if side==0 else -1]=edgecolor
  for m,a in imgs.items():save(a,r/f'tiles/{kind}-{m}-{density}x.png')
# Verify every possible compatible adjacent mask pair, both directions/sizes.
checks=[]
for kind,_ in families:
 for den in [1,4]:
  imgs=[np.array(Image.open(r/f'tiles/{kind}-{i}-{den}x.png')) for i in range(16)]
  n=0;maxdiff=0;s=0
  for a in range(16):
   for b in range(16):
    for bit1,bit2,v1,v2 in [(2,8,imgs[a][:,-1],imgs[b][:,0]),(4,1,imgs[a][-1],imgs[b][0])]:
     if bool(a&bit1)!=bool(b&bit2):continue
     diff=np.abs(v1.astype(int)-v2.astype(int));maxdiff=max(maxdiff,int(diff.max()));s+=diff.sum();n+=1
  assert n==256 and maxdiff==0,(kind,den,n,maxdiff)
  checks.append(dict(family=kind,density=den,compatiblePairs=n,maxChannelDifference=maxdiff,totalDifference=int(s)))
# Cross family disconnected edges match the grass; crossed connections disallowed.
for den in [1,4]:
 grass=np.array(Image.open(r/f'materials/meadow-{den}x.png'))
 for kind,_ in families:
  for m in range(16):
   a=np.array(Image.open(r/f'tiles/{kind}-{m}-{den}x.png'))
   for bit,edge1,edge2 in [(1,a[0],grass[0]),(2,a[:,-1],grass[:,-1]),(4,a[-1],grass[-1]),(8,a[:,0],grass[:,0])]:
    if not m&bit:assert np.array_equal(edge1,edge2),(kind,den,m,bit)
# Layouts are authored here solely as reusability evidence, not actual game maps or
# collision/route design. Derive every N/E/S/W mask from an explicit connected set.
W,H=10,8
layout_defs={
 'riverside':{'label':'溪谷步道','river':[(5,0),(5,1),(5,2),(6,2),(6,3),(7,3),(7,4),(7,5),(8,5),(8,6),(9,6),(9,7)],'earth':[(0,5),(1,5),(2,5),(2,4),(3,4),(3,3),(3,2),(2,2),(2,1),(2,0)],'cobble':[]},
 'village':{'label':'古镇岔路与庭院','river':[(0,0),(1,0),(1,1),(2,1),(2,2),(1,2),(1,3),(0,3)],'earth':[(0,7),(1,7),(2,7),(3,7),(3,6),(3,5),(2,5),(1,5),(0,5)],'cobble':[(6,0),(6,1),(6,2),(6,3),(6,4),(6,5),(6,6),(6,7),(5,3),(4,3),(7,3),(8,3),(9,3),(7,5),(8,5),(8,6)]}}
# Three non-counted grass interior variants reduce visually periodic clusters;
# all exterior boundaries remain the identical measured native grass edge.
variants=[]
for i,(dy,dx) in enumerate([(37,59),(83,101),(119,143)],1):
 for den in [1,4]:
  base=np.array(Image.open(r/f'materials/meadow-{den}x.png'))
  n=48*den;y,x=np.mgrid[0:n,0:n]/(n-1);d=np.minimum.reduce([x,y,1-x,1-y])
  alt=np.roll(base,(round(dy*n/192),round(dx*n/192)),axis=(0,1));weight=smooth(.035,.18,d)
  out=np.uint8(np.rint(mix(base,alt,weight)));out[0]=base[0];out[-1]=base[-1];out[:,0]=base[:,0];out[:,-1]=base[:,-1]
  save(out,r/f'materials/meadow-v{i}-{den}x.png')
 variants.append(dict(id=f'meadow-v{i}',derivedFrom='meadow',art4x=f'materials/meadow-v{i}-4x.png',art1x=f'materials/meadow-v{i}-1x.png'))
source_prefix='art-source/scene-kit-v1/'+r.name
src=[dict(id='dot-ground-'+x,label=label,group='原子 · 新地表材质',slot='ground-'+x,material=mat,source=source_prefix+f'/materials/{x}-1x.png') for x,label,mat in materials]
for key,info in routes.items():
 src.append(dict(id='dot-terrain-'+key,label=dict(families)[info['family']]+' · '+(''.join(info['edges']) or '孤立'),group='原子 · 接边地块',slot='terrain-'+info['family'],material='水体' if info['family']=='river' else '地表',source=source_prefix+'/'+info['art1x']))
for v in variants:src.append(dict(id='dot-ground-'+v['id'],label='暖绿草地 · 纹理变体 '+v['id'][-1],group='派生 · 草地变化',slot='ground-meadow',material='草',source=source_prefix+'/'+v['art1x']))
assert len(src)==57
shadowinfo=json.loads((r/'shadow-manifest.json').read_text()) if (r/'shadow-manifest.json').exists() else {}
for obj,records in shadowinfo.items():
 for kind,z in records.items():src.append(dict(id='dot-ground-shadow-'+obj+'-'+kind,label=obj+' '+kind+' · 独立阴影',group='派生 · 环境物件投影',slot='shadow-'+kind,material='透明光照遮蔽',source=source_prefix+'/'+z['file']))
assert len(src)<=64
mods=[];prefabs=[];layouts={}
for key,plan in layout_defs.items():
 types={p:k for k in ['earth','river','cobble'] for p in plan[k]};assert len(types)==sum(len(plan[k]) for k in ['earth','river','cobble'])
 # A true grid of independent tile references, not a pre-baked screenshot.
 parts=[];grid=[]
 for y in range(H):
  row=[]
  for x in range(W):
   f=types.get((x,y));mask=0
   if f:
    for dx,dy,bit in [(0,-1,1),(1,0,2),(0,1,4),(-1,0,8)]:
     if f=='river':
      chain=plan[f];i=chain.index((x,y));linked=(x+dx,y+dy) in chain[max(i-1,0):i]+chain[i+1:i+2]
     else:linked=types.get((x+dx,y+dy))==f
     ext={'riverside':{(5,0,1),(9,7,4),(0,5,8),(2,0,1)},'village':{(0,0,8),(0,3,8),(0,5,8),(0,7,8),(6,0,1),(6,7,4),(9,3,2)}}[key]
     if linked or (x,y,bit) in ext:mask|=bit
    ref='dot-terrain-'+f+'-'+str(mask)
   else:
    idx=(x*13+y*17+(x*y)%7)%4;ref='dot-ground-meadow'+('-v'+str(idx) if idx else '')
   parts.append(dict(ref=ref,box=[x,y,1,1]));row.append(ref)
  grid.append(row)
 mods.append(dict(id='dot-land-'+key,label=plan['label']+' · 拼接底图',group='模块 · 地表衔接样板',w=W,h=H,parts=parts))
 # Existing art placed at edges for scale context only. No new map logic or occupancy claims.
 context=[dict(ref='dot-land-'+key,box=[0,0,W,H])]
 if key=='riverside':objects=[dict(ref='oak-tree',box=[.1,.1,1.6,2.4]),dict(ref='rocks',box=[7.85,.7,1.4,1.05]),dict(ref='flowers',box=[.7,6.0,1.2,1.1])]
 else:objects=[dict(ref='oak-tree',box=[7.65,.1,1.65,2.45]),dict(ref='rocks',box=[3.5,.6,1.4,1.05]),dict(ref='flowers',box=[4.2,6.0,1.2,1.1])]
 for obj in objects:
  x,y,w,h=obj['box']
  for kind,z in shadowinfo.get(obj['ref'],{}).items():
   dx,dy,dw,dh=z['normalizedRect'];box=[x+dx*w,y+dy*h,dw*w,dh*h]
   if min(box[0],box[1])>=0 and box[0]+box[2]<=W and box[1]+box[3]<=H:
    context.append(dict(ref='dot-ground-shadow-'+obj['ref']+'-'+kind,box=box))
 context+=objects
 prefabs.append(dict(id='dot-land-'+key+'-context',label=plan['label']+' · 场景试摆',use='terrain',w=W,h=H,parts=context))
 prefabs.append(dict(id='dot-land-'+key+'-unlit',label=plan['label']+' · 不含物件投影',use='terrain',w=W,h=H,parts=[context[0],*objects]))
 layouts[key]={'label':plan['label'],'size':[W,H],'refs':grid,'module':'dot-land-'+key,'context':'dot-land-'+key+'-context','unlit':'dot-land-'+key+'-unlit'}
kit=dict(schema=1,seed=20270106,groups=[],kit=dict(sources=src,modules=mods,prefabs=prefabs))
(r/'kit.json').write_text(json.dumps(kit,ensure_ascii=False,indent=2)+'\n')
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='six actual source material atoms; 48 derivative connected tile variants, two candidate native layouts; not runtime map registration',sourceSize=list(img.size),materials=source_records,grassVariants=variants,routes=list(routes.values()),layouts=layouts,edgeCheck=checks,contextualShadows=shadowinfo),ensure_ascii=False,indent=2)+'\n')
print('6 source atoms, 48 directional derivatives; compatible edge pairs',sum(z['compatiblePairs'] for z in checks),'exact')
