"""Visual plant growth and low toxic mist. Original texture deformation and artistic scalar-field transport."""
from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np, hashlib,json,math
r=Path(__file__).parent;f=r/'source/nature-poison-atlas.png';atlas=Image.open(f).convert('RGBA')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
items=[]
# Actual alpha-component bounds reviewed against source, not nominal grid.
rects={'rooted-vine':(65,0,425,570),'poison-mist':(425,105,1024,480),'forest-bloom':(15,590,487,1054),'poison-bubble':(525,600,980,1038),'young-leaves':(45,1140,468,1450),'ooze-droplet-1':(540,1080,670,1340),'ooze-droplet-2':(669,1135,850,1503),'ooze-droplet-3':(852,1100,960,1310)}
for id,rect in rects.items():
    im=atlas.crop(rect);a=np.array(im);a[a[:,:,3]<6]=0;raw=Image.fromarray(a);bbox=raw.getbbox();assert bbox,id
    raw=raw.crop(bbox);assert min(raw.size)>35,(id,raw.size);raw.save(r/'textures'/f'{id}-raw.png')
    ss=min(224/raw.width,224/raw.height,1)
    sourceForRender=raw
    if id=='poison-mist':
        # Source wisp touches sheet's right edge: taper only the derived 1x/4x crop,
        # retain raw pixels and original sheet for provenance.
        v=np.array(raw);v[:,-20:,3]=(v[:,-20:,3]*np.linspace(1,0,20)).astype(np.uint8);v[v[:,:,3]==0,:3]=0
        sourceForRender=Image.fromarray(v)

    for d in [1,4]:
        b=Image.new('RGBA',(64*d,64*d));im=sourceForRender.resize((round(raw.width*ss*d/4),round(raw.height*ss*d/4)),Image.Resampling.LANCZOS)
        b.alpha_composite(im,((b.width-im.width)//2,(b.height-im.height)//2));b.save(r/'textures'/f'{id}-{d}x.png')
    items.append(dict(id=id,source='source/nature-poison-atlas.png',sourceSha=sha(f),sourceRect=[rect[0]+bbox[0],rect[1]+bbox[1],rect[0]+bbox[2],rect[1]+bbox[3]],sourceSize=list(raw.size),pivot=[128,128],raw=f'textures/{id}-raw.png',texture=f'textures/{id}-4x.png',density='direct original resample',derivedEdgeTaper=20 if id=='poison-mist' else 0))
def tex(id):
    a=np.array(Image.open(r/'textures'/f'{id}-4x.png').convert('RGBA'),np.float32)/255
    a[:,:,:3]*=a[:,:,3:];return a
def sample(a,xx,yy):
    return np.stack([ndimage.map_coordinates(a[:,:,k],[yy,xx],order=1,mode='constant',cval=0,prefilter=False) for k in range(a.shape[2])],-1)
def over(a,b):return a+b*(1-a[:,:,3:])
def smooth(v):v=np.clip(v,0,1);return v*v*(3-2*v)
N=256;y,x=np.mgrid[:N,:N].astype(np.float32)
def save(kind,i,p):
    a=np.clip(p[:,:,3],0,1);rgb=p[:,:,:3]/np.maximum(a[:,:,None],1e-7)
    d=np.round(np.dstack([np.clip(rgb,0,1),a])*255).astype(np.uint8);d[d[:,:,3]<3]=0;p=r/'sim'/kind/f'{i:03}.png';Image.fromarray(d).save(p)
    return sha(p),int((d[:,:,3]>25).sum())
# Three independently rooted vine strands use the same original motif with deliberately
# different height, curve, handedness and staggered growth phase.
vine=tex('rooted-vine');vis=vine[:,:,3]>.14;rootY=float(y[vis].max());tipY=float(y[vis].min())
baseBand=vis&(y>=rootY-7);rootX=float(x[baseBand].mean());span=rootY-tipY
nature=[]
for i in range(41):
    t=i*40;p=np.zeros((N,N,4),np.float32);tipHeights=[];rootShifts=[]
    for j,(root,scale,side,delay) in enumerate([(128,.82,1,0),(85,.62,-1,100),(169,.53,1,180)]):
        yy=rootY+(y-226)/scale;h=np.clip((rootY-yy)/span,0,1.2)
        # root fixed at h=0; separate bending along entire strand with independently phased tip curl.
        bend=side*(20*h*h+8*np.sin(t*.008+j*1.8+h*5)*h*h)+6*np.sin(t*.006+j)*h
        xx=rootX+(x-root-bend)/scale*side
        q=sample(vine,xx,yy)
        progress=smooth((t-40-delay)/570);front=1.20*progress
        reveal=smooth((front-h)/.065);decay=smooth((t-1080-j*25)/450)
        # Collapse by retracting from tip, while rooted base remains in place to last.
        retreat=smooth((1.12-decay*1.30-h)/.10)
        q*= (reveal*retreat*(1-smooth((t-1460)/120)))[:,:,None]
        p=over(q,p);sel=q[:,:,3]>.08;tipHeights.append(float(y[sel].min()) if np.any(sel) else None);rootShifts.append(float(np.max(np.abs(bend[h==0]))) if np.any(h==0) else 0)
    h,c=save('nature',i,p);nature.append(dict(t=t,visible=c,sha=h,tipY=tipHeights,rootBend=rootShifts))
# Low, wide mist: actual grid transport of premultiplied source opacity, local velocity
# with outward spread and staggered swirl, diffusion, decay. No literal chemical recipe.
mist=tex('poison-mist')
seeds=[sample(mist,(x-111)/.86+128,(y-157)/.61+128),sample(mist,(x-146)/.76+128,(y-141)/.56+128)]
p=np.zeros((N,N,4),np.float32);poison=[]
for i in range(41):
    t=i*.04;dx=x-128;dy=y-151;damp=np.exp(-(dx*dx/(2*93**2)+dy*dy/(2*45**2)))
    u=dx*.55*damp+22*np.sin(dy*.055+t*2.4)*damp+7
    v=dy*.18*damp+9*np.sin(dx*.043-t*2.2)*damp-3
    p=sample(p,x-u*.04,y-v*.04)*.991
    # 2D diffusive mixing in the projected low-altitude plane.
    p=ndimage.gaussian_filter(p,sigma=(.43,.56,0),mode='constant')
    if 2<=i<=9:
        inj=seeds[0]*(.43*np.sin((i-1)/9*np.pi));p=over(inj,p)
    if 7<=i<=15:
        inj=seeds[1]*(.37*np.sin((i-6)/10*np.pi));p=over(inj,p)
    fade=1-smooth((t-1.12)/.44)
    # Keep diffuse field transparent at a 12-pixel padded asset boundary,
    # not a hard cut across the shifting projected fog.
    rim=smooth(np.minimum(np.minimum(x,255-x),np.minimum(y,255-y))/12)
    out=p*fade*rim[:,:,None]
    h,c=save('poison',i,out);a=out[:,:,3];mass=float(a.sum());cy=float((y*a).sum()/mass) if mass else None;cx=float((x*a).sum()/mass) if mass else None
    spread=float((((x-cx)**2+((y-cy)*2)**2)*a).sum()/mass)**.5 if mass else 0
    poison.append(dict(t=i*40,visible=c,sha=h,opacityMass=mass,centroid=[cx,cy],projectedRMS=spread))
assert nature[7]['tipY'][0]>nature[14]['tipY'][0]
assert max(abs(b) for m in nature for b in m['rootBend'])<1e-6
assert poison[27]['projectedRMS']>poison[13]['projectedRMS']+2
assert len(set(m['sha'] for m in nature))>20 and len(set(m['sha'] for m in poison))>20
effects=[
 {'id':'nature-root','name':'森灵绽生','kind':'根部固定、有机卷曲生长','duration':1640,'anchor':[192,248],'mode':'three phased vine texture growth fronts, spatially varying rooted deformation and independently blooming floral particles','usage':'自然系束缚、恢复、召唤植物'},
 {'id':'poison-bloom','name':'蚀沼毒雾','kind':'低位扩散、毒泡独立滞留','duration':1640,'anchor':[192,205],'mode':'prescribed low planar velocity and 2D opacity advection diffusion, independently rising bubbles & ooze','usage':'毒系区域、暗蚀、持续状态提示'}
]
(r/'asset-manifest.json').write_text(json.dumps(dict(items=items,effects=effects,scope='asset only, visual simulation not actual game mechanics'),ensure_ascii=False,indent=2)+'\n')
(r/'simulation-report.json').write_text(json.dumps(dict(nature=nature,poison=poison,method='root-fixed artistic vine deformation, actual advected/diffused opacity field with staged injection'),indent=2)+'\n')
