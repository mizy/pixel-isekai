"""Publish authored gesture/phase tracks under 22e205e0 runtime names.
Uses original texture/pivot data; no new damage, lock or VFX. Replay is authoritative.
"""
from pathlib import Path
import json, hashlib, math
root=Path(__file__).parent; source=root/'source'
d=json.loads((source/'creature-candidate-v1.json').read_text()); kind=root.name
clips={c['id']:c for c in d['clips']}
views=d['views']; bones=[n['id'] for n in views['right'] if n['id']!='root']
def alias(name,old):
 assert name not in clips; c={**clips[old],'id':name};d['clips'].append(c);clips[name]=c
def add(name,frames,fps,poses,loop=False):
 # Paint-ready authored local transforms, with independent facing tracks.
 assert name not in clips
 keys=[]
 for bone in bones:
  tr={v:[(f,tuple(round(z,3) for z in ps[v].get(bone,(0,0,0)))) for f,ps in poses] for v in views}
  common=len({tuple(x) for x in tr.values()})==1
  for v,track in ({'*':next(iter(tr.values()))} if common else tr).items():
   if all(x==y==z==0 for _,(x,y,z) in track): continue
   for f,(x,y,a) in track:
    k={'bone':bone,'frame':f,'x':x,'y':y,'angle':a}
    if v!='*': k['view']=v
    keys.append(k)
 assert keys
 c={'id':name,'frames':frames,'fps':fps,'loop':loop,'keys':keys};d['clips'].append(c);clips[name]=c
def sample(clip,v,f):
 p={}
 for b in bones:
  val=[0.,0.,0.]
  for view in [None,v]:
   keys=[k for k in clips[clip]['keys'] if k['bone']==b and k.get('view')==view]
   if not keys: continue
   keys=sorted(keys,key=lambda k:k['frame']);lo=max([k for k in keys if k['frame']<=f] or [keys[0]],key=lambda k:k['frame']);hi=min([k for k in keys if k['frame']>=f] or [keys[-1]],key=lambda k:k['frame']);u=(f-lo['frame'])/max(1,hi['frame']-lo['frame'])
   for i,n in enumerate(('x','y','angle')):val[i]+=lo[n]+(hi[n]-lo[n])*u
  p[b]=tuple(val)
 return p
def apply(p,b,dx=0,dy=0,a=0):
 assert b in bones,b
 u=p.get(b,(0,0,0));p[b]=(u[0]+dx,u[1]+dy,u[2]+a)
def gesture(v,style,wind,q):
 side=v=='right';front=v=='down';sign=1 if front or side else -1
 # Sword is already an authored directed weapon stroke. Other mimics are
 # visibly authored gestures from the textured forearms, not fake props.
 if style=='sword':
  return sample('windup' if wind else 'attack',v,16*q if wind else 12*q)
 p={}
 q=max(0,min(1,q)); a=lambda b,x=0,y=0,r=0:apply(p,b,x*q,y*q,r*q)
 if style=='staff':
  # Deliberate two-arm horizontal preparation and broad swept gesture.
  a('chest',.2 if side else 0,-.15,-9 if side else -5*sign)
  a('LUpper',0,-.4,-63 if side else 45*sign);a('LLower',0,0,-36 if side else 20*sign)
  a('RUpper',0,-.2,-35 if side else -42*sign);a('RLower',0,0,-52 if side else -22*sign)
  if not wind:
   a('chest',.4 if side else 0,.3,19 if side else 12*sign)
   a('LUpper',0,0,105 if side else -82*sign);a('LLower',0,0,48 if side else -35*sign)
   a('RUpper',0,0,72 if side else 75*sign);a('RLower',0,0,52 if side else 36*sign)
 elif style=='bow':
  # Pull-back asymmetry: stabilizing arm extends, other hand draws toward face.
  a('chest',0,-.35,-4 if side else -6*sign)
  a('LUpper',0,-.25,-69 if side else 64*sign);a('LLower',0,0,-16 if side else 18*sign)
  a('RUpper',0,-.4,-45 if side else -41*sign);a('RLower',0,0,-91 if side else -68*sign)
  if not wind:
   a('RLower',0,0,61 if side else 50*sign);a('RUpper',.15,0,23 if side else 18*sign)
   a('chest',0,0,7 if side else 10*sign)
 else:
  # Compact raised guard, short forward jab; avoids broad sweep silhouette.
  a('chest',.1 if side else 0,.4,3*sign)
  a('LUpper',0,-.45,-35 if side else 24*sign);a('LLower',0,0,-73 if side else 66*sign)
  a('RUpper',0,-.55,-30 if side else -24*sign);a('RLower',0,0,-82 if side else -60*sign)
  if not wind:
   a('chest',.35 if side else 0,-.2,8*sign)
   a('RUpper',0,0,-46 if side else -32*sign);a('RLower',0,0,76 if side else 57*sign)
   a('LUpper',0,0,12 if side else 8*sign)
 if kind=='faceless_puppet':
  a('mask',0,-.15,-4*sign if wind else 6*sign);a('bar',0,-.35,5*sign if wind else -10*sign)
  a('LCord',0,.35,9*sign if wind else -12*sign);a('RCord',0,.3,-9*sign if wind else 15*sign)
  a('strings',0,0,3*sign if wind else -9*sign);a('mantle',0,0,-6*sign if wind else 13*sign)
 else:
  a('head',0,-.15,-4*sign if wind else 5*sign);a('paperEdge',0,.22,6*sign if wind else -13*sign)
  a('capeTail',0,0,-7*sign if wind else 16*sign)
  # Keep the original sword/brush attached; non-sword spells are gestures
  # with the inactive sword lowered, not claims of displaying another weapon.
  a('sword',0,0,55*sign if side else 32*sign);a('brush',0,0,-10*sign if wind else 8*sign)
 return p
def lerp(p,q,u):
 return {b:tuple(a+(c-a)*u for a,c in zip(p.get(b,(0,0,0)),q.get(b,(0,0,0)))) for b in bones}
if kind=='chroma_devourer':
 alias('stagger','stagger_expose')
 for mode,baseclip in [('windup','windup'),('attack','attack')]:
  poses=[]
  for f in (0,4,8,12,16):
   intensity=(f/16 if mode=='windup' else min(f/12,(16-f)/4))
   ps={}
   for v in views:
    p=sample(baseclip,v,f);side=v=='right'
    # Heavier half-health phase: lower forequarters, sac splay, wide jaw.
    apply(p,'body',0,.65*intensity,2*intensity if side else 0);apply(p,'shoulder',0,.42*intensity,0)
    apply(p,'neck',0,.35*intensity,-5*intensity if side else 0)
    apply(p,'lowerjaw',0,(.0 if mode=='windup' else .85*intensity),(-4 if mode=='windup' else 11)*intensity if side else 0)
    apply(p,'sacRed',-.65*intensity,.25*intensity,-11*intensity);apply(p,'sacCyan',.65*intensity,.25*intensity,11*intensity);apply(p,'sacGold',0,-.45*intensity,3*intensity)
    apply(p,'tail',0,0,11*intensity if mode=='attack' else -8*intensity);ps[v]=p
   poses.append((f,ps))
  add('phase2_'+mode,17,16 if mode=='windup' else 40,poses)
 # A normal recovery is unlike stun. Mouth closes and sacs settle.
 add('recovery',17,16/1.5,[(f,{v:lerp(sample('attack',v,12),{},1-(1-f/16)**2) for v in views}) for f in (0,4,8,12,16)])
else:
 for style in ('sword','staff','bow','fist'):
  windPose={v:gesture(v,style,True,1) for v in views}
  hitPose={v:gesture(v,style,False,1) for v in views}
  for phase in ([1,2] if kind=='unfinished_self' else [1]):
   pre='phase2_' if phase==2 else ''
   for mode in ('windup','attack'):
    poses=[]
    for f in (0,4,8,12,16):
     ps={}
     for v in views:
      if style=='sword':
       p=sample(mode,v,f)
      elif mode=='windup':p=gesture(v,style,True,f/16)
      elif f<=12:p=lerp(windPose[v],hitPose[v],f/12)
      else:p=lerp(hitPose[v],{},(f-12)/4)
      if phase==2:
       # Original second-stage brush/inking arm and paper edge join the
       # committal gesture, without adding effects or hit areas.
       q=f/16 if mode=='windup' else min(f/12,(16-f)/4)
       side=v=='right';sign=1 if v!='up' else -1
       apply(p,'paperEdge',.4*q,.35*q,14*q*sign)
       apply(p,'LUpper',0,-.35*q,(-18 if side else 15*sign)*q)
       apply(p,'LLower',0,0,(-15 if side else 10*sign)*q)
       apply(p,'brush',0,0,-15*q*sign if mode=='windup' else 11*q*sign)
       apply(p,'capeTail',0,.2*q,-9*q*sign if mode=='windup' else 13*q*sign)
      ps[v]=p
     poses.append((f,ps))
    add(pre+style+'_'+mode,17,16/(.7 if kind=='faceless_puppet' else .8) if mode=='windup' else 40,poses)
 if kind=='faceless_puppet':
  # Paper echo is a slack independent harmless silhouette (no attack track).
  add('echo',17,20,[(f,{v:sample('false_dissolve',v,f) for v in views}) for f in (0,4,8,12,16)],True)
  add('recovery',17,16/1.35,[(f,{v:lerp(sample('true_pause',v,8),{},f/16) for v in views}) for f in (0,4,8,12,16)])
 else:
  add('recovery',17,16/1.3,[(f,{v:lerp(sample('restore_settle',v,8),{},f/16) for v in views}) for f in (0,4,8,12,16)])
out=root/'creature.json';out.write_text(json.dumps(d,indent=2)+'\n')
prov=json.loads((source/'part-provenance-candidate-v1.json').read_text());prov['nativeActionContract']='22e205e0; separate authored stance and phase tracks; original material and bones preserved'
prov['sha256']['creature.json']=hashlib.sha256(out.read_bytes()).hexdigest();prov['sha256']['source/creature-candidate-v1.json']=hashlib.sha256((source/'creature-candidate-v1.json').read_bytes()).hexdigest()
(source/'part-provenance.json').write_text(json.dumps(prov,indent=2)+'\n')
print(kind,len(d['clips']),[x['id'] for x in d['clips']])
