from pathlib import Path
from PIL import Image
import numpy as np,json
r=Path(__file__).parent;sh=json.loads((r/'shadow-manifest.json').read_text());results=[]
for d in (1,4):
 c=np.array(Image.open(r/sh['contact']['art'+str(d)+'x']).convert('RGBA'))[:,:,3];x0,y0,w,h=sh['contact']['rect'];casts=np.array(Image.open(r/sh['cast']['art'+str(d)+'x']).convert('RGBA'))[:,:,3]
 for name in ['back','front']:
  a=np.array(Image.open(r/'parts'/f'{name}-{d}x.png').convert('RGBA'))[:,:,3];ys,xs=np.where(a>=128);base=ys.max();near=a[max(0,base-3*d):base+1].max(axis=0)/255;points=np.where(near>.30)[0]
  hits=0
  for x in points:
   u=x-x0*d;v=base-y0*d
   if 0<=v<c.shape[0] and 0<=u<c.shape[1] and c[v,u]>=8:hits+=1
  coverage=hits/len(points);assert coverage>=.90,(d,name,coverage)
  results.append(dict(density=d,support=name,footPixels=len(points),contactPixels=hits,coverage=coverage,castPeak=int(casts.max())))
(r/'preview/shadow-quality.json').write_text(json.dumps(results,indent=2)+'\n');print(results)
