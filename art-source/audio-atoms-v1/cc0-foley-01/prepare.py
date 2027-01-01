"""Decode and standardize original CC0 foley samples; trim quiet margins only.
No synthetic tones, synthesis, layering or new sound content."""
from pathlib import Path
import subprocess,json,wave,hashlib,numpy as np
r=Path(__file__).parent;groups=json.loads((r/'selection.json').read_text());receipts=json.loads((r/'source-receipts.json').read_text());SR=48000
out=[]
def sha(b):return hashlib.sha256(b).hexdigest()
for g in groups:
 variants=[]
 for v in g['variants']:
  src=r/v['sourceFile'];assert sha(src.read_bytes())==v['sourceSha256']
  probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','a:0','-show_entries','stream=codec_name,sample_rate,channels,bits_per_sample','-of','json',str(src)]))['streams'][0]
  blob=subprocess.check_output(['ffmpeg','-hide_banner','-loglevel','error','-i',str(src),'-vn','-ar','48000','-ac','1','-f','f32le','-acodec','pcm_f32le','-'])
  q=np.frombuffer(blob,dtype='<f4').astype(np.float64);n=len(q);peak0=np.max(np.abs(q));assert n>1000 and peak0>0.001
  # Only boundaries below -39 dB of actual peak may be removed; retain 25 ms pre-roll
  # and 65 ms tail. No internal cuts, no pitch/time stretching.
  ids=np.where(np.abs(q)>peak0*10**(-39/20))[0];assert len(ids)>100
  lo=max(0,int(ids[0]-.025*SR));hi=min(n,int(ids[-1]+.065*SR+1));q=q[lo:hi].copy()
  # 2ms/6ms fades suppress edit discontinuity, never crop the audible attack/tail.
  a=min(len(q)//4,96);b=min(len(q)//4,288)
  q[:a]*=np.sin(np.linspace(0,np.pi/2,a))**2;q[-b:]*=np.cos(np.linspace(0,np.pi/2,b))**2
  peak=np.max(np.abs(q));gain=min(10**(g['targetPeakDbFS']/20)/peak,10**(8/20))
  q*=gain;data=np.round(q*32767).astype('<i2');data[0]=data[-1]=0
  f=r/'wav'/f'{v["id"]}.wav'
  with wave.open(str(f),'wb')as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR);w.writeframes(data.tobytes())
  d=data.astype(float)/32768;pk=20*np.log10(np.max(np.abs(d)));rms=20*np.log10(np.sqrt(np.mean(d*d)));assert pk<-3 and rms>-44, (v['id'],pk,rms)
  assert len(data)>2500
  waves=[[float(x.min()),float(x.max())]for x in np.array_split(d,128)]
  receipt=receipts[v['sourceKey']]
  item=dict(**v,path=str(f.relative_to(r)),sha256=sha(f.read_bytes()),author=receipt['author'],sourcePage=receipt['sourcePage'],license=receipt['license'],licenseUrl=receipt['licenseUrl'],sourceFormat=probe,sourceDurationMs=round(n/SR*1000),trimFromMs=round(lo/SR*1000),trimToMs=round(hi/SR*1000),gainDb=round(20*np.log10(gain),2),durationMs=round(len(data)/SR*1000),sampleRate=SR,bits=16,channels=1,frames=len(data),peakDbFS=round(pk,2),rmsDbFS=round(rms,2),previewWave=waves,kind='once')
  variants.append(item)
  print(v['id'],v['sourceKey'],item['durationMs'],item['peakDbFS'],item['rmsDbFS'])
 out.append(dict(id=g['id'],title=g['title'],group=g['group'],eventSuggestion=g['eventSuggestion'],variants=variants))
assert len({x['sha256']for g in out for x in g['variants']})==sum(len(g['variants'])for g in out)
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='8 replacement events, 27 CC0 source variations; no synthesis, no music; pending user sound quality review',groups=out),ensure_ascii=False,indent=2)+'\n')
