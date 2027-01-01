"""Deterministic offline visual-field animation, not gameplay physics.
2D projected velocity advection for rising fire, damped discrete wave on ground.
Outputs independent transparent textures and field measurements for MZ sequences.
"""
from pathlib import Path
import numpy as np,json,hashlib
from scipy.ndimage import map_coordinates,gaussian_filter
from PIL import Image
r=Path(__file__).parent;N=256;Y,X=np.mgrid[:N,:N].astype(np.float32);cx=128;cy=192;seed=50127;rng=np.random.default_rng(seed)
edge=np.clip(np.minimum.reduce([X,Y,N-1-X,N-1-Y])/16,0,1)
kx,ky=np.meshgrid(np.fft.fftfreq(N),np.fft.fftfreq(N));kk=kx*kx+ky*ky;kk[0,0]=1
def project(u,v):
 U,V=np.fft.fft2(u),np.fft.fft2(v);q=(kx*U+ky*V)/kk
 return np.fft.ifft2(U-kx*q).real.astype(np.float32),np.fft.ifft2(V-ky*q).real.astype(np.float32)
def adv(a,u,v):
 return map_coordinates(a,[Y-v,X-u],order=1,mode='constant',cval=0).astype(np.float32)
def ramp(value,stops,colors):
 return np.stack([np.interp(value,stops,np.asarray(colors)[:,i]) for i in range(3)],axis=-1)
def rgba(rgb,a):
 out=np.zeros((N,N,4),np.uint8);out[:,:,:3]=np.clip(rgb,0,255).astype(np.uint8);out[:,:,3]=np.clip(a*255,0,255).astype(np.uint8);out[out[:,:,3]<3]=0;return Image.fromarray(out)
def write(im,kind,i):
 p=r/'sim'/kind;p.mkdir(exist_ok=True);f=p/f'{i:03}.png';im.save(f);return hashlib.sha256(f.read_bytes()).hexdigest()
# Smooth but nontrivial seeded velocity perturbation. Velocity projection is real FFT
# orthogonal projection at each substep, followed by semi-Lagrangian advection.
noise=gaussian_filter(rng.normal(size=(N,N)),7);noise=(noise/noise.std()).astype(np.float32); fine=gaussian_filter(rng.normal(size=(N,N)),2.2);fine=(fine/fine.std()).astype(np.float32)
u=np.zeros((N,N),np.float32);v=u.copy();den=u.copy();temp=u.copy();fire=[];nf=36;sub=4
for i in range(nf):
 for k in range(sub):
  t=i*sub+k;emit=float(np.sin(np.pi*min(1,(t+1)/65))**.8) if t<65 else 0.0
  ex=cx+5*np.sin(t*.09);ey=cy-2*np.sin(t*.11)
  plume=(np.exp(-(((X-ex)/15)**2+((Y-ey)/7.0)**2)) + .56*np.exp(-(((X-ex+18+2*np.sin(t*.13))/10)**2+((Y-ey-2)/5.2)**2)) + .40*np.exp(-(((X-ex-21)/8)**2+((Y-ey-3)/5.1)**2)))*emit
  # Inject heat/fuel, vertical buoyancy, and asymmetric curl-like stirring.
  den=np.clip(den+plume*.25,0,1.5);temp=np.clip(temp+plume*.36,0,1.5)
  vortex=np.exp(-(((X-cx)/46)**2+((Y-(cy-43))/73)**2))
  u=(u+(.10*np.sin(Y*.087+t*.10)+.085*noise+.055*fine)*vortex+plume*.16*np.sin(t*.14))*edge
  v=(v-.20*temp-plume*1.1+(.035*np.cos(X*.09+t*.12)+.025*fine)*vortex)*edge
  u,v=project(u,v);u=adv(u,u,v)*.982;v=adv(v,u,v)*.982;u,v=project(u,v)
  den=adv(den,u,v)*.974*edge;temp=adv(temp,u,v)*.969*edge
 # Local density controls opacity; temperature/density produces stylized warm strata.
 heat=np.clip(.83*temp+.32*den+.065*fine*(den>.06),0,1.25);alpha=np.clip(den*1.55,0,1)**.8
 # A soft cutoff keeps the transparent edge and transparent final stage.
 opacity=np.clip((alpha-.018)/.982,0,1)
 if i==0:opacity*=0
 if i>nf-9:opacity*=max(0,(nf-1-i)/8)
 rgb=ramp(heat,[0,.10,.28,.5,.78,1.13],[[52,14,12],[145,32,12],[250,65,7],[255,139,20],[255,215,96],[255,252,217]])
 im=rgba(rgb,opacity);h=write(im,'fire',i);mass=float(den.sum());yc=float((den*Y).sum()/max(mass,1e-9))
 Uh,Vh=np.fft.fft2(u),np.fft.fft2(v);div=float(np.sqrt(np.mean(np.abs(kx*Uh+ky*Vh)**2))/max(np.sqrt(np.mean(np.abs(Uh)**2+np.abs(Vh)**2)),1e-8))
 fire.append(dict(frame=i,sha=h,fluidMass=mass,centroidY=yc,meanSpeed=float(np.mean(np.sqrt(u*u+v*v))),spectralRelativeDivergence=div))
# A real explicit finite difference 2D damped wave; grid-space radius propagates
# by the wave speed rather than the graphics sprite being scaled.
R=np.sqrt((X-128)**2+(Y-128)**2)
h0=np.exp(-(R/8)**2).astype(np.float32);old=h0.copy();h=h0.copy()
wave=[];nw=37;sub=5;c=.55;damp=.012
for i in range(nw):
 for k in range(sub):
  lap=np.roll(h,1,0)+np.roll(h,-1,0)+np.roll(h,1,1)+np.roll(h,-1,1)-4*h
  nh=(2-damp)*h-(1-damp)*old+c*c*lap;nh*=edge;old,h=h,nh
 gy,gx=np.gradient(h);slope=np.sqrt(gx*gx+gy*gy);positive=np.maximum(h,0)
 # Fixed coefficients, no per-frame normalization; crest is the propagating field.
 theta=np.arctan2(Y-128,X-128);foam=np.clip(.82+.12*np.sin(theta*9+i*.18)+.13*np.sin(theta*17-i*.20)+.10*fine,.48,1.2);rim=np.clip((slope*73+positive*2.5)*foam,0,1)
 crest=np.clip((h+0.22*slope)*11*foam,0,1);op=np.clip((rim-.025)/.975,0,1)**.83
 if i==0:op*=0
 if i>nw-10:op*=max(0,(nw-1-i)/9)
 rgb=ramp(crest,[0,.16,.38,.68,1],[[13,87,132],[22,152,188],[58,218,224],[149,246,245],[236,255,255]])
 # 2.5D projection of the solved ground field; no viewport geometric ring.
 full=rgba(rgb,op);flat=full.resize((N,round(N*.57)),Image.Resampling.LANCZOS);out=Image.new('RGBA',(N,N));out.alpha_composite(flat,(0,(N-flat.height)//2))
 sha=write(out,'wave',i);mask=(R>=3)&(R<110);weights=slope[mask]**2
 radius=float(np.sum(R[mask]*weights)/max(np.sum(weights),1e-9));wave.append(dict(frame=i,sha=sha,energy=float((h*h).sum()+(h-old).var()*h.size),weightedRadius=radius))
# Earth dust: independent visually advected particulate cloud, not a physical soil model.
# Uneven radial impulse and turbulence create dust wisps separate from painted rocks.
dust=[];rho=np.zeros((N,N),np.float32);velX=np.zeros_like(rho);velY=np.zeros_like(rho)
theta=np.arctan2(Y-128,X-128); rr=np.sqrt((X-128)**2+(Y-128)**2)
cloud=np.exp(-(rr/15)**2)*(0.74+.18*np.sin(theta*5)+.10*np.cos(theta*9))
for i in range(26):
 for k in range(4):
  t=i*4+k
  if 1<=t<12:
   rho=np.clip(rho+.20*cloud,0,1.4)
   impulse=1.3*np.exp(-(rr/74)**2)
   velX+=impulse*(X-128)/(rr+6);velY+=impulse*(Y-128)/(rr+6)
  swirl=.045*np.sin(Y*.14+t*.1)+.055*fine
  velX=(velX+swirl)*.97;velY=(velY+.055*np.cos(X*.13+t*.09)+.03*noise)*.97
  rho=adv(rho,velX,velY)*.959*edge
 op=np.clip((rho-.02)*.58,0,.40)**.92*np.clip(.75+.20*fine,.30,1.0)
 if i==0:op*=0
 if i>=20:op*=max(0,(25-i)/5)
 col=ramp(np.clip(rho+.07*fine,0,1),[0,.19,.46,.80,1],[[104,76,54],[145,108,74],[193,151,106],[231,193,138],[248,227,173]])
 full=rgba(col,op);flat=full.resize((N,round(N*.58)),Image.Resampling.LANCZOS);out=Image.new('RGBA',(N,N));out.alpha_composite(flat,(0,(N-flat.height)//2));digest=write(out,'dust',i)
 mass=float(rho.sum());dust.append(dict(frame=i,sha=digest,densityMass=mass,weightedRadius=float((rho*rr).sum()/max(mass,1e-9))))
assert dust[13]['weightedRadius']>dust[3]['weightedRadius']+10
assert fire[5]['centroidY']>fire[19]['centroidY']+10,(fire[5],fire[19])
assert wave[20]['weightedRadius']>wave[5]['weightedRadius']+25,(wave[5],wave[20])
assert max(x['spectralRelativeDivergence'] for x in fire)<.01
report=dict(simulation='offline visual fields, not in-game CFD',grid=[N,N],seed=seed,fps=25,fire={'substepsPerFrame':4,'method':'FFT projection and semi-Lagrangian advection, buoyancy, injection and dissipation','frames':fire},wave={'substepsPerFrame':5,'method':'explicit damped second-order discrete 2D wave, ground projection','speedGridPerStep':c,'damping':damp,'frames':wave},dust={'method':'seeded artistic scalar advection with outward velocity impulse and dissipation','frames':dust})
(r/'simulation-report.json').write_text(json.dumps(report,indent=2)+'\n')
print('fire centroid',fire[5]['centroidY'],fire[19]['centroidY'],'max relative div',max(x['spectralRelativeDivergence']for x in fire));print('wave radius',wave[5]['weightedRadius'],wave[20]['weightedRadius'])
