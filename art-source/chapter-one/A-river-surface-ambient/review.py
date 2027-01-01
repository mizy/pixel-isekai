"""Gather actual MZ-rendered pixels, check both densities and composite two real
previously accepted SceneKit layouts without changing the grass, bank or objects."""
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np,json,hashlib,io,base64,sys,shutil
r=Path(__file__).parent;terrain=r.parents[1]/'scene-kit-v1/dot-seamless-terrain-20270101';flow=json.loads((r/'flow-report.json').read_text());m=json.loads((terrain/'asset-manifest.json').read_text());F=flow['frames'];assert F==64
paths=set();proof={};layouts={};atlases={};(r/'native').mkdir(exist_ok=True);(r/'preview').mkdir(exist_ok=True)
def im(p):return Image.open(p).convert('RGBA')
def pix(p):return np.array(im(p))
def asset(p):paths.add(p);return p
def saveimg(i,p):
 i.save(r/p);return asset(p)
def atlas(seq,name):
 n=seq[0].width;out=Image.new('RGBA',(n*8,n*8));assert len(seq)==64
 for i,v in enumerate(seq):out.paste(v,(i%8*n,i//8*n))
 out.save(r/name,lossless=True,method=3,exact=True);assert im(r/name).tobytes()==out.tobytes();paths.add(name);return dict(path=name,cell=n,cols=8,frames=64)
def difference(f,base):
 d=np.any(f!=base,axis=2);a=np.zeros_like(base);a[d]=f[d];return Image.fromarray(a)
all1=[];fullHDcheck=True
for den in [1,4]:
 base=[pix(r/f'source/{den}x/river-{i}.png') for i in range(16)];mask=[np.array(Image.open(r/f'source/{den}x/mask-{i}.png')) for i in range(16)]
 frames=[[pix(r/f'.proof/{den}x/{i}/{f:02d}.png') for i in range(16)] for f in range(F)]
 n=0;maximum=0;fixed=0
 for f in frames:
  for a in range(16):
   fixed=max(fixed,int(np.abs(f[a][mask[a]==0].astype(int)-base[a][mask[a]==0].astype(int)).max(initial=0)))
   for b in range(16):
    for bit1,bit2,v1,v2 in [(2,8,f[a][:,-1],f[b][:,0]),(4,1,f[a][-1],f[b][0])]:
     if bool(a&bit1)!=bool(b&bit2):continue
     maximum=max(maximum,int(np.abs(v1.astype(int)-v2.astype(int)).max()));n+=1
 assert n==F*256 and maximum==0 and fixed==0,(den,n,maximum,fixed)
 assert all(np.array_equal(frames[0][i],base[i]) for i in range(16))
 proof[str(den)]=dict(actualEdgePairs=n,edgeMaxDiff=maximum,fixedBankMaxDiff=fixed,allPhase0Exact=True)
 if den==1:
  all1=frames
  for i in range(16):
   seq=[difference(f[i],base[i]) for f in frames];atlases[str(i)]={'base':asset(f'source/1x/river-{i}.png'),'overlay':atlas(seq,f'native/river-{i}-overlay.webp'),'hdStill':asset(f'source/4x/river-{i}.png')}
 else:
  for i in [3,5,10,15]:
   seq=[Image.fromarray(f[i]) for f in frames];# sparse HD contact sheet without duplicating editable 4x MZ texture project.
   c=Image.new('RGBA',(192*4,192));[c.paste(seq[f],(j*192,0)) for j,f in enumerate([0,16,32,48])];atlases[str(i)]['hdPhases']=saveimg(c,f'preview/river-{i}-hd-phases.png')
  atlases['5']['hdMotion']=atlas([Image.fromarray(f[5]) for f in frames],'preview/river-5-hd-motion.webp')
# Actual native layout proof and animation composition. The prior static context
# does not overlap active tiles, so overlaying them cannot obscure props/shadow.
for k,l in m['layouts'].items():
 ground=pix(terrain/'preview'/f'kit-dot-land-{k}.png');context=pix(terrain/'preview'/f'kit-dot-land-{k}-context.png');coords=[]
 for y,row in enumerate(l['refs']):
  for x,ref in enumerate(row):
   if ref.startswith('dot-terrain-river-'):
    mask=int(ref.split('-')[-1]);assert np.array_equal(ground[y*48:(y+1)*48,x*48:(x+1)*48],all1[0][mask]);assert np.array_equal(context[y*48:(y+1)*48,x*48:(x+1)*48],all1[0][mask])
    coords.append([x,y,mask])
 n=0;maxdiff=0;changes=[];hashes=set();seq=[]
 for f in range(F):
  a=ground.copy();b=context.copy()
  for x,y,mask in coords:
   a[y*48:(y+1)*48,x*48:(x+1)*48]=all1[f][mask];b[y*48:(y+1)*48,x*48:(x+1)*48]=all1[f][mask]
  for y in range(8):
   for x in range(10):
    for dx,dy in [(1,0),(0,1)]:
     if x+dx>=10 or y+dy>=8:continue
     if dx:v1=a[y*48:(y+1)*48,(x+1)*48-1];v2=a[y*48:(y+1)*48,(x+1)*48]
     else:v1=a[(y+1)*48-1,x*48:(x+1)*48];v2=a[(y+1)*48,x*48:(x+1)*48]
     maxdiff=max(maxdiff,int(np.abs(v1.astype(int)-v2.astype(int)).max()));n+=1
  change=np.any(b!=context,axis=2);changes.append(int(change.sum()));hashes.add(hashlib.sha256(b.tobytes()).hexdigest());seq.append(Image.fromarray(b))
 assert n==142*F and maxdiff==0 and len(hashes)==F and changes[0]==0 and max(changes)>1000
 basefile=saveimg(Image.fromarray(context),f'preview/{k}-static.png')
 for f in [16,32,48]:saveimg(seq[f],f'preview/{k}-phase-{f}.png')
 layouts[k]=dict(label=l['label'],base=basefile,riverTiles=coords,edges=n,maxDiff=maxdiff,uniqueFrames=len(hashes),changedPixelsRange=[min(changes),max(changes)],staticRestores=True,contextOverlapPixels=0)
 # video uses only actual sampled MZ composite; temporary frames not tracked.
 vdir=r/'.proof/video'/k;vdir.mkdir(parents=True,exist_ok=True)
 for f,img in enumerate(seq):img.save(vdir/f'{f:02d}.png')
meta=dict(duration=flow['duration'],step=flow['step'],frames=F,atlases=atlases,layouts=layouts,proof=proof)
(r/'review-manifest.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n');(r/'geometry-report.json').write_text(json.dumps(dict(nativeMZ=proof,actualLayouts=layouts,phaseExact='static base and frame 0 same; phase transport exact loop endpoint by normalized phase; next loop repeats phase0'),ensure_ascii=False,indent=2)+'\n')
template='''<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>溪流表面 · 可选自然动效</title><style>
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#142627;color:#eaece2;font:15px/1.5 system-ui,sans-serif}main{max-width:1120px;margin:auto;padding:24px 18px}h1{font-size:clamp(26px,4vw,42px);line-height:1.2;margin:6px 0}h2{margin:7px 0}p{color:#aebfbd;margin:6px 0 12px}.eye{color:#a0e0d6;letter-spacing:.13em;font-weight:700;font-size:12px}.grid{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,.8fr);gap:12px}.panel{background:#233d3e;border:1px solid #4e7472;border-radius:13px;padding:13px;min-width:0}.row{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin:8px 0}button,select{font:inherit;background:#355455;color:#edf0e7;border:1px solid #71958f;border-radius:7px;padding:8px 10px;cursor:pointer}button[aria-pressed=true]{background:#9cddd0;color:#1a3737}button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid #daca88;outline-offset:3px}.stage{background:#142c2d;border-radius:8px;overflow:hidden}.stage canvas{display:block;width:100%;height:auto;image-rendering:pixelated}.tile{display:grid;place-items:center;background:#1a3233;border-radius:8px;min-height:200px}.tile canvas{height:192px;width:192px;image-rendering:pixelated}.maskgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.maskgrid button{padding:4px;display:grid;gap:3px;text-align:center;min-width:0}.maskgrid img{width:100%;aspect-ratio:1;object-fit:contain;image-rendering:pixelated}.fact{color:#b8d9cb;font-weight:bold}.caps{font-size:12px;color:#aebfbd}.native{padding:10px;border-left:3px solid #90cebf;background:#1b3335}.hd img{width:100%;display:block;border-radius:8px;cursor:zoom-in}.hd canvas{width:min(192px,100%);height:auto;display:block;margin:auto}.tiles{display:grid;grid-template-columns:1fr 1fr;gap:10px}dialog{width:min(780px,95vw);background:#233d3e;color:#fff;border:1px solid #71958f;border-radius:11px}dialog img{max-width:100%;max-height:75vh;display:block;margin:auto}dialog::backdrop{background:#071919ed}@media(max-width:700px){main{padding:15px 10px}.grid,.tiles{grid-template-columns:1fr}.panel{padding:10px}}
</style><main><div class="eye">PIXEL ISEKAI / SCENE AMBIENT WATER</div><h1>会流动的溪谷与河岸</h1><p>沿用上批原始地表材质，不把整条河道或岸线摆动。64个真实 MZ Animate 采样相位，16个方向掩码均可选动静；两种密度的接边同步。水纹来自真实浅水/深水材质的周期输运，不宣称物理河流求解。</p><div class="grid"><section class="panel"><h2>真实场景拼装 + 独立流动层</h2><div class="row"><button data-layout="riverside" aria-pressed="true">溪谷步道</button><button data-layout="village" aria-pressed="false">古镇岔路</button></div><div class="row"><button id="dynamic" aria-pressed="true">动态</button><button id="static" aria-pressed="false">静态</button><button id="play" aria-pressed="true">暂停/播放</button></div><div class="stage"><canvas id="scene" width="480" height="384"></canvas></div><div class="row"><input id="seek" type="range" min="0" max="63" value="0" aria-label="流动相位"><span id="phase">0%</span><label>速度 <select id="speed"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label></div><p class="native"><span class="fact">独立动效可关：</span> 静态完全复原。原生水岸边界、地面、树石花和阴影不随水纹改变。两场景每帧的142条实际边相配。</p></section><section class="panel"><h2>16种接边原子 · 独立试播</h2><div class="tile"><canvas id="tile" width="48" height="48"></canvas></div><p class="caps">当前方向：<span id="masklabel">5 · NS</span>；原子使用同一真实时间轴，选择可独立播放。</p><div class="maskgrid" id="masks"></div><div class="row"><button id="zoomStill">查看该原子4×原图</button></div><p class="native">真实 MZ 两密度每个方向64帧，共2048个原生采样；所有32768对兼容边像素同值，岸固定处通道差0。非游戏运行时登记。</p></section></div><h2>高清水面 · 原生 MZ 帧验证</h2><div class="tiles"><section class="panel hd"><h3>直河段（4×）连续真实样本</h3><canvas id="hd" width="192" height="192"></canvas><p>192px真实 MZ 原生采样，和场景共用相位；不是放大48像素序列。</p></section><section class="panel hd"><h3>四种代表方向 · 四相位</h3><div id="hdphases"></div></section></div></main><dialog id="zoom"><button id="close">关闭</button><img alt="实际4×场景原子原图"></dialog><script>
const M=__META__,P=__PICS__,$=q=>document.querySelector(q),cache={};let layout='riverside',playing=true,dynamic=true,phase=0,mask=5,assets={},hd;
const scene=$('#scene'),ctx=scene.getContext('2d'),tile=$('#tile'),tc=tile.getContext('2d'),cw=$('#hd').getContext('2d');const load=p=>cache[p]??=new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=no;i.src=P[p]||p});
function part(q,im,n,f,x,y){q.drawImage(im,(f%8)*n,Math.floor(f/8)*n,n,n,x,y,n,n)}
function draw(){if(!assets.ready)return;ctx.clearRect(0,0,480,384);ctx.drawImage(assets[layout],0,0);if(dynamic){for(const [x,y,i] of M.layouts[layout].riverTiles)part(ctx,assets['overlay'+i],48,phase,x*48,y*48)}
tc.clearRect(0,0,48,48);tc.drawImage(assets['base'+mask],0,0);if(dynamic)part(tc,assets['overlay'+mask],48,phase,0,0);cw.clearRect(0,0,192,192);part(cw,hd,192,dynamic?phase:0,0,0);
$('#seek').value=phase;$('#phase').textContent=Math.round(phase/64*100)+'%';scene.dataset.layout=layout;scene.dataset.phase=phase;scene.dataset.dynamic=String(dynamic);tile.dataset.mask=String(mask);tile.dataset.phase=phase;document.body.dataset.ready='true'}
function zoom(p){$('#zoom img').src=P[p]||p;$('#zoom').showModal()}
const bits=m=>['N','E','S','W'].filter((_,i)=>m&(1<<i)).join('')||'孤立';
for(let i=0;i<16;i++){let b=document.createElement('button');b.dataset.mask=i;b.setAttribute('aria-pressed',String(i===mask));b.innerHTML='<img alt="原子 '+i+'"><small>'+i+' '+bits(i)+'</small>';b.firstChild.src=P[M.atlases[i].base];b.onclick=()=>{mask=i;$('#masklabel').textContent=i+' · '+bits(i);document.querySelectorAll('button[data-mask]').forEach(e=>e.setAttribute('aria-pressed',String(+e.dataset.mask===mask)));draw()};$('#masks').append(b)}
for(let i of [3,5,10,15]){let img=document.createElement('img');img.src=P[M.atlases[i].hdPhases];img.alt='原子 '+i+' 高清四相位';img.onclick=()=>zoom(M.atlases[i].hdPhases);$('#hdphases').append(img)}
for(const b of document.querySelectorAll('button[data-layout]'))b.onclick=()=>{layout=b.dataset.layout;document.querySelectorAll('button[data-layout]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.layout===layout)));draw()};
function setDynamic(value){dynamic=value;$('#dynamic').setAttribute('aria-pressed',String(value));$('#static').setAttribute('aria-pressed',String(!value));draw()}$('#dynamic').onclick=()=>setDynamic(true);$('#static').onclick=()=>setDynamic(false);$('#play').onclick=()=>{playing=!playing;$('#play').setAttribute('aria-pressed',String(playing))};$('#seek').oninput=()=>{playing=false;$('#play').setAttribute('aria-pressed','false');phase=+$('#seek').value;draw()};$('#zoomStill').onclick=()=>zoom(M.atlases[mask].hdStill);$('#close').onclick=()=>$('#zoom').close();
(async()=>{for(const k of Object.keys(M.layouts))assets[k]=await load(M.layouts[k].base);for(let i=0;i<16;i++){assets['base'+i]=await load(M.atlases[i].base);assets['overlay'+i]=await load(M.atlases[i].overlay.path)}hd=await load(M.atlases[5].hdMotion.path);assets.ready=true;draw();let last=performance.now(),acc=0;function clock(t){const dt=t-last;last=t;if(playing&&dynamic){acc+=dt*+$('#speed').value;const n=Math.floor(acc/M.step);if(n){acc-=n*M.step;phase=(phase+n)%M.frames;draw()}}requestAnimationFrame(clock)}requestAnimationFrame(clock)})();
</script></html>'''
def make(dest,portable):
 pics={}
 for k in sorted(paths):
  if not portable:pics[k]=k;continue
  if k.endswith('.webp'):content=(r/k).read_bytes()
  else:
   s=im(r/k);buf=io.BytesIO();s.save(buf,format='WEBP',lossless=True,method=3,exact=True);content=buf.getvalue();assert im(io.BytesIO(content)).tobytes()==s.tobytes()
  pics[k]='data:image/webp;base64,'+base64.b64encode(content).decode()
 dest.write_text(template.replace('__META__',json.dumps(meta,ensure_ascii=False)).replace('__PICS__',json.dumps(pics)),encoding='utf-8')
make(r/'review.html',False);make(Path(sys.argv[1]),True);print(proof,[(k,v['edges'],v['changedPixelsRange'])for k,v in layouts.items()],Path(sys.argv[1]).stat().st_size)
