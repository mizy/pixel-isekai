from pathlib import Path
from PIL import Image,ImageDraw
from scipy import ndimage
import numpy as np,math,json,os
r=Path(__file__).parent;image=Image.open(r/'source/sheet.png').convert('RGBA');spec=json.loads((r/'source/initial-selection.json').read_text());final=json.loads((r/'asset-manifest.json').read_text())
baseline={}
for s in spec:
 rect=s['rect'];cell=image.crop(rect);raw=np.array(cell);alpha=raw[:,:,3].astype(float);labs,_=ndimage.label(alpha>=237,np.ones((3,3)));cnt=np.bincount(labs.ravel());cnt[0]=0;core=cnt[labs]>=max(12,cnt.max()*.0018);sup=ndimage.binary_dilation(core,iterations=2)
 cleaned=np.where(sup,np.clip((alpha-215)/27,0,1)*255,0).astype(np.uint8);cleaned[core&(alpha>=242)]=255;raw[:,:,3]=cleaned;raw[cleaned<8]=0;im=Image.fromarray(raw)
 P=np.array(s['p0'],float)-np.array(rect[:2]);Q=np.array(s['p1'],float)-np.array(rect[:2]);top=s['role']=='crown';A=np.array([32,10] if top else [32,22],float);B=np.array([32,22] if top else [32,40],float)
 pv=Q-P;av=B-A;scale=np.linalg.norm(pv)/np.linalg.norm(av);ang=math.atan2(pv[1],pv[0])-math.atan2(av[1],av[0]);M=np.array([[math.cos(ang),-math.sin(ang)],[math.sin(ang),math.cos(ang)]])*scale;off=P-M@A
 baseline[s['id']]=im.transform((64,64),Image.Transform.AFFINE,(M[0,0],M[0,1],off[0],M[1,0],M[1,1],off[1]),Image.Resampling.BICUBIC)
# Optional isolated preflight inputs; do not replace original evidence.
target=os.environ.get('DOT_PREFLIGHT_INITIAL_DIR');proof=r/'preview'
if target:
 proof=Path(target).resolve();check=(Path.cwd()/'.verify/equipment-production').resolve()
 assert proof.is_relative_to(check) and proof!=check
 proof.mkdir(parents=True,exist_ok=False)
 negatives=[]
 for a in final['items']:
  name=a['id']+'-1x.png';baseline[a['id']].save(proof/name);negatives.append(dict(a,art={'1':name}))
 (proof/'initial-manifest.json').write_text(json.dumps({'items':negatives},indent=2)+'\n')
report=[];board=Image.new('RGB',(8*192,230),'#233246');draw=ImageDraw.Draw(board);m={x['id']:x for x in final['items']}
for i,row in enumerate([q for q in final['combinations'] if q['density']==1]):
 top,shaft=row['crown'],row['shaft'];oldc,olds=baseline[top],baseline[shaft];newc=Image.open(r/m[top]['art']['1']).convert('RGBA');news=Image.open(r/m[shaft]['art']['1']).convert('RGBA')
 old=int(((np.array(oldc)[:,:,3]>35)&(np.array(olds)[:,:,3]>35)).sum());new=int(((np.array(newc)[:,:,3]>35)&(np.array(news)[:,:,3]>35)).sum())
 report.append(dict(crown=top,shaft=shaft,oldOverlap=old,newOverlap=new,oldStatus='FAIL' if not old else 'OBSERVED',newStatus='OBSERVED' if new else 'FAIL'))
 for j,(c,s,o) in enumerate([(oldc,olds,old),(newc,news,new)]):
  p=s.copy();p.alpha_composite(c);p=p.resize((192,192),Image.Resampling.NEAREST);x=(2*i+j)*192;board.paste(p,(x,18),p);draw.text((x+7,4),('initial' if j==0 else 'corrected')+' overlap '+str(o),fill='white')
assert any(x['oldStatus']=='FAIL' for x in report) and all(x['newStatus']=='OBSERVED' for x in report)
(proof/'initial-gap-replay.json').write_text(json.dumps(report,indent=2)+'\n');board.save(proof/'initial-gap-replay.png');print(report)
