import math,json,sys
p=sys.argv[1]
r=json.load(open(p))
worst=[0,None];held=[0,None];jumps=[]
for v,nodes in r['views'].items():
 for c in r['clips']:
  tracks={}
  for k in c['keys']:
   if k.get('view') in (None,v):tracks.setdefault(k['bone'],{})[k['frame']]=(k['x'],k['y'],k['angle'])
  for bone,track in tracks.items():
   if bone.endswith('Upper')or bone.endswith('Fore'):
    for i in range(c['frames']-1):
     a=track.get(i,(0,0,0))[2];b=track.get(i+1,(0,0,0))[2]
     if abs(a-b)>90:jumps.append((v,c['id'],bone,i,a,b))
  for fi in range((c['frames']-1)*2+1):
   f=fi/2;lo=int(f);hi=min(c['frames']-1,lo+1);t=f-lo;solved={}
   for b in nodes:
    a=tracks.get(b['id'],{}).get(lo,(0,0,0));z=tracks.get(b['id'],{}).get(hi,a)
    k=tuple(x+(y-x)*t for x,y in zip(a,z));px,py,pa=solved.get(b['parent'],(0,0,0));dx=b['x']+k[0];dy=b['y']+k[1];a=pa+math.radians(b['angle']+k[2]);solved[b['id']]=(px+dx*math.cos(pa)-dy*math.sin(pa),py+dx*math.sin(pa)+dy*math.cos(pa),a)
   for id in ('L','R'):
    x,y,a=solved[id+'Fore'];hx,hy,_=solved[id+'Hand'];err=math.hypot(x-5.6*math.sin(a)-hx,y+5.6*math.cos(a)-hy)
    if err>worst[0]:worst=[err,(v,c['id'],f,id)]
    if c['id']!='death' and err>held[0]:held=[err,(v,c['id'],f,id)]
assert held[0]<.03 and worst[0]<.15 and not jumps,(held,worst,jumps)
print(json.dumps({'scope':'author FK endpoint sampling on integer and half-frames; not production screenshot','heldMax':held,'allMaxIncludingRelease':worst,'angleJumps':jumps},ensure_ascii=False))
