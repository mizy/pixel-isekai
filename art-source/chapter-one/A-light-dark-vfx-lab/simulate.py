"""Original holy shaft and shadow singularity texture assets, directional wave propagation and inward flow."""
from pathlib import Path
from PIL import Image
from scipy import ndimage
import numpy as np, json,hashlib,math
r=Path(__file__).parent; f=r/'source/light-dark-atlas.png'; atlas=Image.open(f).convert('RGBA')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
items=[]
# Actual source alpha components, preserve all soft tails of beam and crescent.
rects={'holy-shaft':(82,0,438,562),'shadow-void':(508,7,1020,510),'prism-star':(81,559,423,1040),'shadow-strand':(530,509,975,1074),'holy-spark':(72,1060,430,1500),'obsidian-chip':(600,1068,910,1495)}
for id,rect in rects.items():
    im=atlas.crop(rect);a=np.array(im);a[a[:,:,3]<6]=0;raw=Image.fromarray(a);bb=raw.getbbox();assert bb,id
    raw=raw.crop(bb);assert min(raw.size)>35,(id,raw.size);raw.save(r/'textures'/f'{id}-raw.png')
    sc=min(224/raw.width,224/raw.height,1)
    for d in [1,4]:
        b=Image.new('RGBA',(64*d,64*d));im=raw.resize((round(raw.width*sc*d/4),round(raw.height*sc*d/4)),Image.Resampling.LANCZOS)
        b.alpha_composite(im,((b.width-im.width)//2,(b.height-im.height)//2));b.save(r/'textures'/f'{id}-{d}x.png')
    items.append(dict(id=id,source='source/light-dark-atlas.png',sourceSha=sha(f),sourceRect=[rect[0]+bb[0],rect[1]+bb[1],rect[0]+bb[2],rect[1]+bb[3]],sourceSize=list(raw.size),pivot=[128,128],raw=f'textures/{id}-raw.png',texture=f'textures/{id}-4x.png',density='direct original resample'))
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
shaft=tex('holy-shaft');valid=shaft[:,:,3]>.10;bottom=float(y[valid].max());top=float(y[valid].min());span=bottom-top
# The vertical wave travels from the luminous sky to contact; intensity of each
# ray column responds at a different phase. The painted material remains fixed to contact.
prism=tex('prism-star');spark=tex('holy-spark');light=[]
for i in range(37):
    t=i*40;g=np.clip((t-40)/480,0,1.15);h=np.clip((y-top)/max(span,1),0,1.3)
    front=smooth((g-h)/.095);tail=1-smooth((t-750-145*(1-h))/520)
    sway=2.4*np.sin(h*9-t*.012)*(1-h)**2
    beam=sample(shaft,x+sway,y)
    rays=.76+.24*np.sin(x*.12+7*h-t*.013)**2
    pulse=.72+.28*np.exp(-((g-h-.07)/.11)**2)
    beam*= (front*tail*rays*pulse*smooth((t-20)/100))[:,:,None]
    # Luminous peak increases optical intensity and alpha without flattening
    # the original high-frequency painted ray detail.
    gain=1+.80*np.exp(-((t-620)/170)**2)
    beam*=np.minimum(gain,1/np.maximum(beam[:,:,3],1e-6))[:,:,None]
    # Two independent reflected contact components, activated only after wave arrives.
    age=(t-520)/560;contact=smooth(age/.16)*(1-smooth((age-.35)/.65))
    # Painted glint source is sampled broad and flattened at the actual base.
    p2=sample(spark,(x-128)/.89+128,(y-bottom)/.20+128)*contact
    p3=sample(prism,(x-128)/.41+128,(y-bottom+5)/.29+128)*contact
    flash=sample(spark,(x-128)/.60+128,(y-bottom+8)/.55+128)*(.88*np.exp(-((t-620)/100)**2))
    p3=over(flash,p3)
    out=over(p3,over(beam,p2))
    hsh,c=save('light',i,out);active=beam[:,:,3]>.055
    light.append(dict(t=t,sha=hsh,visible=c,pulseFront=float(g),lowest=float(y[active].max()) if np.any(active) else None,contactIntensity=float(contact)))
# Dark: inward sink+swirl. Actual inverse advection of premultiplied strand textures,
# staged off-axis sources, and separate expanding near-black void with moving boundary.
void=tex('shadow-void');strand=tex('shadow-strand')
def seed(theta,rad,scale):
    cx=128+math.cos(theta)*rad;cy=128+math.sin(theta)*rad
    a=theta-math.pi/2;xx=x-cx;yy=y-cy
    return sample(strand,(xx*np.cos(a)+yy*np.sin(a))/scale+128,(-xx*np.sin(a)+yy*np.cos(a))/scale+128)
sources=[seed(a,63,.55) for a in [.3,2.5,4.5]]
p=np.zeros((N,N,4),np.float32);dark=[]
rad=np.hypot(x-128,y-128)
for i in range(37):
    t=i*.04;dx=x-128;dy=y-128;weight=np.exp(-rad*rad/(2*120**2));strength=1.0+.22*np.sin(t*5)
    u=(-dx*.76-dy*.84)*weight*strength;v=(-dy*.76+dx*.84)*weight*strength
    p=sample(p,x-u*.04,y-v*.04)*.979
    for j,src in enumerate(sources):
        if 2+j*3<=i<=7+j*3:
            a=.31*np.sin((i-1-j*3)/7*np.pi);p=over(src*a,p)
    # The inward curl shrinks the radius of painted strands over time. Center
    # negative-space core remains visible rather than overwhelming the screen.
    sz=.19+.57*smooth((t-.08)/.50);shrink=1-.47*smooth((t-.85)/.47);sz*=shrink
    phase=.27*np.sin(t*7);xx=(dx*np.cos(phase)+dy*np.sin(phase))/sz+128;yy=(-dx*np.sin(phase)+dy*np.cos(phase))/sz+128
    local=(x-128)/128;xx+=4*np.sin(y/22+t*6)*np.clip(rad/80,0,1)
    core=sample(void,xx,yy)
    ce=smooth((t-.06)/.25)*(1-smooth((t-.93)/.47));core*=ce
    # Preserve black center but emphasize actual painted violet edge values.
    cr=core[:,:,:3]/np.maximum(core[:,:,3:4],1e-6)
    highlight=np.clip((cr[:,:,2]-cr[:,:,0])*.65+cr[:,:,2]*.34,0,.28)
    cr[:,:,2]=np.clip(cr[:,:,2]+highlight,0,1)
    cr[:,:,0]=np.clip(cr[:,:,0]+highlight*.55,0,1)
    core[:,:,:3]=cr*core[:,:,3:4]
    fade=1-smooth((t-1.05)/.36);rim=smooth(np.minimum(np.minimum(x,255-x),np.minimum(y,255-y))/12)
    out=over(core,p)*fade*rim[:,:,None]
    hh,c=save('dark',i,out);a=p[:,:,3];mass=float(a.sum());rms=float(((rad*rad*a).sum()/mass)**.5) if mass else 0
    dark.append(dict(t=i*40,sha=hh,visible=c,transportRMS=rms,opacityMass=mass,coreScale=float(sz)))
assert light[5]['lowest']<light[11]['lowest']
assert dark[28]['transportRMS']<dark[15]['transportRMS']*.80
assert len(set(m['sha'] for m in light))>20 and len(set(m['sha'] for m in dark))>20
effects=[
 {'id':'holy-descent','name':'圣辉垂临','kind':'方向光波与接触辉光','duration':1480,'anchor':[192,246],'mode':'directional textured light pulse travelling top to bottom; contact glint delayed; phased independent spark and prism particles','usage':'光系净化、祝福、审判落点'},
 {'id':'shadow-rift','name':'幽影吞蚀','kind':'真实向心输运与暗核','duration':1480,'anchor':[192,200],'mode':'prescribed inward vortical flow and staged texture injection; dark core negative space; individual inward fragments','usage':'暗系收束、侵蚀、虚空触点'}
]
(r/'asset-manifest.json').write_text(json.dumps(dict(items=items,effects=effects,scope='visual assets only'),ensure_ascii=False,indent=2)+'\n')
(r/'simulation-report.json').write_text(json.dumps(dict(light=light,dark=dark,method='analytic directional light pulse with independent delayed contact reflection; actual semi-Lagrangian RGBA inward vortical transport, art approximation'),indent=2)+'\n')
