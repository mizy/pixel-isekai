"""Actual SceneKit outputs: source resolution, compatible strip joints, shadow
pairs and independently substitutable scene layouts."""
from pathlib import Path
from PIL import Image
import numpy as np,json,base64,io,sys,shutil,hashlib
r=Path(__file__).parent;repo=r.parents[2];m=json.loads((r/'asset-manifest.json').read_text());batch=json.loads((r/'build-receipt.json').read_text())['batch'];p=repo/'.verify/scene-v2/assets'/batch
paths=set();layout={};native={};tests={};sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
def img(f):return Image.open(f).convert('RGBA')
def pix(f):return np.array(img(f))
def get(name):
 path=f'preview/kit-{name}.png';shutil.copyfile(p/f'kit-{name}.png',r/path);paths.add(path);return path
source_checks=[]
for family in ['slate-face','sand-face','grass-lip']:
 for den in [1,4]:
  arr=[pix(r/f'atoms/{family}{v}-{den}x.png') for v in ['', '-v1']]
  maximum=max(int(np.abs(a[:,-1].astype(int)-b[:,0].astype(int)).max())for a in arr for b in arr)
  assert maximum==0,(family,den,maximum)
  source_checks.append(dict(family=family,density=den,pairs=4,maxChannelDifference=maximum))
for mat in ['slate','sand']:
 arr=[pix(p/f'kit-dot-cliff-{mat}{v}-strip.png') for v in ['', '-v1']]
 maximum=max(int(np.abs(a[:,-1].astype(int)-b[:,0].astype(int)).max())for a in arr for b in arr)
 assert maximum==0
 gaps=[]
 for a in arr:
  for x in range(a.shape[1]):
   occ=np.where(a[:,x,3]>=128)[0];assert len(occ)>0
   gaps.append(int(np.max(np.diff(occ))-1) if len(occ)>1 else 0)
 assert max(gaps)==0,(mat,max(gaps))
 assert not np.array_equal(arr[0],arr[1])
 native[mat]=dict(a=get('dot-cliff-'+mat+'-strip'),b=get('dot-cliff-'+mat+'-v1-strip'),nativePairs=4,maxRGBASeam=maximum,topLipFaceMaxGap=max(gaps),differentSourceRegions=True)
for k,o in m['layouts'].items():
 imgs={mode:pix(p/f'kit-{o[mode]}.png').astype(int) for mode in ['base','lit','altBase','altLit']}
 assert all(a.shape==(384,576,4) and np.all(a[:,:,3]==255) for a in imgs.values())
 stat={}
 for a,b in [('base','lit'),('altBase','altLit')]:
  diff=np.any(imgs[a]!=imgs[b],axis=2);delta=(imgs[a][:,:,:3]-imgs[b][:,:,:3]).mean(2)
  share=float(np.count_nonzero(delta[diff]>0)/np.count_nonzero(diff));assert diff.sum()>5000 and share>.98,(k,diff.sum(),share)
  stat[a]=dict(shadowChangedPixels=int(diff.sum()),darkenedShare=share,meaningfulDarkening=int(np.count_nonzero(delta>5)))
 changed=int(np.count_nonzero(np.any(imgs['base']!=imgs['altBase'],axis=2)));assert changed>5000
 tests[k]=dict(**stat,substitutionChangedPixels=changed,sceneDimensions=[576,384],fullOpaque=True)
 layout[k]={'label':o['label'],**{mode:get(o[mode]) for mode in ['base','lit','altBase','altLit']}}
for q in m['items']:paths.update([q['raw'],q['art4x']])
for q in m['derived']:paths.add(q['art4x'])
for name,parts in m['shadows'].items():
 for kind,part in parts.items():paths.add(part['art4x'])
report=dict(batch=batch,originalAtoms=12,derivedSections=3,sourcePairs=source_checks,nativeStripChecks=native,layouts=tests)
(r/'geometry-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
M=dict(batch=batch,native=native,layouts=layout)
template='''<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>山峡与高台 · 地貌构件</title><style>
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#202624;color:#eee9dd;font:15px/1.5 system-ui,sans-serif}main{max-width:1120px;margin:auto;padding:25px 18px}h1{font-size:clamp(28px,4vw,42px);line-height:1.15;margin:6px 0}h2{margin:7px 0}p{color:#c5ccc0;margin:6px 0 12px}.eye{color:#c0c88c;letter-spacing:.13em;font-size:12px;font-weight:bold}.grid{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,.7fr);gap:12px}.panel{padding:13px;border:1px solid #667b65;border-radius:12px;background:#364238;min-width:0}.row{display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin:9px 0}button{font:inherit;border:1px solid #82917b;background:#475949;color:#f2eddd;padding:7px 10px;border-radius:7px;cursor:pointer}button[aria-pressed=true]{background:#d3d9a1;color:#2e3e2f}button:focus-visible{outline:2px solid #efd196;outline-offset:3px}.stage{overflow:hidden;border-radius:8px;background:#26332d}.stage canvas{width:100%;height:auto;display:block;image-rendering:pixelated}.seam{width:100%;background:#25352b;border-radius:8px;cursor:zoom-in;display:block;image-rendering:pixelated}.atoms{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.card{background:#364438;border:1px solid #647961;border-radius:9px;padding:9px;min-width:0}.card img{width:100%;height:135px;object-fit:contain;cursor:zoom-in}.card strong,.card small{display:block}.card small{color:#c0ccbc}.note{border-left:3px solid #d7d3a5;padding-left:10px}.facts{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.fact{background:#495c48;padding:9px;border-radius:8px;text-align:center}.fact b{font-size:23px;display:block;color:#e1e6b8}.fact span{font-size:12px}dialog{background:#364438;border:1px solid #84977a;color:#f0eee2;border-radius:10px;max-width:95vw}dialog::backdrop{background:#121d15e8}dialog img{display:block;max-height:76vh;max-width:87vw;object-fit:contain;margin:auto}@media(max-width:700px){main{padding:15px 10px}.grid{grid-template-columns:1fr}.atoms{grid-template-columns:repeat(2,minmax(0,1fr))}.panel{padding:10px}.card img{height:107px}}
</style><main><div class="eye">PIXEL ISEKAI / CLIFF & TERRACE ATOMS</div><h1>山峡与高台 · 地貌原子</h1><p>12种原创高清分件。冷板岩、暖沉积岩两种不同地质材质；外角、内凹、覆草边缘、根系与碎石可独立组装。每种岩壁从独立高分辨率原画抽取两段自然纹理，保持同材料接边，不把衍生变体计成新原子。</p><div class="grid"><section class="panel"><h2>实际场景工厂组合</h2><div class="row"><button data-layout="bluff" aria-pressed="true">板岩高台</button><button data-layout="terrace" aria-pressed="false">错层台地</button></div><div class="row"><button id="shadow" aria-pressed="true">独立投影 开/关</button><button id="variant" aria-pressed="false">同槽岩壁替换</button></div><div class="stage"><canvas id="scene" width="576" height="384"></canvas></div><div class="facts"><div class="fact"><b>12</b><span>原创原子</span></div><div class="fact"><b>2</b><span>地质材质</span></div><div class="fact"><b>0</b><span>同族边界色差</span></div></div><p class="note">场景是现有工厂真实分层合成。树、旧草皮只用于高度比例对照；独立岩壁接触影和下右投影可开关。没有地图/碰撞或通行登记。</p></section><section class="panel"><h2>同材料连续接边</h2><div class="row"><button data-mat="slate" aria-pressed="true">板岩</button><button data-mat="sand" aria-pressed="false">沉积岩</button><button id="seamline" aria-pressed="false">显示接边线</button></div><canvas class="seam" id="seam" width="432" height="144"></canvas><p>实际三格宽原生模块 A-B-A。左右边 RGBA 逐像素匹配，顶缘/岩壁之间无透明缝。替换对换 A/B，只可在同岩性连续边使用。</p><div class="row"><button id="swapStrip" aria-pressed="false">B-A-B</button></div><p class="note">岩壁和草皮覆缘是不同源原子；投影依真实轮廓独立制作。内凹岩隙、端角及植被可用于构造丰富立面，不复制完整山体原画。</p></section></div><h2>原始透明素材 · 12 件</h2><div class="atoms" id="atoms"></div><h2>同槽第二源段（派生）</h2><div class="atoms" id="derived"></div></main><dialog id="zoom"><button id="close">关闭</button><h3 id="zt"></h3><img alt="高清独立透明原画"></dialog><script>
const M=__META__,A=__MAN__,P=__PICS__,$=q=>document.querySelector(q),c=$('#scene'),ctx=c.getContext('2d'),s=$('#seam'),sc=s.getContext('2d'),cache={};let layout='bluff',shadow=true,variant=false,mat='slate',swapStrip=false,line=false,token=0,st=0;
const load=p=>cache[p]??=new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=no;i.src=P[p]||p});function zoom(p,t){$('#zt').textContent=t;$('#zoom img').src=P[p]||p;$('#zoom').showModal()}
async function draw(){let z=++token;const mode=variant?(shadow?'altLit':'altBase'):(shadow?'lit':'base'),im=await load(M.layouts[layout][mode]);if(z!==token)return;ctx.clearRect(0,0,576,384);ctx.drawImage(im,0,0);c.dataset.layout=layout;c.dataset.mode=mode;document.body.dataset.ready='true'}
async function seam(){let k=++st,a=await load(M.native[mat].a),b=await load(M.native[mat].b);if(k!==st)return;sc.clearRect(0,0,432,144);for(let i=0;i<3;i++)sc.drawImage((!!(i%2)!==swapStrip)?b:a,i*144,0);if(line){sc.strokeStyle='#ffdf84';sc.setLineDash([3,3]);sc.beginPath();for(let x of [144,288]){sc.moveTo(x+.5,0);sc.lineTo(x+.5,144)}sc.stroke();sc.setLineDash([])}s.dataset.mat=mat;s.dataset.variant=String(swapStrip);s.dataset.line=String(line)}
for(const b of document.querySelectorAll('button[data-layout]'))b.onclick=()=>{layout=b.dataset.layout;document.querySelectorAll('button[data-layout]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.layout===layout)));draw()};for(const b of document.querySelectorAll('button[data-mat]'))b.onclick=()=>{mat=b.dataset.mat;document.querySelectorAll('button[data-mat]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.mat===mat)));seam()};
for(const [id,fn]of [['shadow',()=>shadow=!shadow],['variant',()=>variant=!variant]])$('#'+id).onclick=()=>{$('#'+id).setAttribute('aria-pressed',String(fn()));draw()};$('#seamline').onclick=()=>{line=!line;$('#seamline').setAttribute('aria-pressed',String(line));seam()};$('#swapStrip').onclick=()=>{swapStrip=!swapStrip;$('#swapStrip').setAttribute('aria-pressed',String(swapStrip));seam()};
for(const [target,items]of [['atoms',A.items],['derived',A.derived]])for(const item of items){let el=document.createElement('article');el.className='card';el.innerHTML='<img alt="'+item.label+'"><strong>'+item.label+'</strong><small>'+((item.sourceSize||item.logicalSize).join('×'))+(item.raw?'px 原稿':' 逻辑像素')+'</small><div class="row"><button>高清生产图</button>'+(item.raw?'<button>完整原稿</button>':'')+'</div>';$('#'+target).append(el);el.firstChild.src=P[item.art4x];el.firstChild.onclick=()=>zoom(item.art4x,item.label);el.querySelector('button').onclick=()=>zoom(item.art4x,item.label+' · 4×');if(item.raw)el.querySelectorAll('button')[1].onclick=()=>zoom(item.raw,item.label+' · 未缩放原稿')}
$('#close').onclick=()=>$('#zoom').close();draw();seam();
</script></html>'''
def make(dest,portable):
 pics={}
 for k in sorted(paths):
  if not portable:pics[k]=k;continue
  s=img(r/k);buf=io.BytesIO();s.save(buf,format='WEBP',lossless=True,method=3,exact=True);a=buf.getvalue();assert img(io.BytesIO(a)).tobytes()==s.tobytes();pics[k]='data:image/webp;base64,'+base64.b64encode(a).decode()
 dest.write_text(template.replace('__META__',json.dumps(M,ensure_ascii=False)).replace('__MAN__',json.dumps(m,ensure_ascii=False)).replace('__PICS__',json.dumps(pics)),encoding='utf-8')
make(r/'review.html',False);make(Path(sys.argv[1]),True);print(report,Path(sys.argv[1]).stat().st_size)
