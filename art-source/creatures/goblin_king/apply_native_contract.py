"""Bind original authored clips to the published 22e205e0 boss contract."""
from pathlib import Path
import json,hashlib
root=Path(__file__).parent;source=root/'source'
d=json.loads((source/'creature-candidate-v1.json').read_text())
aliases={'slam_attack': 'slam', 'charge_attack': 'charge', 'volley_attack': 'volley_release', 'melee_attack': 'attack', 'recovery': 'hammer_recover'}
clips={c['id']:c for c in d['clips']}
for name,original in aliases.items():
 assert name not in clips and original in clips
 d['clips'].append({**clips[original],'id':name})
out=root/'creature.json';out.write_text(json.dumps(d,indent=2)+'\n')
prov=json.loads((source/'part-provenance-candidate-v1.json').read_text())
prov['nativeClipAliases']=aliases
prov['sha256']['creature.json']=hashlib.sha256(out.read_bytes()).hexdigest()
prov['sha256']['source/creature-candidate-v1.json']=hashlib.sha256((source/'creature-candidate-v1.json').read_bytes()).hexdigest()
(source/'part-provenance.json').write_text(json.dumps(prov,indent=2)+'\n')
