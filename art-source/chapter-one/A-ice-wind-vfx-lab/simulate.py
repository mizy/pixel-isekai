"""Original alpha-separated sources, ice advancing growth front, and advected wind ribbons."""
from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np, hashlib, json, math
r=Path(__file__).parent; f=r/'source/ice-wind-atlas.png'; atlas=Image.open(f).convert('RGBA')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
items=[]
specs=[('ice-cluster',0,0),('wind-ribbon',1,0),('ice-shard',0,1),('wind-wisp',1,1),('snow-motes',0,2),('wind-leaf',1,2)]
for id,col,row in specs:
    w,h=atlas.size
    # Grid bounds defined by actual reviewed source sheet.
    rect=(round(w*col/2),round(h*row/3),round(w*(col+1)/2),round(h*(row+1)/3))
    im=atlas.crop(rect); a=np.array(im); a[a[:,:,3]<6]=0; raw=Image.fromarray(a); bbox=raw.getbbox(); assert bbox,id
    raw=raw.crop(bbox); assert min(raw.size)>35,(id,raw.size)
    raw.save(r/'textures'/f'{id}-raw.png')
    ss=min(224/raw.width,224/raw.height,1)
    for d in [1,4]:
        target=Image.new('RGBA',(64*d,64*d)); im=raw.resize((round(raw.width*ss*d/4),round(raw.height*ss*d/4)),Image.Resampling.LANCZOS)
        target.alpha_composite(im,((target.width-im.width)//2,(target.height-im.height)//2));target.save(r/'textures'/f'{id}-{d}x.png')
    items.append(dict(id=id,source='source/ice-wind-atlas.png',sourceSha=sha(f),sourceRect=[rect[0]+bbox[0],rect[1]+bbox[1],rect[0]+bbox[2],rect[1]+bbox[3]],sourceSize=list(raw.size),pivot=[128,128],raw=f'textures/{id}-raw.png',texture=f'textures/{id}-4x.png',density='direct original resample, no invented detail'))
def tex(id):
    return np.array(Image.open(r/'textures'/f'{id}-4x.png').convert('RGBA'),np.float32)/255
def save(kind,i,rgb,alpha):
    a=np.dstack([np.clip(rgb,0,1),np.clip(alpha,0,1)]); a=np.round(a*255).astype(np.uint8);a[a[:,:,3]<3]=0;p=r/'sim'/kind/f'{i:03}.png';Image.fromarray(a).save(p);return sha(p),int((a[:,:,3]>25).sum())
N=256;y,x=np.mgrid[:N,:N].astype(np.float32)
def smooth(a):return np.clip(a,0,1)**2*(3-2*np.clip(a,0,1))
# Crystal front: measure from contact base, shape is painted crystal material, not a line drawing.
ice=tex('ice-cluster'); valid=ice[:,:,3]>.08; ybot=np.max(y[valid]); ytop=np.min(y[valid]); span=ybot-ytop
# Staggered indexed facets grow from a common grounded root; uneven growth on lateral branches.
dist=np.clip((ybot-y)/span+.08*np.sin((x-128)/22)+.037*np.sin(y/21+x/13),0,1.25)
iceMetrics=[]
for i in range(35):
    t=i*40; g=smooth((t-40)/500); front=g*1.20
    edge=smooth((front-dist)/.055); glint=np.exp(-((front-dist-.027)/.036)**2)*.65
    # fracture cascades after peak, upper fragments peel away first.
    loss=smooth((t-720)/480); crack=np.sin(x*.19+y*.07)+np.sin(x*.045-y*.202)
    fracture=smooth((1-loss-(dist*.52+(crack+2)*.08))/.18) if t>=720 else np.ones_like(x)
    a=ice[:,:,3]*edge*fracture*(1-smooth((t-1160)/200));rgb=ice[:,:,:3]*(1-glint[:,:,None]*.32)+np.array([.83,.97,1.])*glint[:,:,None]*.32
    h,c=save('ice',i,rgb,a)
    iceMetrics.append(dict(t=t,front=float(front),visible=c,sha=h,highest=float(np.min(y[a>.08])) if np.any(a>.08) else None))
# Wind velocity field: off-axis gust plus counter-clockwise vortex, semi-Lagrangian
# transport of painted premultiplied RGBA. The two ribbons use distinct field centers
# and start times; each moves through the flow, stretches and dissipates independently.
def sample(a,xx,yy):
    return np.stack([ndimage.map_coordinates(a[:,:,j],[yy,xx],order=1,mode='constant',cval=0,prefilter=False) for j in range(a.shape[2])],-1)
def field(t,variant):
    cx=123+variant*12+18*np.sin(t*2.1);cy=145-variant*25+9*np.sin(t*1.3)
    dx=x-cx;dy=y-cy; strength=np.exp(-(dx*dx+dy*dy)/(2*79**2))
    return (38*(-dy)/69*strength+27+7*np.sin(y/27+t*3),38*dx/69*strength-18+6*np.cos(x/23-t*2))
def seed(id,scale,shift):
    a=tex(id); a[:,:,:3]*=a[:,:,3:]
    return sample(a,(x-128-shift[0])/scale+128,(y-128-shift[1])/scale+128)
fields=[np.zeros((N,N,4),np.float32) for _ in range(2)]
seeds=[seed('wind-ribbon',.70,(-38,20)),seed('wind-wisp',.62,(-36,-18))]
windMetrics=[]
for i in range(35):
    t=i*.04
    for j in range(2):
        if i>2+j*5:
            u,v=field(t,j)
            fields[j]=sample(fields[j],x-u*.04,y-v*.04)*.972
        if 2+j*5<=i<=4+j*5:
            injection=seeds[j]*[.24,.38,.44][i-2-j*5]
            fields[j]=injection+fields[j]*(1-injection[:,:,3:])
    fade=1-smooth((t-.94)/.38); a0,a1=fields
    p=a1+a0*(1-a1[:,:,3:]); p*=fade; aa=p[:,:,3];rgb=p[:,:,:3]/np.maximum(aa[:,:,None],1e-7)
    h,c=save('wind',i,rgb,aa); mass=float(aa.sum())
    windMetrics.append(dict(t=i*40,visible=c,sha=h,centroid=[float((x*aa).sum()/mass),float((y*aa).sum()/mass)] if mass>0 else None))
assert len(set(m['sha'] for m in iceMetrics))>12 and len(set(m['sha'] for m in windMetrics))>15
assert iceMetrics[6]['highest']>iceMetrics[12]['highest']
assert abs(windMetrics[24]['centroid'][0]-windMetrics[4]['centroid'][0])>6
effects=[
 {'id':'ice-crystal','name':'霜晶裂生','kind':'结晶前沿与破片','duration':1400,'anchor':[192,252],'mode':'advancing crystal front and staged fracture, original painted facets and independent fragments','usage':'冰系冻结、霜爆、破冰反馈'},
 {'id':'wind-shear','name':'翠风回旋','kind':'涡旋流场与独立叶片','duration':1400,'anchor':[192,192],'mode':'semi-Lagrangian advected painted ribbons, independent particles on local velocity trajectories','usage':'风系斩击、推进、擦身与聚风'}
]
(r/'asset-manifest.json').write_text(json.dumps(dict(items=items,effects=effects,scope='asset candidates, no game integration'),ensure_ascii=False,indent=2)+'\n')
(r/'simulation-report.json').write_text(json.dumps(dict(ice=iceMetrics,wind=windMetrics,method='ice visual growth front with progressive fracture mask; wind prescribed field and advected premultiplied RGBA, not physical fluid solver'),indent=2)+'\n')
