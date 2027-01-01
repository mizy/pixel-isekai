"""Original procedural foley for Pixel Isekai, not a music generator.
All signals synthesized from seeded noise, contact impulses and modal resonances.
No third-party recordings, datasets, melodies or sampled instruments."""
from pathlib import Path
import numpy as np
from scipy import signal
import wave,json,hashlib
r=Path(__file__).parent;SR=48000
def time(d):return np.arange(round(d*SR))/SR
def fade(q,a=.002,b=.015):
 q=np.array(q,float,copy=True); an=min(len(q)//2,round(a*SR));bn=min(len(q)//2,round(b*SR));
 if an:q[:an]*=np.sin(np.linspace(0,np.pi/2,an))**2
 if bn:q[-bn:]*=np.cos(np.linspace(0,np.pi/2,bn))**2
 return q
def noise(d,lo,hi,rng):
 n=rng.standard_normal(len(time(d)));sos=signal.butter(2,[lo,hi],btype='bandpass',fs=SR,output='sos')
 q=signal.sosfilt(sos,n);return q/(np.sqrt(np.mean(q*q))+1e-12)
def modal(d,modes,rng,attack=.001):
 t=time(d);out=np.zeros_like(t)
 for f,a,tau in modes:
  drift=rng.uniform(-.008,.008)*f;osc=np.sin(2*np.pi*(f*t+drift*t*t/(2*d))+rng.uniform(-.2,.2))
  out+=a*osc*np.exp(-t/tau)
 return fade(out,attack,.02)
def burst(d,lo,hi,rng,decay=.055,attack=.002):
 t=time(d);return fade(noise(d,lo,hi,rng)*np.exp(-t/decay),attack,min(.02,d/4))
def swell(d,lo,hi,rng,shape=.8):
 t=time(d);return noise(d,lo,hi,rng)*np.sin(np.pi*t/d)**shape
def put(dst,src,at,gain=1):
 p=round(at*SR);n=min(len(src),len(dst)-p)
 if n>0:dst[p:p+n]+=src[:n]*gain
def early(q,mix=.065):
 # Small wooden room early reflections, no long synthetic reverb tail.
 dst=q.copy()
 for dt,coef in [(0.018,.7),(0.032,-.36),(0.057,.30),(0.083,.16)]:
  n=round(dt*SR);dst[n:]+=q[:-n]*coef*mix
 return dst
def wood_hit(d,rng,hard=1.0):
 t=time(d);low=modal(d,[(104,.62,.028),(183,.31,.024),(347,.24,.036),(598,.16,.023),(982,.07,.015),(1543,.04,.009)],rng)
 return low+burst(d,260,3000,rng,.013)*(.16*hard)+burst(d,2200,5100,rng,.005)*(.05*hard)
def metal_tick(d,rng,amp=1,shift=1):
 modes=[(960,.23,.021),(1507,.27,.071),(2446,.22,.055),(3273,.12,.041),(4188,.09,.026),(5681,.05,.018)]
 return (modal(d,[(f*shift,a,tau) for f,a,tau in modes],rng,.0006)+burst(d,1700,7700,rng,.011)*.14)*amp
def creak(d,rng,rate=1):
 t=time(d);profile=np.sin(np.pi*t/d)**.9
 f=310+45*np.sin(2*np.pi*(1.8*rate)*t+.4)+22*np.sin(2*np.pi*5.1*t)
 phase=np.cumsum(f)/SR;rough=np.sin(2*np.pi*phase)+.18*np.sin(2*np.pi*2.071*phase)+.09*np.sin(2*np.pi*3.21*phase)
 grit=noise(d,370,2300,rng)*(.5+.5*np.sin(2*np.pi*11.7*t+.5)**2)
 return fade((.13*rough+.13*grit)*profile,.015,.035)
def door_open(rng):
 q=np.zeros(len(time(.94)));put(q,metal_tick(.18,rng,.55,1.03),.035);put(q,wood_hit(.18,rng,.6),.085,.35)
 put(q,creak(.48,rng,.8),.14,.9);put(q,swell(.23,240,1100,rng),.36,.025);put(q,wood_hit(.19,rng,.6),.62,.18)
 return early(q)
def door_close(rng):
 q=np.zeros(len(time(.66)));put(q,creak(.20,rng,1.1),.00,.48);put(q,wood_hit(.28,rng,1.1),.185,1.0)
 put(q,metal_tick(.20,rng,.65,.85),.220);put(q,wood_hit(.14,rng,.65),.255,.24);put(q,burst(.12,130,950,rng,.04),.19,.12)
 return early(q)
def foot_wood(rng):
 q=np.zeros(len(time(.40)));put(q,wood_hit(.23,rng,.78),.015,.70);put(q,burst(.13,180,1750,rng,.028),.017,.13)
 put(q,wood_hit(.19,rng,.5),.095,.32);put(q,burst(.10,800,2600,rng,.015),.10,.07)
 return early(q,.042)
def foot_stone(rng):
 q=np.zeros(len(time(.39)));put(q,modal(.20,[(112,.25,.026),(240,.16,.025),(741,.22,.047),(1298,.12,.035),(2036,.08,.02)],rng),.014,.7)
 put(q,burst(.16,720,5200,rng,.018),.016,.23);put(q,burst(.08,1700,7700,rng,.008),.019,.10)
 put(q,burst(.12,430,2200,rng,.020),.084,.16);put(q,modal(.14,[(286,.23,.029),(1005,.12,.024)],rng),.087,.24)
 return early(q,.035)
def scroll_page(rng):
 q=np.zeros(len(time(.68)));put(q,swell(.22,850,7200,rng,.65),.015,.105);put(q,swell(.30,390,4200,rng,.8),.105,.12)
 for t,amp in [(.035,.03),(.094,.07),(.147,.05),(.231,.06),(.303,.08),(.352,.035)]:put(q,burst(.045,1700,9000,rng,.009),t,amp)
 put(q,burst(.17,150,1200,rng,.03),.36,.055);return early(q,.025)
def coin_pouch(rng):
 q=np.zeros(len(time(.86)));put(q,swell(.33,550,3900,rng,.7),.022,.042)
 # Non-tonal clustered metal impacts, irregular intervals and inharmonic mode ratios.
 for t,a,f in [(.065,.72,.96),(.117,.34,1.11),(.176,.57,.83),(.211,.49,1.19),(.278,.25,1.04),(.349,.17,.92)]:
  put(q,metal_tick(.32,rng,a,f),t)
 put(q,burst(.14,280,1900,rng,.03),.294,.065);return early(q,.032)
def equip_buckle(rng):
 q=np.zeros(len(time(.78)));put(q,swell(.28,260,3100,rng,.7),.015,.12);put(q,creak(.21,rng,1.2),.065,.45)
 put(q,burst(.16,900,5100,rng,.035),.195,.07)
 put(q,metal_tick(.26,rng,.53,.88),.307);put(q,metal_tick(.21,rng,.31,1.14),.381)
 put(q,burst(.18,220,2600,rng,.047),.40,.10);return early(q,.025)
def cork_pop(rng):
 q=np.zeros(len(time(.80)));put(q,swell(.18,450,4300,rng,.7),.03,.045)
 t=time(.16);f=240*np.exp(-t/.036)+95;pop=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.026)
 put(q,fade(pop,.002,.02),.18,.53);put(q,burst(.115,360,5100,rng,.016),.186,.19)
 put(q,modal(.30,[(823,.18,.074),(1486,.13,.095),(2741,.08,.055)],rng),.202,.34)
 for t0,pitch,amp in [(.282,268,.12),(.361,184,.09),(.433,139,.045)]:
  tt=time(.11);freq=pitch+140*np.sin(np.pi*tt/.11);g=np.sin(2*np.pi*np.cumsum(freq)/SR)*np.sin(np.pi*tt/.11)**2;put(q,g,t0,amp)
 return early(q,.03)
specs=[
 ('door-open-wood','木门开启','scene','door-open',door_open,1206,-7.5,'门闩金属点击、门轴摩擦和木体余响'),
 ('door-close-wood','木门合拢','scene','door-close',door_close,1211,-6.0,'门板短闷响、门闩落锁；无长混响'),
 ('footstep-wood','木地板脚步','scene','footstep-wood',foot_wood,1223,-11.0,'鞋跟落木、脚掌轻触，温暖低中频'),
 ('footstep-stone','石板路脚步','scene','footstep-stone',foot_stone,1228,-10.5,'石质清脆碰撞与少量砂粒摩擦'),
 ('scroll-turn-paper','纸页翻动','interaction','scroll',scroll_page,1242,-9.5,'干纸卷张力、褶皱与落页'),
 ('coin-pouch','金币收纳','interaction','coin',coin_pouch,1254,-7.0,'布袋摩擦与多枚不等时金属碰撞'),
 ('equip-leather-buckle','皮革装备扣合','equipment','equip',equip_buckle,1269,-8.0,'皮革束紧、扣件两次金属咔嗒'),
 ('cork-potion','药瓶拔塞','interaction','potion',cork_pop,1281,-7.5,'拔塞闷弹、玻璃颤动和短小液体气泡')]
out=[]
for ident,title,group,event,fn,seed,pk,desc in specs:
 rng=np.random.default_rng(seed);q=fn(rng);q=signal.sosfilt(signal.butter(2,40,btype='highpass',fs=SR,output='sos'),q);q=signal.sosfilt(signal.butter(3,10500,btype='lowpass',fs=SR,output='sos'),q)
 q=fade(q,.002,.025);q-=np.mean(q);q=fade(q,.002,.02)
 # 48 kHz dry mono; stable relative mix headroom. No loudness-maximizing clamp.
 q*=10**(pk/20)/max(np.max(np.abs(q)),1e-10);q[0]=q[-1]=0
 data=np.round(q*32767).astype('<i2');file=r/'wav'/f'{ident}.wav'
 with wave.open(str(file),'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR);w.writeframes(data.tobytes())
 peak=20*np.log10(np.max(np.abs(data.astype(float)/32768)));rms=20*np.log10(np.sqrt(np.mean((data.astype(float)/32768)**2)))
 assert peak<-3 and rms>-40 and data[0]==data[-1]==0
 active=np.where(np.abs(q)>.003)[0];assert len(active)>100
 freq,psd=signal.welch(q,fs=SR,nperseg=2048);centroid=float(np.sum(freq*psd)/np.sum(psd))
 waves=[]
 for a in np.array_split(data.astype(float)/32768,128):waves.append([float(a.min()),float(a.max())])
 out.append(dict(id=ident,title=title,group=group,eventSuggestion=event,description=desc,path=f'wav/{ident}.wav',sampleRate=SR,channels=1,bits=16,frames=len(data),durationMs=round(len(data)/SR*1000),peakDbFS=round(float(peak),2),rmsDbFS=round(float(rms),2),activeMs=[round(active[0]/SR*1000),round(active[-1]/SR*1000)],spectralCentroidHz=round(centroid),sha256=hashlib.sha256(file.read_bytes()).hexdigest(),seed=seed,previewWave=waves,recommendedGain=.80,kind='once',registration='candidate-only; no runtime integration'))
(r/'asset-manifest.json').write_text(json.dumps(dict(scope='8 original standalone game audio cues, no BGM, no existing music; candidate only',author='Original deterministic procedural foley',items=out),ensure_ascii=False,indent=2)+'\n')
print([(x['title'],x['durationMs'],x['peakDbFS'],x['rmsDbFS'],x['spectralCentroidHz']) for x in out])
