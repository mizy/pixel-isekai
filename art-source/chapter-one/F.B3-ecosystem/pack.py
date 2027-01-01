from pathlib import Path
from PIL import Image
import json,hashlib,sys,math,os
here=Path(__file__).resolve().parent.parent/os.environ.get("FB3_BATCH","F.B3-ecosystem")
registry=json.loads(Path('src/assets/atlases/creatures.json').read_text())
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
# cell order, true front/rear original authored texture parts
spec={
 'shell_beetle':(3,2,[(d,b,v) for d,v in [('se','down'),('ne','up')] for b in ['head','elytraL','elytraR']]),
 'marsh_crab':(2,1,[('se','shell','down'),('ne','shell','up')]),
 'reed_serpent':(3,2,[(d,b,v) for d,v in [('se','down'),('ne','up')] for b in ['head','neck','coil']]),
 'spore_mushroom':(2,2,[('se','cap','down'),('ne','cap','up'),('se','face','down'),('ne','stem','up')]),
 'thorn_vine':(2,2,[('se','head','down'),('ne','head','up'),('se','trunk','down'),('ne','trunk','up')]),
 'lantern_wisp':(2,2,[('se','hood','down'),('ne','hood','up'),('se','torso','down'),('ne','torso','up')]),
 'joint_puppet':(2,2,[('se','head','down'),('ne','head','up'),('se','chest','down'),('ne','chest','up')]),
 'rift_claw_wolf':(3,2,[(d,b,v) for d,v in [('se','down'),('ne','up')] for b in ['head','shoulder','pelvis']]),
 **{k:(2,2,[('se','head','down'),('ne','head','up'),('se','chest','down'),('ne','chest','up')]) for k in ['bandit_leader','forest_giant_goblin','valley_guard','thread_soldier']},
 'ruin_acolyte':(2,2,[('se','core','down'),('ne','core','up'),('se','collar','down'),('ne','collar','up')]),
 'brush_imp':(2,2,[('se','head','down'),('ne','head','up'),('se','torso','down'),('ne','torso','up')]),
 'chroma_leech':(2,2,[('se','head','down'),('ne','head','up'),('se','neck','down'),('ne','neck','up')]),
 'broken_mask':(3,2,[(d,b,v) for d,v in [('se','down'),('ne','up')] for b in ['plateL','center','plateR']]),
 'ink_moth':(2,2,[('se','head','down'),('ne','head','up'),('se','body','down'),('ne','body','up')]),
 'hourglass':(2,2,[('se','glassTop','down'),('ne','glassTop','up'),('se','glassBottom','down'),('ne','glassBottom','up')]),
 'eraser':(2,2,[('se','core','down'),('ne','core','up'),('se','upper','down'),('ne','upper','up')])
}
def angle_mix(a,b,w):return a+(((b-a+540)%360)-180)*w
for kind in sys.argv[1:] or [k for k in spec if (here/k/'source/diagonal-original.png').exists()]:
 p=here/kind;s=p/'source';a=registry[kind];r=a['rig'];oldfile=Path('public/assets/monsters/rigs')/a['file'];assert sha(oldfile)==a['hash'];old=Image.open(oldfile).convert('RGBA')
 im=Image.open(s/'diagonal-original.png').convert('RGBA');w,h=im.size;cols,rows,defs=spec[kind];parts=dict(r['parts']);views={};cell=128;out=Image.new('RGBA',(max(old.width,cols*cell),old.height+rows*cell));out.paste(old,(0,0));receipt={}
 for i,(d,b,v) in enumerate(defs):
  box=(i%cols*w//cols,i//cols*h//rows,(i%cols+1)*w//cols,(i//cols+1)*h//rows);tile=im.crop(box)
  replacement=s/'ne-head-corrected.png'
  if kind=='thread_soldier' and d=='ne' and b=='head' and replacement.exists():tile=Image.open(replacement).convert('RGBA');box=('corrected',sha(replacement))
  bb=tile.getchannel('A').point(lambda x:255 if x>40 else 0).getbbox();assert bb;tile=tile.crop((bb[0]-2,bb[1]-2,bb[2]+2,bb[3]+2));tile.putalpha(tile.getchannel('A').point(lambda x:0 if x<28 else round(x*.62) if kind=='hourglass' else x))
  rb=next(x for x in r['views']['right'] if x['id']==b);vb=next(x for x in r['views'][v] if x['id']==b);r0=parts[rb['part']];q=parts[vb['part']];sw=round(.55*r0['width']+.45*q['width']);sh=round(.55*r0['height']+.45*q['height']);vx=(r0['pivotX']/r0['width']+q['pivotX']/q['width'])/2;vy=(r0['pivotY']/r0['height']+q['pivotY']/q['height'])/2

  if kind=='rift_claw_wolf' and b in ['head','shoulder']:sw=round(sw*.86);sh=round(sh*.90)
  tile.thumbnail((sw,sh),Image.Resampling.LANCZOS);pad=Image.new('RGBA',(tile.width+2,tile.height+2));pad.paste(tile,(1,1));name=d+'_'+b;f=s/(name+'.png');pad.save(f);x=i%cols*cell;y=old.height+i//cols*cell;out.paste(pad,(x,y));parts[name]={'x':x,'y':y,'width':pad.width,'height':pad.height,'pivotX':1+tile.width*vx,'pivotY':1+tile.height*vy};receipt[name]={'sourceCell':box,'crop':bb,'size':pad.size,'sha':sha(f),'origin':parts[name]}
 for d,v in [('se','down'),('ne','up')]:
  back=v=='up';view=[dict(b) for b in r['views']['right']];front={b['id']:b for b in r['views'][v]}
  for b in view:
   n=b['id'];f=front[n]
   if n=='root':continue
   if d+'_'+n in parts:b['part']=d+'_'+n
   elif back and not f.get('part'):b.pop('part',None)
   # real part projection from original front/rear and profile joint arrangement
   if n not in ['body','waist','root']:
    b['x']=.68*b['x']+.43*f['x'];b['y']=.68*b['y']+.32*f['y'];b['angle']=angle_mix(b['angle'],f['angle'],.31)
   if kind in ['shell_beetle','marsh_crab']:
    if len(n)==3 and n[0] in 'LR' and n[1].isdigit():
     rr=next(x for x in r['views']['right'] if x['id']==n)
     if n.endswith('U'):
      b['x']=rr['x']*.88+(1.1 if n[0]=='R' else -1.1);b['y']=rr['y']+( -.30 if back else .30)*rr['x']+(1.0 if n[0]=='R' else .28);b['angle']=rr['angle']+(8 if back else -8);b['z']=rr['z']
     else:
      b['x']=rr['x'];b['y']=rr['y'];b['angle']=rr['angle'];b['z']=rr['z']
     b['part']=rr['part'];b['flip']=rr.get('flip',False)
    if kind=='shell_beetle' and n=='elytraL': b['x']-=.4;b['y']-=.25
    if kind=='shell_beetle' and n=='elytraR': b['x']+=.4;b['y']+=.25
    if kind=='shell_beetle' and n=='horn' and back:b.pop('part',None)
    if back and n.startswith('eye'):b['z']=min(b['z'],f['z'])
   if kind=='reed_serpent' and n in ['belly','tongue','crown','fin','tail','body'] and f.get('part'):
    if back or n in ['belly','crown']:b['part']=f['part']
   if kind=='spore_mushroom':
    if n=='face' and back:b.pop('part',None)
    if n=='face' and not back:b['x']=.55;b['y']=.55
    if n in ['rim','fold','gills'] and back:b['part']=f['part']
    if n=='fold' and back:b['x']=-3.8
   if kind=='thorn_vine' and n in ['crown','bud'] and back:b['part']=f['part'];b['z']=f['z']
   if kind=='lantern_wisp':
    if n=='face' and back:b.pop('part',None)
    if n=='face' and not back:b['x']=.45
    if n in ['farArm','nearArm','hand','handle','lamp','wick'] and back:
     # preserve coherent fixed hand-to-handle chain by taking original rear-side joint transforms
     for key in ['x','y','angle','z','part']:
      if key in f:b[key]=f[key]
      elif key=='part':b.pop(key,None)
    if n in ['hem','ribbon','clasp'] and back and f.get('part'):b['part']=f['part']
   if kind=='joint_puppet' and n in ['knot','cord'] and back:b['part']=f['part'];b['z']=f['z']
   if kind=='ruin_acolyte' and n.startswith(('cluster','sat','chip')) and back:b['part']=f['part'];b['z']=f['z']
   if kind=='ruin_acolyte' and n in ['clusterL','clusterR']:
    b['x']+=(-1.5 if n=='clusterL' else 1.5);b['z']=8 if n=='clusterR' and not back or n=='clusterL' and back else 0
   if kind=='thread_soldier' and n in ['spool','thread','shield'] and back:b['part']=f['part'];b['z']=f['z']
   if kind=='chroma_leech' and n.startswith('band') and back:b['part']=f['part']
   if kind=='broken_mask' and n in ['clothL','clothR','seam','jaw'] and back:b['part']=f['part'];b['z']=f['z']
   if kind=='ink_moth' and n in ['wingL','hindL','wingR','hindR']:
    if back:b['part']=f['part'];b['z']=f['z']
    if n=='wingL':b['x']-=.45
    if n=='wingR':b['x']+=.45
   if kind=='hourglass' and n in ['sandTop','sandBottom','rodL','rodR','capTop','capBottom','swivel'] and back:b['part']=f['part'];b['z']=f['z']
   if kind=='eraser' and n in ['trail','left','right','rift'] and back:b['part']=f['part']

   if kind=='rift_claw_wolf':
    sign=-1 if back else 1
    if n=='pelvis':b.update(x=-3.85,y=-sign*1.25,z=4 if back else 2)
    if n=='shoulder':b.update(x=3.2,y=sign*.70-.35,z=2 if back else 5)
    if n=='head':b.update(x=3.55,y=-1.4+sign*.45,z=3.4 if back else 11)
    if n=='ruff':b.update(x=1.85,y=sign*.4,z=3 if back else 8,part=f['part'],angle=sign*11)
    if n in ['FLU','FRU','HLU','HRU']:
     b['x']={'FLU':-1.55 if back else 1.55,'FRU':1.4 if back else -1.55,'HLU':-1.7 if back else 1.1,'HRU':1.0 if back else -1.7}[n];b['y']={'FLU':1.8,'FRU':3.1,'HLU':1.65,'HRU':2.75}[n];b['z']={'FLU':-4,'FRU':7,'HLU':-7,'HRU':6}[n]
    if n in ['FLL','FRL','HLL','HRL']:b['z']=next(x['z'] for x in view if x['id']==b['parent'])+.1
   if kind in ['bandit_leader','forest_giant_goblin','valley_guard']:
    if n in ['earL','earR'] and kind=='valley_guard':b.pop('part',None)
    if kind=='forest_giant_goblin' and n in ['belly','patch']:b.pop('part',None)
    if n in ['patch','scarf','scarfTail','collar'] and back and f.get('part'):b['part']=f['part']
    if n in ['LThigh','RThigh','LUpper','RUpper']:b['y']=.7*b['y']+.3*f['y']

  views[d]=view
 for d,src in [('sw','se'),('nw','ne')]:
  views[d]=[{**b,'x':-b['x'],'angle':-b['angle'],'flip':not b.get('flip',False)} for b in views[src]]
 assert out.crop((0,0,old.width,old.height)).tobytes()==old.tobytes()
 out.save(p/'atlas.png');(p/'direction-source.json').write_text(json.dumps({'parts':parts,'views':views,'clips':[]},indent=2)+'\n');(s/'receipt.json').write_text(json.dumps({'source':{'sha':sha(s/'diagonal-original.png'),'size':im.size},'old':{'sha':a['hash'],'size':old.size},'atlas':{'sha':sha(p/'atlas.png'),'size':out.size},'originalPixelsPreserved':True,'parts':receipt},indent=2)+'\n');print(kind,'PASS',out.size)
