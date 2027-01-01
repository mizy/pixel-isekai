"""Illustrative shallow-water finite-volume solver for offline game visual material.
Not engineering CFD validation. Water depth/momentum are conservative fields.
Independent transparent material and signed normal/displacement maps are exported.
"""
from pathlib import Path
import json,hashlib,numpy as np
from scipy.ndimage import gaussian_filter,map_coordinates
from PIL import Image
r=Path(__file__).parent;N=256;Y,X=np.mgrid[:N,:N].astype(np.float64);cx=cy=(N-1)/2;dx=X-cx;dy=Y-cy;rad=np.hypot(dx,dy);theta=np.arctan2(dy,dx)
g=5.3;hbase=.21;frames=43;sub=10;seed=1729;rng=np.random.default_rng(seed)
noise=gaussian_filter(rng.normal(size=(N,N)),2.1);noise=noise/noise.std()
anis=1+.10*np.sin(5*theta+.3)+.065*np.cos(9*theta-.5)
R=rad*anis
h=hbase+1.1*np.exp(-(R/12)**2)+.24*np.exp(-((R-17)/4.5)**2)-.075*np.exp(-((R-26)/4.5)**2)+.079*np.exp(-(((dx-18)/7)**2+((dy+6)/8)**2))
# Zero-average radial momentum for the initial falling-water displacement.
speed=1.05*(rad/10)*np.exp(-(R/18)**2)
u=speed*np.cos(theta)+.10*np.sin(2*theta)*np.exp(-(rad/20)**2);v=speed*np.sin(theta)+.08*np.cos(3*theta)*np.exp(-(rad/20)**2)
state=np.stack([h,h*u,h*v]);mass0=float(h.sum());foam=np.zeros_like(h);wet=np.zeros_like(h)
cursor=0.0;metrics=[];maxCfl=0
# Six selected falling droplets cause secondary surface disturbances at the
# exact animation-contact frame and projected landing point. Their signed
# depth perturbations conserve total volume. Other small spray is visual only.
landings=[(13,-35,-18,.20),(16,42,22,.20),(19,-57,16,.17),(23,63,-24,.16),(25,30,45,.15),(27,-20,-44,.14)]
def flux(U,axis):
 h=np.maximum(U[0],.0001);u=U[1]/h;v=U[2]/h
 if axis==2:return np.stack([U[1],U[1]*u+.5*g*h*h,U[2]*u]),np.abs(u)+np.sqrt(g*h)
 return np.stack([U[2],U[1]*v,U[2]*v+.5*g*h*h]),np.abs(v)+np.sqrt(g*h)
def step(U):
 Fx,ax=flux(U,2);Fy,ay=flux(U,1)
 # Rusanov interface numerical flux; periodic computational domain, activity
 # stays away from displayed edges during the period of interest.
 dt=.42/(max(float(ax.max()),.01)+max(float(ay.max()),.01))
 R=np.roll(U,-1,axis=2);D=np.roll(U,-1,axis=1)
 fx=.5*(Fx+np.roll(Fx,-1,axis=2))-.5*np.maximum(ax,np.roll(ax,-1,axis=1))[None]*(R-U)
 fy=.5*(Fy+np.roll(Fy,-1,axis=1))-.5*np.maximum(ay,np.roll(ay,-1,axis=0))[None]*(D-U)
 res=U-dt*(fx-np.roll(fx,1,axis=2)+fy-np.roll(fy,1,axis=1))
 assert res[0].min()>0, res[0].min()
 res[1:]*=np.exp(-.016*dt)
 return res,dt,float(dt*(ax.max()+ay.max()))
def save(im,kind,i):
 p=r/'sim'/kind/f'{i:03}.png';im.save(p);return hashlib.sha256(p.read_bytes()).hexdigest()
def smoothstep(x):x=np.clip(x,0,1);return x*x*(3-2*x)
def project(im,method=Image.Resampling.BICUBIC):
 q=im.resize((N,round(N*.60)),method);o=Image.new('RGBA',(N,N),(0,0,0,0));o.alpha_composite(q,(0,(N-q.height)//2));return o
for i in range(frames):
 for j in range(sub):
  if j==0:
   for frame,lx,ly,amplitude in landings:
    if i==frame:
     rr=np.hypot(dx-lx,dy-ly);a=np.exp(-(rr/4.1)**2);b=np.exp(-(rr/10.0)**2);delta=amplitude*(a-b*a.sum()/b.sum());state[0]+=delta
     assert state[0].min()>0
     ss=.36*(rr/6)*np.exp(-(rr/11)**2);state[1]+=state[0]*ss*(dx-lx)/(rr+1e-8);state[2]+=state[0]*ss*(dy-ly)/(rr+1e-8)
  state,dt,cfl=step(state);cursor+=dt;maxCfl=max(maxCfl,cfl)
  h=state[0];u=state[1]/h;v=state[2]/h
  # Foam transported by solved horizontal velocities; new foam preferentially
  # forms in compressed, steep portions of the front. This is visual foam,
  # not a volume-of-fluid free-surface breakup solver.
  gy,gx=np.gradient(h);slope=np.hypot(gx,gy);div=np.gradient(u,axis=1)+np.gradient(v,axis=0)
  foam=map_coordinates(foam,[Y-v*dt,X-u*dt],order=1,mode='wrap')*np.exp(-.085*dt)
  foam+=dt*.65*np.maximum(-div-.018,0)*np.clip(slope*32,0,1)
  foam=np.clip(foam,0,1.3)
  signal=np.clip(np.abs(h-hbase)*2.8+np.hypot(u,v)*.22,0,1)
  wet=np.maximum(wet*np.exp(-.028*dt),signal)
 yfade=np.clip(np.minimum.reduce([X,Y,N-1-X,N-1-Y])/15,0,1)
 fade=min(1,i/2)*min(1,max(0,(frames-1-i)/8))
 h=state[0];u=state[1]/h;v=state[2]/h;gy,gx=np.gradient(h);slope=np.hypot(gx,gy)
 # Simulated film mask follows advected wetness and surface displacement.
 # Rendering adds an artistic wetness persistence to represent a transient water sheet.
 visible=smoothstep((wet-.012)/.16)*yfade*fade
 nx=-gx*46;ny=-gy*46;nz=np.ones_like(nx);l=np.sqrt(nx*nx+ny*ny+nz*nz);nx/=l;ny/=l;nz/=l
 # Fixed directional light, Fresnel edge and specular material. The center is translucent.
 Hx,Hy,Hz=-.36,-.48,.80;norm=np.sqrt(Hx*Hx+Hy*Hy+Hz*Hz);dot=np.clip((nx*Hx+ny*Hy+nz*Hz)/norm,0,1)
 spec=dot**30;fres=np.power(1-nz,1.7)
 # Blend physical compression foam with limited high-curvature crest froth.
 crest=np.clip((h-hbase)*6.0,0,1)*np.clip(slope*85,0,1)
 mottled=np.clip(.62+.21*noise+.12*np.sin(theta*17+cursor*.4),.26,1)
 froth=np.clip(foam*2.5+crest*.8*mottled,0,1)*visible
 alpha=np.clip(.105*visible + .18*np.clip(np.abs(h-hbase)*2.0,0,1)*visible + .36*spec*visible + .65*froth + .17*fres*visible,0,.81)
 shine=np.clip(spec*.85+froth*.98,0,1)
 # A clear blue-grey water body, white specular foam, not neon emissive.
 base=np.stack([24+27*fres,105+50*fres,119+59*fres],axis=-1)
 rgb=base*(1-shine[:,:,None])+np.array([218,245,240])*shine[:,:,None]
 rgba=np.zeros((N,N,4),np.uint8);rgba[:,:,:3]=np.clip(rgb,0,255).astype(np.uint8);rgba[:,:,3]=np.uint8(alpha*255);rgba[rgba[:,:,3]<2]=0
 body=project(Image.fromarray(rgba))
 # Independent material maps; signed UV displacements encoded around 128, alpha mask.
 # Preview consumers decode RG to background pixel offsets; this is not a game shader integration.
 amount=visible*np.clip(.35+np.hypot(u,v)*.30,0,1)
 shiftX=np.clip(nx*amount,-1,1);shiftY=np.clip(ny*amount,-1,1)
 dd=np.zeros((N,N,4),np.uint8);dd[:,:,0]=np.uint8(np.clip(128+shiftX*120,0,255));dd[:,:,1]=np.uint8(np.clip(128+shiftY*120,0,255));dd[:,:,2]=np.uint8(np.clip((h-hbase)*100+128,0,255));dd[:,:,3]=np.uint8(visible*255)
 normal=np.zeros((N,N,4),np.uint8);normal[:,:,0]=np.uint8((nx*.5+.5)*255);normal[:,:,1]=np.uint8((ny*.5+.5)*255);normal[:,:,2]=np.uint8((nz*.5+.5)*255);normal[:,:,3]=np.uint8(visible*255)
 # Data maps preserve straight channel bytes during projection (resampling
 # channels separately prevents alpha compositing from changing encoded vectors).
 def project_data(a,neutral):
  hh=round(N*.60);out=np.empty((N,N,4),np.uint8);out[:]=neutral
  for k in range(4):out[(N-hh)//2:(N-hh)//2+hh,:,k]=np.array(Image.fromarray(a[:,:,k]).resize((N,hh),Image.Resampling.BILINEAR))
  return Image.fromarray(out)
 disp=project_data(dd,[128,128,128,0]);normtex=project_data(normal,[128,128,255,0])
 # Track actual solved perturbation front radius, conservation, and flow.
 wave=np.maximum(h-hbase,0);sel=(rad>3)&(rad<110);w=wave[sel]**2
 wr=float((rad[sel]*w).sum()/max(w.sum(),1e-9));mass=float(h.sum())
 hashes={x:save(im,x,i) for x,im in [('surface',body),('distortion',disp),('normal',normtex)]}
 metrics.append(dict(frame=i,time=cursor,mass=mass,massRelativeError=abs(mass-mass0)/mass0,minDepth=float(h.min()),maxDepth=float(h.max()),maxSpeed=float(np.hypot(u,v).max()),weightedWaveRadius=wr,wetCoverage=int((visible>.2).sum()),maxEncodedDisplacement=float(np.max(np.abs(dd[:,:,:2].astype(float)-128))),hashes=hashes))
assert max(x['massRelativeError'] for x in metrics)<1e-9
assert metrics[21]['weightedWaveRadius']>metrics[5]['weightedWaveRadius']+18,(metrics[5],metrics[21])
assert maxCfl<=.421
assert np.max(np.array(Image.open(r/'sim/surface/000.png'))[:,:,3])==0 and np.max(np.array(Image.open(r/'sim/surface/042.png'))[:,:,3])==0
report=dict(method='2D conservative shallow-water mass and horizontal momentum finite volume: Rusanov numerical flux, adaptive CFL, visual weak friction. Foam is artistic transported scalar and material approximation.',scope='offline visual lookdev, not engineering validation or runtime game physics',seed=seed,grid=[N,N],baselineDepth=hbase,gravity=g,substepsPerFrame=sub,frames=metrics,secondaryLandingImpulses=[dict(frame=n,gridX=x,gridY=y,amplitude=a)for n,x,y,a in landings],maxCfl=maxCfl,maxRelativeMassError=max(x['massRelativeError']for x in metrics),projectionY=.60,displacementEncoding='RG signed around 128, B surface height perturbation encoded, A water coverage; neutral transparent outside; scale chosen by consumer')
(r/'simulation-report.json').write_text(json.dumps(report,indent=2)+'\n')
print('mass',report['maxRelativeMassError'],'CFL',maxCfl,'radius',metrics[5]['weightedWaveRadius'],metrics[21]['weightedWaveRadius'],'wet',metrics[21]['wetCoverage'])
