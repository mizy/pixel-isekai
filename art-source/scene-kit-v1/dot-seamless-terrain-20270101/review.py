"""Assemble review from genuine native SceneKit outputs and original source textures."""
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np
import json,hashlib,base64,io,sys,shutil
r=Path(__file__).parent;repo=r.parents[2];m=json.loads((r/'asset-manifest.json').read_text());batch=json.loads((r/'build-receipt.json').read_text())['batch'];p=repo/'.verify/scene-v2/assets'/batch;idx=json.loads((p/'index.json').read_text())
paths=set();native={};layouts={};tests=[];sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
def load(n):return np.array(Image.open(p/f'kit-{n}.png').convert('RGBA'))
def collect(n):
 f='preview/kit-'+n+'.png';shutil.copyfile(p/f'kit-{n}.png',r/f);paths.add(f);return f
for k,info in m['layouts'].items():
 flat=load(info['module']);on=load(info['context']);off=load(info['unlit'])
 assert flat.shape==on.shape==off.shape==(384,480,4)
 assert np.all(flat[:,:,3]==255) and np.all(on[:,:,3]==255)
 diff=np.any(on!=off,axis=2);loss=(off[:,:,:3].astype(int)-on[:,:,:3]).mean(2)
 assert diff.sum()>100 and np.count_nonzero(loss[diff]>0)/diff.sum()>.95,(k,diff.sum())
 # All adjacency seams measured inside real native module. Since each tile carries an
 # exact edge row/col and source is 48px, no resampling occurs in native assembly.
 n=0;maxdiff=0
 for y in range(8):
  for x in range(10):
   if x<9:
    d=np.abs(flat[y*48:(y+1)*48,(x+1)*48-1,:].astype(int)-flat[y*48:(y+1)*48,(x+1)*48,:].astype(int));maxdiff=max(maxdiff,int(d.max()));n+=1
   if y<7:
    d=np.abs(flat[(y+1)*48-1,x*48:(x+1)*48,:].astype(int)-flat[(y+1)*48,x*48:(x+1)*48,:].astype(int));maxdiff=max(maxdiff,int(d.max()));n+=1
 assert n==142 and maxdiff==0,(k,n,maxdiff)
 tests.append({'id':k,'actualLayoutPairs':n,'maxChannelDifference':maxdiff,'shadowChangedPixels':int(diff.sum()),'shadowDarkeningShare':float((loss[diff]>0).mean()),'fullyOpaque':True})
 layouts[k]={'label':info['label'],'terrain':collect(info['module']),'context':collect(info['context']),'unlit':collect(info['unlit'])}
for family in ['earth','cobble','river']:
 natives=[load(f'dot-terrain-{family}-{i}') for i in range(16)];n=0;maximum=0
 for i,a in enumerate(natives):
  for j,b in enumerate(natives):
   for bit1,bit2,v1,v2 in [(2,8,a[:,-1],b[:,0]),(4,1,a[-1],b[0])]:
    if bool(i&bit1)!=bool(j&bit2):continue
    maximum=max(maximum,int(np.abs(v1.astype(int)-v2.astype(int)).max()));n+=1
 assert n==256 and maximum==0
 native[family]={'compatiblePairs':n,'maxChannelDifference':maximum,'tiles':[]}
 for mask,a in enumerate(natives):
  rec=next(x for x in m['routes'] if x['family']==family and x['mask']==mask)
  assert np.array_equal(a[:,:,:3],np.array(Image.open(r/rec['art1x']).convert('RGB')))
  f=collect(f'dot-terrain-{family}-{mask}');paths.update([rec['art4x']]);native[family]['tiles'].append(dict(mask=mask,edges=rec['edges'],native=f,hd=rec['art4x']))
for z in m['materials']:
 paths.update([z['raw'],z['art4x'],z['art1x']])
for z in m['grassVariants']:paths.update([z['art4x'],z['art1x']])
for obj,parts in m['contextualShadows'].items():
 for k,z in parts.items():paths.add(z['file'])
report=dict(batch=batch,materials=6,derivedMasks=48,grassVariants=3,nativeCandidateAtoms=63,nativePieces=210,nativeAssets=29,sourcePairChecks=m['edgeCheck'],nativePairs={k:{i:v for i,v in val.items() if i!='tiles'} for k,val in native.items()},layouts=tests)
(r/'geometry-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
meta=dict(batch=batch,native=native,layouts=layouts)
template='''<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>溪谷与古镇 · 地貌原子</title><style>
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#14241c;color:#f1eddf;font:15px/1.5 system-ui,sans-serif}main{max-width:1120px;margin:auto;padding:25px 18px}h1{font-size:clamp(27px,4vw,42px);line-height:1.16;margin:6px 0}h2{margin:8px 0}p{color:#c2cec0;margin:6px 0 12px}.eyebrow{color:#c5d5a0;font-size:12px;font-weight:bold;letter-spacing:.13em}.grid{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,.7fr);gap:12px}.panel{background:#263a2d;border:1px solid #57775b;border-radius:12px;padding:13px;min-width:0}.row{display:flex;flex-wrap:wrap;gap:7px;margin:9px 0}button{font:inherit;color:#efeee1;border:1px solid #6a916f;background:#35513e;padding:7px 11px;border-radius:7px;cursor:pointer}button[aria-pressed=true]{background:#dae1b1;color:#26362a}button:focus-visible{outline:2px solid #efd291;outline-offset:3px}.stage{position:relative;overflow:hidden;border-radius:8px;background:#1c2a23}.stage canvas{display:block;width:100%;height:auto;image-rendering:pixelated}.stage img{width:100%;display:block}.mask-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.mask{padding:5px;min-width:0;display:grid;text-align:center;gap:3px}.mask img{width:100%;max-height:80px;aspect-ratio:1;object-fit:contain;image-rendering:pixelated}.tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.card{display:grid;gap:5px;background:#263a2d;border:1px solid #57775b;padding:9px;border-radius:9px;min-width:0}.card canvas{width:100%;aspect-ratio:1;image-rendering:pixelated;cursor:zoom-in}.card button{padding:5px 8px}.caption{font-size:12px;color:#b9cbb8}.facts{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.fact{padding:8px;background:#304936;border-radius:8px;text-align:center}.fact b{display:block;color:#dce3bc;font-size:22px}.fact span{font-size:12px}dialog{background:#283d30;color:#f1eddf;border:1px solid #7e9a78;border-radius:10px;max-width:95vw}dialog::backdrop{background:#0b1510e6}dialog img{display:block;max-width:88vw;max-height:76vh;object-fit:contain;margin:8px auto}dialog h3{margin:5px 0}.note{border-left:3px solid #bcca9b;padding-left:9px}@media(max-width:700px){main{padding:15px 10px}.grid{grid-template-columns:1fr}.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.panel{padding:10px}}
</style><main><div class="eyebrow">PIXEL ISEKAI / TERRAIN MATERIALS & SEAMLESS TILES</div><h1>溪谷与古镇 · 地貌原子</h1><p>六种原创高清材质，三类道路/水体各16个接边方向衍生地块。真正独立复用，可组合出弯曲河道与地面路网，不把方向或纹理变体计为新原子。</p><div class="grid"><section class="panel"><h2>真实场景工厂拼装</h2><div class="row"><button data-layout="riverside" aria-pressed="true">溪谷步道</button><button data-layout="village" aria-pressed="false">古镇岔路</button></div><div class="row"><button data-mode="terrain" aria-pressed="false">仅地表</button><button data-mode="unlit" aria-pressed="false">无物件投影</button><button data-mode="context" aria-pressed="true">有独立投影</button><button id="grid" aria-pressed="false">网格</button></div><div class="stage"><canvas id="scene" width="480" height="384"></canvas></div><p class="caption">两个场景由真实 SceneKit 原子逐格拼接生成，树石花仅用于比例对照。没有注册游戏地图或碰撞。</p><div class="facts"><div class="fact"><b>6</b><span>独立材料原稿</span></div><div class="fact"><b>48</b><span>方向衍生地块</span></div><div class="fact"><b>0</b><span>兼容边色差</span></div></div></section><section class="panel"><h2>方向接边图集</h2><div class="row"><button data-family="earth" aria-pressed="true">土路</button><button data-family="cobble" aria-pressed="false">石板路</button><button data-family="river" aria-pressed="false">河流</button></div><div class="mask-grid" id="masks"></div><p class="note">北东南西 = 1 / 2 / 4 / 8。相同连通边像素精确匹配；不同材料的断开边统一草皮。点击单格放大真实高清衍生纹理。</p></section></div><h2>高清地表材质 · 3×3 平铺</h2><div class="tiles" id="materials"></div><p>原稿边缘保留；生产材质经局部梯度整理、周期边缘匹配和直接源采样。3种草地内部变化与真实影子遮罩均为派生，不重复计数。</p></main><dialog id="zoom"><button id="close">关闭</button><h3 id="ztitle"></h3><img alt="高清原始材质或接边地块"></dialog><script>
const M=__META__,A=__MAN__,P=__PICS__,$=s=>document.querySelector(s),cv=$('#scene'),ctx=cv.getContext('2d'),cache={};let layout='riverside',mode='context',grid=false,family='earth',token=0;
const load=p=>cache[p]??=new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=no;i.src=P[p]||p});
function zoom(path,title){$('#ztitle').textContent=title;$('#zoom img').src=P[path]||path;$('#zoom').showModal()}
function press(name,value){document.querySelectorAll('button[data-'+name+']').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[name]===value)))}
async function render(){let tk=++token;const pic=await load(M.layouts[layout][mode]);if(tk!==token)return;ctx.clearRect(0,0,480,384);ctx.drawImage(pic,0,0);if(grid){ctx.strokeStyle='#fff7';ctx.lineWidth=1;ctx.beginPath();for(let x=48;x<480;x+=48){ctx.moveTo(x+.5,0);ctx.lineTo(x+.5,384)}for(let y=48;y<384;y+=48){ctx.moveTo(0,y+.5);ctx.lineTo(480,y+.5)}ctx.stroke()}cv.dataset.layout=layout;cv.dataset.mode=mode;cv.dataset.grid=String(grid);document.body.dataset.ready='true'}
for(const b of document.querySelectorAll('button[data-layout]'))b.onclick=()=>{layout=b.dataset.layout;press('layout',layout);render()};for(const b of document.querySelectorAll('button[data-mode]'))b.onclick=()=>{mode=b.dataset.mode;press('mode',mode);render()};$('#grid').onclick=()=>{grid=!grid;$('#grid').setAttribute('aria-pressed',String(grid));render()};
function masks(){const g=$('#masks');g.replaceChildren();for(const t of M.native[family].tiles){let b=document.createElement('button');b.className='mask';b.dataset.mask=t.mask;b.innerHTML='<img alt="方向掩码 '+t.mask+'"><small>'+t.mask+' · '+(t.edges.join('')||'孤立')+'</small>';b.firstChild.src=P[t.native];b.onclick=()=>zoom(t.hd,'真实高清地块 · '+family+' '+t.mask);g.append(b)}g.dataset.family=family}
for(const b of document.querySelectorAll('button[data-family]'))b.onclick=()=>{family=b.dataset.family;press('family',family);masks()};
(async()=>{for(const m of A.materials){let card=document.createElement('article');card.className='card';card.innerHTML='<strong>'+m.label+'</strong><canvas width="576" height="576" aria-label="'+m.label+' 平铺预览"></canvas><div class="row"><button class="raw">原稿 '+m.sourceSize.join('×')+'</button><button class="hd">生产 192²</button></div>';$('#materials').append(card);const c=card.querySelector('canvas'),q=c.getContext('2d'),i=await load(m.art4x);for(let y=0;y<3;y++)for(let x=0;x<3;x++)q.drawImage(i,x*192,y*192);c.onclick=()=>zoom(m.art4x,m.label+' · 4×生产材质');card.querySelector('.raw').onclick=()=>zoom(m.raw,m.label+' · 原始材质');card.querySelector('.hd').onclick=()=>zoom(m.art4x,m.label+' · 4×生产材质')}document.body.dataset.materials='true'})();
$('#close').onclick=()=>$('#zoom').close();masks();render();
</script></html>'''
def make(dest,portable):
 pics={}
 for k in sorted(paths):
  if not portable:pics[k]=k;continue
  # All real evidence and raw images as lossless WebP; compare decoded actual RGBA.
  s=Image.open(r/k).convert('RGBA');buf=io.BytesIO();s.save(buf,format='WEBP',lossless=True,method=3,exact=True);a=buf.getvalue();assert Image.open(io.BytesIO(a)).convert('RGBA').tobytes()==s.tobytes()
  pics[k]='data:image/webp;base64,'+base64.b64encode(a).decode()
 dest.write_text(template.replace('__META__',json.dumps(meta,ensure_ascii=False)).replace('__MAN__',json.dumps(m,ensure_ascii=False)).replace('__PICS__',json.dumps(pics)),encoding='utf-8')
make(r/'review.html',False);make(Path(sys.argv[1]),True)
print(report,Path(sys.argv[1]).stat().st_size)
