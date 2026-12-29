"""Final original asset inventory. Run in Dot checkout after 185–192.
Checks source/runtime hashes; distinguishes previous 3 outdoor assets and
new materials; exact delivery receipts and blocked rooms are recorded separately.
"""
import json,hashlib,subprocess
from pathlib import Path
root=Path.cwd()
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_text())
envroot=root/'public/assets/ai/env';env=read(envroot/'env.json')
all_env={}
for k,v in env['buildings'].items():all_env.setdefault(v['file'],[]).append('buildings/'+k)
for k,vs in env['props'].items():
 for v in vs:all_env.setdefault(v['file'],[]).append('props/'+k)
roomroot=root/'public/assets/ai/interiors'
all_room={}
for p in roomroot.glob('*/room-art.json'):
 for v in read(p)['assets']:all_room.setdefault(v['id'],[]).append((p.parent,v))
groups=['town-life-v1','town-residences-v1','guild-life-v1','workshop-tower-life-v1','farm-road-life-v1','lake-life-v1','river-life-v1','forest-life-v1','bandit-life-v1','ruin-life-v1','dungeon-life-v1','valley-life-v1']
records=[]
for group in groups:
 src=root/'art-source'/group/'baked';room=(group in ['guild-life-v1','workshop-tower-life-v1'])
 mp=src/('interior-art.json' if room else 'manifest.json');m=read(mp)
 assert len(m['assets'])==(6 if group=='town-residences-v1' else 9),(group,'count')
 if m.get('originalSha256'):assert sha(src.parent/'original-atlas.png')==m['originalSha256'],group
 commit=subprocess.check_output(['git','log','-1','--format=%H','--',str(mp.relative_to(root))],text=True).strip()
 assert commit,group
 rows=[]
 for a in m['assets']:
  png=src/a.get('file',a['id']+'.png');assert sha(png)==a['sourceSha256'],png
  if room:
   refs=all_room[a['id']];assert len(refs)==1,(a['id'],refs)
   folder,ref=refs[0];runtime=folder/ref['file'];assert ref['sourceSha256']==a['sourceSha256'];assert sha(runtime)==ref['sha256'];binding=folder.name+'/'+a['id']
  else:
   path=group[:-3]+'/'+a['id']+'.webp';refs=all_env[path];assert len(refs)==1,(path,refs)
   runtime=envroot/path;assert sha(runtime)==a['runtimeSha256'];assert runtime.stat().st_size==a['bytes'];binding=refs[0]
  rows.append({'id':a['id'],'source':str(png.relative_to(root)),'sourceSHA256':sha(png),'runtime':str(runtime.relative_to(root)),'runtimeSHA256':sha(runtime),'runtimeBytes':runtime.stat().st_size,'binding':binding})
 records.append({'group':group,'assetCommit':commit,'count':len(rows),'runtimeBytes':sum(v['runtimeBytes'] for v in rows),'items':rows})
flat=[v for g in records for v in g['items']]
assert len(flat)==105 and len({v['runtime'] for v in flat})==105
out=Path(__import__('sys').argv[1]);out.parent.mkdir(parents=True,exist_ok=True)
out.write_text(json.dumps({'count':len(flat),'runtimeBytes':sum(v['runtimeBytes'] for v in flat),'newOriginalGroups':records,'separateExistingAssets':{'outdoor081-088':3,'note':'three previously prepared original outdoor images integrated in prior batch, not included in the new 105'},'notCounted':'previous 93 interior sources, reuse, previews/candidates, animation-only changes'},ensure_ascii=False,indent=2)+'\n')
print('PASS 105 new original assets exact source hash/runtime hash + unique live binding references')
