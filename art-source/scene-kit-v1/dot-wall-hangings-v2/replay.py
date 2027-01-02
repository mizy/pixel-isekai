"""Repeat identical source-to-native candidate gate without using cached scores."""
from pathlib import Path
from subprocess import run
from time import perf_counter
import sys,json,hashlib
r=Path(__file__).resolve().parent
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def step(cmd,out=None):
 t=perf_counter();p=run(cmd,check=True,capture_output=True,text=True)
 if out:out.write_text(p.stdout)
 return round(perf_counter()-t,4)
runs=[]
for _ in range(2):
 start=perf_counter();pack=step([sys.executable,str(r/'pack.py')])
 build=step(['node','tools/scenes/build.mjs',str(r/'kit.json')],r/'build-receipt.json')
 qa=step(['node',str(r/'check.mjs')])
 report=json.loads((r/'preview/prop-quality.json').read_text());report.pop('measuredMs')
 assert report['observed']==4 and len(report['layouts'])==8
 runs.append(dict(packSeconds=pack,nativeBuildSeconds=build,qualitySeconds=qa,totalSeconds=round(perf_counter()-start,4),sourceSha=sha(r/'source/wall-hangings.png'),nativeBatch=report['batch'],semanticSha=hashlib.sha256(json.dumps(report,sort_keys=True).encode()).hexdigest(),pngHashes={p.relative_to(r).as_posix():sha(p) for p in sorted([*r.glob('*-?x.png'),*r.glob('shadows/*.png'),*r.glob('preview/dot-wh-*.png')])}))
assert all(runs[0][k]==runs[1][k] for k in ['sourceSha','nativeBatch','semanticSha','pngHashes'])
(r/'preview/replay.json').write_text(json.dumps(dict(scope='Identical already-authored source, 4 original wall hangings, 4 independent wall shadows, 16 native layouts, 20 real negative cases; excludes image generation and human repair',runs=runs),indent=2)+'\n')
print([(x['packSeconds'],x['nativeBuildSeconds'],x['qualitySeconds'],x['totalSeconds']) for x in runs])
