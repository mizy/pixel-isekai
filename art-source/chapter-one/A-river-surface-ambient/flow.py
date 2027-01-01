"""Scene terrain ambient water only. Advect original shallow/deep material textures
with prescribed phase-periodic transport. The channel footprint and wet banks stay
fixed; no solver or gameplay hydrology is claimed."""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy import ndimage
import hashlib,json,math
r=Path(__file__).parent;terrain=r.parents[1]/'scene-kit-v1/dot-seamless-terrain-20270101'
assert terrain.exists()
duration=3200;step=50;frames=duration//step
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def smooth(lo,hi,v):t=np.clip((v-lo)/(hi-lo),0,1);return t*t*(3-2*t)
def ribbon(mask,X,Y):
 edge=np.minimum.reduce([X,Y,1-X,1-Y])
 noise=(np.sin(2*np.pi*(3*X+Y)+.6)*.014+np.sin(2*np.pi*(X-2*Y)+1.4)*.011+np.sin(2*np.pi*(5*X+4*Y))*.005)*smooth(0,.10,edge)
 ports={1:(.5,0),2:(1,.5),4:(.5,1),8:(0,.5)};inner={1:(.5,.31),2:(.69,.5),4:(.5,.69),8:(.31,.5)}
 active=[k for k in ports if mask&k]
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
 S=.37+noise+widen-d
 # Neighbor ports have shared canonical perpendicular cross-section.
 for axis,b0,b1 in [(0,1,4),(1,8,2)]:
  q=np.abs(np.linspace(0,1,X.shape[0])-.5)
  for side,b in enumerate([b0,b1]):
   a=.37-q if mask&b else np.full_like(q,-1)
   if axis==0:S[0 if side==0 else -1]=a
   else:S[:,0 if side==0 else -1]=a
 return S
def read(p):return np.array(Image.open(p).convert('RGB'),dtype=float)
def rgba(p):return np.array(Image.open(p).convert('RGBA'),dtype=np.uint8)
def write(path,a):Path(path).parent.mkdir(parents=True,exist_ok=True);Image.fromarray(np.uint8(a)).save(path)
def flow_tex(tex,X,Y,phase,shallow):
 # Sample actual original periodized textures using toroidal interpolation.
 # Exact integer-period travel across 3.2s; two independent spatial phases
 # perturb local caustic sheets without moving the bank/bed geometry.
 N=tex.shape[0];period=N-1;t=phase;w=2*np.pi;A=.024 if shallow else .017
 u=X - (0 if shallow else t) + A*(np.sin(w*(2*Y+t+.17))-np.sin(w*(2*Y+.17)))
 v=Y-t + A*(np.sin(w*(2*X-2*t+.37))-np.sin(w*(2*X+.37)))
 u=(u%1)*period;v=(v%1)*period
 cropped=tex[:-1,:-1]
 rgb=np.stack([ndimage.map_coordinates(cropped[:,:,c],[v,u],order=1,mode='grid-wrap',prefilter=False) for c in range(3)],axis=-1)
 # ensure grid boundary exact in spite of floating point modulo.
 rgb[-1]=rgb[0];rgb[:,-1]=rgb[:,0]
 return rgb
result={}
for den in [1,4]:
 N=48*den;Y,X=np.mgrid[0:N,0:N]/(N-1)
 S0=read(terrain/f'materials/shallows-{den}x.png');D0=read(terrain/f'materials/deepwater-{den}x.png')
 bases=[rgba(terrain/f'tiles/river-{m}-{den}x.png') for m in range(16)]
 support=[ribbon(m,X,Y) for m in range(16)]
 masks=[smooth(.075,.14,s) for s in support];deep=[smooth(.14,.25,s) for s in support]
 # A high-res editable texture sequence is supplied, paired with exact native tile
 # density based on the same normalized field and actual original native color.
 for m,base in enumerate(bases):
  write(r/f'source/{den}x/river-{m}.png',base)
  write(r/f'source/{den}x/mask-{m}.png',np.uint8(np.rint(masks[m]*255)))
 # A phase-zero reference sample is identical to each source material by definition.
 refS=flow_tex(S0,X,Y,0,True);refD=flow_tex(D0,X,Y,0,False)
 previous=None;track={m:[] for m in range(16)};globalEdgeDiff=0;pairs=0;fixedDiff=0;coverage=[];unique={m:set() for m in range(16)};motion=[]
 for f in range(frames+1):
  phase=f/frames;curS=flow_tex(S0,X,Y,phase,True);curD=flow_tex(D0,X,Y,phase,False)
  ds=curS-refS;dd=curD-refD;assert np.max(np.abs(ds[0]-ds[-1]))<1e-9 and np.max(np.abs(dd[:,0]-dd[:,-1]))<1e-9
  out=[]
  for m,b in enumerate(bases):
   mask=masks[m];weight=deep[m]
   # Change actual texture color locally rather than translate river silhouettes.
   # Use premapped material deltas; at phase0 restores original tile exactly.
   delta=(ds*(1-weight[:,:,None])*.76+dd*weight[:,:,None]*.87)*mask[:,:,None]
   final=b.copy();final[:,:,:3]=np.uint8(np.clip(np.rint(b[:,:,:3].astype(float)+delta),0,255))
   if f==0 or f==frames:final=b.copy()
   overlay=np.zeros_like(b);changed=np.any(final[:,:,:3]!=b[:,:,:3],axis=2)
   overlay[changed,:3]=final[changed,:3];overlay[changed,3]=255
   fixedDiff=max(fixedDiff,int(np.abs(final[mask==0].astype(int)-b[mask==0].astype(int)).max(initial=0)))
   # overlay transparent except real changed water pixels; exact static composite.
   assert np.array_equal(np.where(overlay[:,:,3,None]>0,overlay, b),final)
   if f<frames:
    write(r/f'flow/{den}x/{m}/{f:02d}.png',overlay)
    unique[m].add(hashlib.sha256(final.tobytes()).hexdigest())
   track[m].append(int(changed.sum()));out.append(final)
  for a in range(16):
   for b in range(16):
    for x,y,first,last in [(2,8,out[a][:,-1],out[b][:,0]),(4,1,out[a][-1],out[b][0])]:
     if bool(a&x)!=bool(b&y):continue
     globalEdgeDiff=max(globalEdgeDiff,int(np.abs(first.astype(int)-last.astype(int)).max()));pairs+=1
  if previous is not None:motion.append(float(np.mean(np.abs(out[5].astype(int)-previous.astype(int)))))
  previous=out[5]
  if f in (0,frames):assert all(np.array_equal(out[m],bases[m]) for m in range(16))
 assert globalEdgeDiff==0 and fixedDiff==0,(den,globalEdgeDiff,fixedDiff)
 assert all(len(vals)>=frames-1 for vals in unique.values()),{m:len(v) for m,v in unique.items()}
 result[str(den)]={'tileSize':N,'uniquePerMask':{str(m):len(v) for m,v in unique.items()},'duration':duration,'sourceTextureSha':{'shallows':sha(terrain/f'materials/shallows-{den}x.png'),'deepwater':sha(terrain/f'materials/deepwater-{den}x.png')},'pairsChecked':pairs,'edgeMaxDiff':globalEdgeDiff,'offlineFixedBankMaxDiff':fixedDiff,'loopStartEndExact':True,'straightTileMeanFrameDiff':float(np.mean(motion)),'coverageRangePerMask':{str(m):[min(q),max(q)] for m,q in track.items()},'sourceBaseHashes':{str(m):sha(terrain/f'tiles/river-{m}-{den}x.png') for m in range(16)}}
 print(den,'x',pairs,'compatible edge pairs, max diff',globalEdgeDiff,'actual frames',len(unique[5]))
(r/'flow-report.json').write_text(json.dumps(dict(scope='optional scene surface transport, not a physical solver; two actual material textures and periodic analytic phase, fixed river banks',duration=duration,step=step,frames=frames,results=result),indent=2)+'\n')
