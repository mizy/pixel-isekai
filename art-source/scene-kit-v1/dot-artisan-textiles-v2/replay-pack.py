"""Two same-source isolated machine-only pack replays, preserving historical evidence."""
import hashlib,json,shutil,subprocess,sys,tempfile,time
from pathlib import Path
r=Path(__file__).resolve().parent
def hash(p):return hashlib.sha256(p.read_bytes()).hexdigest()
expected={p.relative_to(r).as_posix():hash(p) for p in sorted([*r.glob('*.png'),*r.glob('shadows/*.png'),r/'kit.json',r/'asset-manifest.json',r/'preview/source-alpha-review.json',r/'preview/source-preservation.json',r/'preview/atlas-grid.json',r/'preview/reflow-source.json',r/'source/artisan-textiles.png',r/'source/artisan-textiles-original.png'])}
runs=[]
for n in range(2):
 with tempfile.TemporaryDirectory(prefix='ecology-atom-replay-') as d:
  copy=Path(d)/r.name;copy.mkdir();(copy/'preview').mkdir();(copy/'shadows').mkdir();shutil.copytree(r/'source',copy/'source')
  for f in ['pack.py','check-source-alpha.py','grid_preflight.py','reflow_source.py']:shutil.copy2(r/f,copy/f)
  start=time.perf_counter();subprocess.run([sys.executable,str(copy/'reflow_source.py')],check=True);reflow=time.perf_counter()-start
  start=time.perf_counter();subprocess.run([sys.executable,str(copy/'pack.py')],check=True);pack=time.perf_counter()-start
  start=time.perf_counter();subprocess.run([sys.executable,str(copy/'check-source-alpha.py')],check=True);alpha=time.perf_counter()-start
  diff=[f for f,h in expected.items() if hash(copy/f)!=h];assert not diff,diff
  runs.append(dict(packSeconds=pack,alphaSeconds=alpha,reflowSeconds=reflow,totalSeconds=reflow+pack+alpha,fileCount=len(expected),allOriginalPackedBytesEqual=True))
assert all(hash(r/f)==h for f,h in expected.items())
(r/'preview/pack-replay.json').write_text(json.dumps(dict(scope='same genuine existing original atlas, 4 independent props and dual-density shadow outputs, no image generation or human review',hashes=expected,runs=runs),indent=2)+'\n')
print(runs)
