"""Replay derived water texture and project bytes twice in an isolated sibling directory."""
from pathlib import Path
import tempfile,shutil,subprocess,sys,time,json,hashlib
r=Path(__file__).resolve().parent
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
files=[*r.glob('projects/**/textures/*.png'),*r.glob('projects/**/project.json'),*r.glob('source/*.png'),r/'manifest.json',r/'studio.json']
hashes={str(p.relative_to(r)):sha(p) for p in sorted(files)}
runs=[]
for i in range(2):
 with tempfile.TemporaryDirectory(prefix='.trough-replay-',dir=r.parent) as dst:
  d=Path(dst);(d/'source').mkdir();(d/'projects').mkdir();(d/'preview').mkdir()
  for q in ('pack.py','build.mjs'):shutil.copy2(r/q,d/q)
  start=time.perf_counter();subprocess.run([sys.executable,str(d/'pack.py')],check=True);pack=time.perf_counter()-start
  start=time.perf_counter();subprocess.run(['node',str(d/'build.mjs')],check=True);build=time.perf_counter()-start
  assert all(sha(d/p)==h for p,h in hashes.items())
  runs.append(dict(packSeconds=pack,buildSeconds=build,totalSeconds=pack+build,fileCount=len(hashes),allBytesExact=True))
assert all(sha(r/p)==h for p,h in hashes.items())
(r/'preview/replay.json').write_text(json.dumps(dict(scope='two isolated source texture/proj builds, no image generation or human review',hashes=hashes,runs=runs),indent=2)+'\n');print(runs)
