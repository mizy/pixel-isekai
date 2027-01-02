"""Read-only benchmark of the explicitly selected CC0 non-music foley library.
No fetching, synthesis, new musical content, edits to source, or runtime registrations.
"""
from pathlib import Path
import argparse,hashlib,json,subprocess,wave,time
import numpy as np
from scipy.signal import resample_poly
SR=48000
ALLOWED=['door-open-wood','door-close-wood','footstep-wood','footstep-stone','scroll-turn-paper','coin-pouch','equip-leather-buckle','cork-potion']
db=lambda x:float(20*np.log10(max(float(x),1e-12)))
sha=lambda b:hashlib.sha256(b).hexdigest()
def safe(root,p):
 f=(root/p).resolve();assert f.is_relative_to(root) and f.is_file() and not (root/p).is_symlink(),p
 return f
def wave_read(path):
 with wave.open(str(path)) as w:
  fmt=[w.getframerate(),w.getnchannels(),w.getsampwidth()*8,w.getnframes()]
  pcm=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').copy()
 return fmt,pcm
def decode(path):
 data=subprocess.check_output(['ffmpeg','-hide_banner','-loglevel','error','-i',str(path),'-vn','-ar',str(SR),'-ac','1','-f','f32le','-acodec','pcm_f32le','-'])
 return np.frombuffer(data,dtype='<f4').astype(float)
def edit(src,target):
 # Reconstruct only the user's already supplied nonmusic file conversion;
 # an independent application verifies the committed derivative sample for sample.
 maxi=np.max(np.abs(src));ids=np.flatnonzero(np.abs(src)>maxi*10**(-39/20))
 assert len(ids)>100
 lo=max(0,int(ids[0]-.025*SR));hi=min(len(src),int(ids[-1]+.065*SR+1));x=src[lo:hi].copy()
 fi=min(len(x)//4,96);fo=min(len(x)//4,288)
 x[:fi]*=np.sin(np.linspace(0,np.pi/2,fi))**2;x[-fo:]*=np.cos(np.linspace(0,np.pi/2,fo))**2
 gain=min(10**(target/20)/np.max(np.abs(x)),10**(8/20));x*=gain
 pcm=np.round(x*32767).astype('<i2');pcm[0]=pcm[-1]=0
 return pcm,lo,hi,gain
def metrics(x):
 x=np.asarray(x,dtype=float)
 peak=np.max(np.abs(x));rms=np.sqrt(np.mean(x*x))
 win=np.array([np.sqrt(np.mean(i*i)) for i in np.array_split(x,max(1,round(len(x)/960)))])
 active=win[win>=win.max()*10**(-20/20)]
 ar=np.sqrt(np.mean(active*active));nz=np.flatnonzero(np.abs(x)>max(peak*10**(-39/20),1e-4))
 return dict(peakDbFS=db(peak),estimated4xTruePeakDbFS=db(np.max(np.abs(resample_poly(x,4,1)))),rmsDbFS=db(rms),activeRmsDbFS=db(ar),activeWindowCount=int(len(active)),windows=int(len(win)),dcDbFS=db(abs(x.mean())),clippedSamples=int(np.sum(np.abs(x)>=32767/32768)),firstSample=float(x[0]),lastSample=float(x[-1]),onsetMs=float(nz[0]/SR*1000) if len(nz) else None,tailMs=float((len(x)-1-nz[-1])/SR*1000) if len(nz) else None)
def checks(m):
 return dict(audible=m['rmsDbFS']>-44 and m['onsetMs'] is not None,headroom=m['peakDbFS']<-3 and m['estimated4xTruePeakDbFS']<-2.9 and m['clippedSamples']==0,dc=m['dcDbFS']<-40,endpoint=m['firstSample']==m['lastSample']==0)
def same_shape(a,b):
 if len(a)!=len(b) or not np.any(a) or not np.any(b):return False
 a=a.astype(float);b=b.astype(float)
 return abs(float(np.dot(a,b)/(np.linalg.norm(a)*np.linalg.norm(b))))>=.99999
def gain_candidates(rows,pcm):
 levels=np.array([r['metrics']['activeRmsDbFS'] for r in rows]);peaks=np.array([r['metrics']['estimated4xTruePeakDbFS'] for r in rows])
 spread=float(np.ptp(levels))
 if spread<=6:return dict(status='OBSERVED',beforeSpreadDb=spread,afterSpreadDb=spread,recommended=[],reason='Preserve existing natural dynamics within 6 dB candidate spread.')
 # Only suggest fixed variant gains, no compression/pitch/timing alteration;
 # choose feasible group target with 3 dB estimated true-peak headroom.
 target=float(min(np.median(levels),np.min(levels+np.minimum(6,-3.1-peaks))))
 gs=np.clip(target-levels,-9,np.minimum(6,-3.1-peaks))
 recommendations=[];after=[]
 for r,g in zip(rows,gs):
  q=pcm[r['id']].astype(float)/32768;v=metrics(q*10**(g/20))
  recommendations.append(dict(id=r['id'],gainDb=float(g),gainLinear=float(10**(g/20)),afterActiveRmsDbFS=v['activeRmsDbFS'],afterEstimated4xTruePeakDbFS=v['estimated4xTruePeakDbFS'],unchangedSamples=len(q)))
  after.append(v['activeRmsDbFS'])
 return dict(status='REVIEW',beforeSpreadDb=spread,afterSpreadDb=float(np.ptp(after)),targetActiveRmsDbFS=target,recommended=recommendations,reason='Original variation exceeds 6 dB. Optional playback gains preserve waveform timing; perceptual review remains necessary.')
def audit(root):
 root=Path(root).resolve()
 start=time.perf_counter();manifest=json.loads(safe(root,'asset-manifest.json').read_text());source=json.loads(safe(root,'source-receipts.json').read_text());selection=json.loads(safe(root,'selection.json').read_text());handoff=json.loads(safe(root,'audio-candidates.json').read_text())
 assert [g['id'] for g in manifest['groups']]==ALLOWED and len(selection)==len(ALLOWED)
 assert len(handoff['groups'])==8
 pcm={};rows=[];groups=[];sourceHashes=set();derivedHashes=set();fingerprints={};licenseFacts={}
 for key,entry in source.items():
  lfile=safe(root,entry['bundleLicense']);b=lfile.read_bytes();txt=b.decode('utf8');original=entry.get('bundleLicenseOriginalSha256')
  if original:
   exact=sha(b)==original;normalized=sha(b.replace(b'\n',b'\r\n'))==original
   valid=exact or normalized
   mode='original-byte-exact' if exact else 'original-exact-after-CRLF-restoration' if normalized else 'mismatch'
  else:
   valid=entry['sourcePage'] in txt and entry['author'] in txt and entry['licenseUrl'] in txt and 'CC0' in txt
   mode='previously-recorded-author-page-license-receipt'
  licenseFacts[key]={'valid':valid,'mode':mode,'localSHA256':sha(b)}
  fingerprints[entry['bundleLicense']]=sha(b)
 for sg,g,hg in zip(selection,manifest['groups'],handoff['groups']):
  assert sg['id']==g['id'] and hg['id']=='dot-cc0-'+g['id'] and hg['kind']=='once' and len(g['variants'])==len(sg['variants'])==len(hg['variants'])
  groupRows=[]
  for sv,v,hv in zip(sg['variants'],g['variants'],hg['variants']):
   sourceFile=safe(root,v['sourceFile']);wavFile=safe(root,v['path']);s=source[v['sourceKey']];lic=safe(root,s['bundleLicense'])
   for path in [sourceFile,wavFile,lic]:fingerprints[str(path.relative_to(root))]=sha(path.read_bytes())
   provenance=all([v['id']==sv['id'],v['sourceFile']==sv['sourceFile'],v['sourceSha256']==sv['sourceSha256']==fingerprints[v['sourceFile']],v['sha256']==fingerprints[v['path']]==hv['sha256'],v['path']==hv['sourceFile'],v['license']==hv['license']==s['license']=='CC0-1.0',v['licenseUrl']==s['licenseUrl']=='https://creativecommons.org/publicdomain/zero/1.0/',v['author']==hv['author']==s['author'],v['sourcePage']==hv['sourcePage']==s['sourcePage'],s['pageLicenseBadge']=='CC0',licenseFacts[v['sourceKey']]['valid'],len(s['archiveSha256'])==len(s['pageSha256'])==64])
   fmt,x=wave_read(wavFile);pcm[v['id']]=x
   formatOk=fmt==[SR,1,16,v['frames']] and len(x)>2500
   d=decode(sourceFile);reference,lo,hi,gain=edit(d,sg['targetPeakDbFS'])
   exact=len(reference)==len(x) and np.array_equal(reference,x)
   metadata=all([round(len(d)/SR*1000)==v['sourceDurationMs'],round(lo/SR*1000)==v['trimFromMs'],round(hi/SR*1000)==v['trimToMs'],round(len(x)/SR*1000)==v['durationMs'],round(db(gain),2)==v['gainDb']])
   m=metrics(x/32768);check=checks(m)
   duplication=v['sourceSha256'] in sourceHashes or v['sha256'] in derivedHashes or any(same_shape(x,y) for k,y in pcm.items() if k!=v['id'])
   sourceHashes.add(v['sourceSha256']);derivedHashes.add(v['sha256'])
   fields=dict(provenance=provenance,format=formatOk,editExact=bool(exact and metadata),integrity=all(check.values()),diversity=not duplication)
   score=sum(n for k,n in [('provenance',25),('format',20),('editExact',25),('integrity',20),('diversity',10)] if fields[k])
   row=dict(id=v['id'],group=g['id'],sourceSha256=v['sourceSha256'],sha256=v['sha256'],structuralScore=score,status='OBSERVED' if all(fields.values()) else 'FAIL',fields=fields,metrics=m,signalChecks=check,sourceFrames=len(d),frames=len(x),removedStart=lo,removedEnd=len(d)-hi,renderExact=bool(exact))
   groupRows.append(row);rows.append(row)
  levels=gain_candidates(groupRows,pcm);groups.append(dict(id=g['id'],count=len(groupRows),structuralScore=min(r['structuralScore'] for r in groupRows),structureStatus='OBSERVED' if all(r['status']=='OBSERVED' for r in groupRows) else 'FAIL',**levels))
 assert len(rows)==27
 # Real source-derived negative controls, never written as playable assets.
 base=pcm[rows[0]['id']];silence=np.zeros_like(base);clip=np.round(np.clip(base.astype(float)*10,-32768,32767)).astype('<i2');shifted=base.copy();shifted[0]=400;shifted[-1]=400
 control=dict(silentRejected=not checks(metrics(silence/32768))['audible'],clippedRejected=not checks(metrics(clip/32768))['headroom'],discontinuousEndpointRejected=not checks(metrics(shifted/32768))['endpoint'],gainOnlyDuplicateDetected=same_shape(base,np.round(base*.5).astype('<i2')),independentSourceDistinct=not same_shape(base,pcm[rows[1]['id']]),trimmedSampleMismatch=not np.array_equal(base[:-480],base))
 assert all(control.values())
 for artifact in ['asset-manifest.json','source-receipts.json','selection.json','audio-candidates.json']:fingerprints[artifact]=sha(safe(root,artifact).read_bytes())
 assert all(sha(safe(root,f).read_bytes())==h for f,h in fingerprints.items())
 return dict(schema='foley-library-structural-v1',scope='Only explicitly selected existing authorized CC0 nonmusic foley. Per-file structural candidate score, group gain consistency review separately; not aesthetic approval or formal runtime registration.',groups=groups,rows=rows,count=len(rows),observed=sum(r['status']=='OBSERVED' for r in rows),sourceAuthors=len(source),licenseFacts=licenseFacts,negativeControls=control,immutableInputSha256=fingerprints,measuredMs=(time.perf_counter()-start)*1000)
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('root');parser.add_argument('output')
 args=parser.parse_args();root=Path(args.root).resolve();out=Path(args.output).resolve()
 assert not out.exists(),'fresh output required'
 report=audit(root);out.write_text(json.dumps(report,indent=2)+'\n')
 print([(g['id'],round(g['beforeSpreadDb'],2),round(g['afterSpreadDb'],2),g['status']) for g in report['groups']]);print(report['observed'],report['measuredMs'])
 if report['observed']!=report['count']:raise SystemExit(1)
