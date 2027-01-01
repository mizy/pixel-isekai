"""Controlled replay of the two checked scene prop batches; never count as new art.
Run from repo root with Pillow/NumPy/SciPy and a running independent Studio.
Uses same final pack scripts, real native Scene Kit and the original browser tests.
"""
import argparse, hashlib, json, os, re, shutil, statistics, subprocess, sys, time
from pathlib import Path
BATCHES=('dot-craft-furnishings-v2','dot-village-supply-v2')
ROOT=Path.cwd().resolve()
BASE=ROOT/'.verify/scene-replay'
BENCH=ROOT/'.agents/skills/pixel-benchmark/scripts'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def snapshot(d):return {str(p.relative_to(d)):sha(p) for p in sorted(d.rglob('*')) if p.is_file()}
def timed(args, logfile, env=None):
    t=time.perf_counter()
    z=subprocess.run(args,cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    elapsed=(time.perf_counter()-t)*1000
    logfile.write_bytes(z.stdout)
    if z.returncode:raise RuntimeError(f'command failed: {logfile.name}')
    return elapsed
def same(before,after,msg):
    if before!=after:raise AssertionError(msg)
def execute(name,sample,root,origin):
    original=ROOT/'art-source/scene-kit-v1'/name
    new=root/sample/name;new.mkdir(parents=True)
    before=snapshot(original)
    # Preserve identical source directory name so the actual pack manifest is identical.
    for d in ['preview','shadows']: (new/d).mkdir()
    shutil.copytree(original/'source',new/'source')
    shutil.copyfile(original/'pack.py',new/'pack.py')
    methods={}
    methods['packMs']=timed([sys.executable,str(new/'pack.py')],new/'pack.log')
    generated=[p for p in new.rglob('*') if p.is_file() and (p.suffix=='.png' or p.name in ('asset-manifest.json','kit.json'))]
    assert len(generated)>15
    for p in generated:
        rel=p.relative_to(new)
        same(sha(p),sha(original/rel),'packed source bytes changed '+str(rel))
    if (original/'check-source-alpha.py').exists():
        shutil.copyfile(original/'check-source-alpha.py',new/'check-source-alpha.py')
        methods['sourceDiagnosticMs']=timed([sys.executable,str(new/'check-source-alpha.py')],new/'source-alpha.log')
        same(sha(new/'preview/source-alpha-review.json'),sha(original/'preview/source-alpha-review.json'),'raw diagnostic changed')
    # Fresh native render plus static audit and real historical controls. No persisted render reused.
    label=root.name+'-'+sample+'-'+('craft' if name==BATCHES[0] else 'village')
    methods['nativeGateProcessMs']=timed(['node',str(BENCH/'atom-scene-production.mjs'),label,'--batch='+name],new/'gate.log')
    gate=json.loads((ROOT/'.verify/scene-production'/label/'report.json').read_text())
    assert gate['gate']['count']==4 and gate['gate']['shadowSamples']==8 and gate['gate']['nativeLayouts']==4
    actual=gate['batches'][0]
    methods['staticAuditMs']=actual['staticMs'];methods['freshNativeMs']=actual['nativeMs']
    env={**os.environ,'DOT_EVIDENCE_DIR':str(new/'preview'),'DOT_WORKBENCH_ORIGIN':origin}
    methods['browserMs']=timed(['node',str(original/'check-browser.mjs')],new/'browser.log',env)
    browser=json.loads((new/'preview/browser-review.json').read_text());old=json.loads((original/'preview/browser-review.json').read_text())
    same(browser,old,'browser scope/results changed')
    same(snapshot(original),before,'historical source or receipt mutated')
    total=methods['packMs']+methods.get('sourceDiagnosticMs',0)+methods['nativeGateProcessMs']+methods['browserMs']
    return {'batch':name,'sample':sample,'timings':methods,'programStageTotalMs':total,
            'packedFileCount':len(generated),'sourceAndHistoricEvidenceUnchanged':True,
            'negativeStatuses':[r['result']['status'] for r in actual['negatives']],
            'gate':gate['gate']['status'],'nativeLayouts':gate['gate']['nativeLayouts'],'browserWidths':[b['width'] for b in browser]}
def main():
    p=argparse.ArgumentParser();p.add_argument('run');p.add_argument('--origin',default='http://127.0.0.1:5297');p.add_argument('--repeats',default=3,type=int);args=p.parse_args()
    assert re.fullmatch(r'[a-zA-Z0-9_-]{1,32}',args.run) and 1<=args.repeats<=5
    BASE.mkdir(parents=True,exist_ok=True);assert BASE.resolve()==BASE
    root=BASE/args.run;root.mkdir()
    rows=[]
    for n in range(args.repeats+1):
        for name in (BATCHES if n%2==0 else reversed(BATCHES)):
            row=execute(name,'warmup' if n==0 else f'r{n}',root,args.origin);rows.append(row)
            print(row['batch'],row['sample'],round(row['programStageTotalMs']),flush=True)
    stats={}
    for batch in BATCHES:
        sample=[r for r in rows if r['batch']==batch and r['sample']!='warmup'];keys=sample[0]['timings']
        st={k:[r['timings'][k] for r in sample] for k in keys};st['programStageTotalMs']=[r['programStageTotalMs'] for r in sample]
        stats[batch]={k:{'medianMs':statistics.median(v),'minMs':min(v),'maxMs':max(v)} for k,v in st.items()}
    out={'schema':'scene-replay-timing-v1','scope':'historical final recipe machine replay; warmup excluded; not source generation, operator wait/rework, whole-line speedup, new production or formal acceptance. Gate uses fresh native build in memory; browser uses exact previously published render pixels.','newOriginals':0,'rows':rows,'stats':stats}
    (root/'report.json').write_text(json.dumps(out,indent=2)+'\n')
if __name__=='__main__':main()
