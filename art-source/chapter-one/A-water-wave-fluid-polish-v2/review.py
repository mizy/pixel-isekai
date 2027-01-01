from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np,hashlib,base64,io,json,math,sys
from scipy.ndimage import map_coordinates
r=Path(__file__).parent;m=json.loads((r/'asset-manifest.json').read_text());x0,y0=m['anchor'][0]-128,m['anchor'][1]-128
f=json.loads((r/'.frames.json').read_text());old=r.parent/'A-elemental-vfx-lab-v1';oldmeta=json.loads((old/'review-manifest.json').read_text())['water-wave']['combination'];oldAtlas=Image.open(old/oldmeta['file']).convert('RGBA')
oldframes=[oldAtlas.crop((i%oldmeta['cols']*384,i//oldmeta['cols']*384,(i%oldmeta['cols']+1)*384,(i//oldmeta['cols']+1)*384)) for i in range(oldmeta['count'])]
bgpath=r.parent/'A-arpg-loot-vfx-atoms/preview/game-floor.png';bg=Image.open(bgpath).convert('RGB').resize((384,384),Image.Resampling.BICUBIC);bg.save(r/'preview/game-floor.png');b=np.array(bg).astype(float);Y,X=np.mgrid[:384,:384];meta={};raw={}
def atlas(images,name):
 w=384;cols=5;n=len(images);sheet=Image.new('RGBA',(w*cols,w*math.ceil(n/cols)))
 for i,im in enumerate(images):sheet.paste(im.convert('RGBA'),(i%cols*w,i//cols*w))
 p=r/'review-frames'/f'{name}.webp';sheet.save(p,lossless=True,method=2,exact=True);assert Image.open(p).convert('RGBA').tobytes()==sheet.tobytes()
 return dict(file=str(p.relative_to(r)),size=w,count=n,cols=cols,duration=mlife if name!='old' else oldmeta['duration'])
mlife=m['duration']
for key,val in f.items():
 images=[Image.open(io.BytesIO(base64.b64decode(p))).convert('RGBA')for p in val['images']];raw[key]=images;meta[key]=atlas(images,key)
meta['old']=atlas(oldframes,'old')
# Actual refraction preview sampled from independently exported solved displacement map; not a runtime shader.
# The MZ foreground has no backdrop baked into the asset. Data maps stored untouched.
warped=[];diffs=[];maxshift=0.
for i in range(len(raw['combination'])):
 j=min(i,42);mat=np.array(Image.open(r/'sim/distortion'/f'{j:03}.png')).astype(float)
 fieldX=np.zeros((384,384),float);fieldY=np.zeros_like(fieldX);activity=np.zeros_like(fieldX)
 fieldX[y0:y0+256,x0:x0+256]=(mat[:,:,0]-128)/120*19
 fieldY[y0:y0+256,x0:x0+256]=(mat[:,:,1]-128)/120*19
 activity[y0:y0+256,x0:x0+256]=mat[:,:,3]/255
 maxshift=max(maxshift,float(np.hypot(fieldX,fieldY).max()))
 # Film refracts the same background pixel grid; outside material mask old and new must be exact.
 refr=np.stack([map_coordinates(b[:,:,k],[Y+fieldY,X+fieldX],order=1,mode='nearest')for k in range(3)],axis=-1)
 out=np.round(b*(1-activity[:,:,None])+refr*activity[:,:,None]).astype(np.uint8);outside=activity==0;assert np.all(out[outside]==b[outside])
 diffs.append(int(np.sum(np.any(out!=b,axis=2))));warped.append(Image.fromarray(out).convert('RGBA'))
meta['refraction']=atlas(warped,'refraction')
assert diffs[0]==0 and diffs[-1]==0 and max(diffs)>1000,(diffs,maxshift)
(r/'review-manifest.json').write_text(json.dumps(meta,indent=2)+'\n')
(r/'preview/refraction-receipt.json').write_text(json.dumps(dict(background=str(bgpath.relative_to(r.parent.parent.parent)),backgroundSHA256=hashlib.sha256(bgpath.read_bytes()).hexdigest(),map='independent sim/distortion/frame PNGs',maxPreviewShiftPx=maxshift,differingPixels=diffs,outsideMaskPixelExact=True,mode='offline preview only; game runtime shader still owner integration'),indent=2)+'\n')
# Actual same-time side-by-side contact sheets.
times=[120,240,400,640,920,1280];contact=Image.new('RGB',(6*240,2*240),'#1d2e33');d=ImageDraw.Draw(contact)
for x,t in enumerate(times):
 prev=oldframes[min(len(oldframes)-1,round(t/40))];before=bg.convert('RGBA');before.alpha_composite(prev)
 j=min(len(warped)-1,round(t/40));after=warped[j].copy();after.alpha_composite(raw['combination'][j])
 for y,pic in enumerate([before,after]):
  contact.paste(pic.convert('RGB').resize((240,240),Image.Resampling.LANCZOS),(x*240,y*240));d.text((x*240+7,y*240+7),('V1'if y==0 else 'V2')+' '+str(t)+'ms',fill='white')
contact.save(r/'preview/before-after.jpg',quality=94)
template='''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>像素尽头 · 水系 V2 流体感修正</title><style>
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#101a20;color:#edf4f1;font:15px/1.55 system-ui,sans-serif}main{max-width:1120px;margin:auto;padding:24px}.label{letter-spacing:.14em;color:#a3dbd2;font-weight:700;font-size:12px}h1{margin:8px 0;font-size:clamp(26px,4vw,39px);line-height:1.15}h2{margin:8px 0;font-size:22px}p{color:#b7cac8;margin:8px 0}.pills{display:flex;flex-wrap:wrap;gap:7px}.pills span{border:1px solid #4f6e70;border-radius:24px;padding:4px 11px;background:#20353b;font-size:13px}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:16px 0}.card{background:#1e3036;border:1px solid #415c60;border-radius:12px;padding:13px;min-width:0}.card canvas{display:block;width:100%;max-width:470px;height:auto;aspect-ratio:1;margin:auto;border-radius:9px;background:#1b2d33}.toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:20px 0 10px}.toolbar label{color:#c2d4d2;font-size:13px}button,select{background:#223940;color:#f1f5f3;border:1px solid #4b6c71;border-radius:8px;padding:8px 12px;font:inherit;cursor:pointer}button:focus-visible,select:focus-visible,input:focus-visible{outline:3px solid #d3ebac;outline-offset:2px}#seek{width:100%;accent-color:#a3dbd2}.strip{display:flex;flex-wrap:wrap;gap:12px}.strip img{width:120px;height:120px;object-fit:contain;border:1px solid #46626a;border-radius:8px;cursor:zoom-in;background:#1c3039}.contact{width:100%;border-radius:12px;border:1px solid #405d5a}.note{border-left:3px solid #e3c98c;padding-left:12px;font-size:13px}dialog{background:#263b41;color:#eef4ef;border:1px solid #647e80;border-radius:12px;max-width:90vw}dialog img{display:block;max-width:80vw;max-height:70vh;object-fit:contain;margin:10px auto}@media(max-width:650px){main{padding:14px}.pair{gap:7px}.card{padding:7px}.card h2{font-size:16px}.card p{font-size:12px}.strip img{width:80px;height:80px}}
</style></head><body><main><div class="label">PIXEL ISEKAI / WATER MATERIAL V2 / MZ ANIMATE</div><h1>水系 V2 · 从发光圆环到液体水膜</h1><p>在同一地面、同一时刻对照。新的基础层来自真实守恒浅水方程高程和水平速度，独立动态法线/位移贴图、透明水膜、白沫与破碎水冠。新增水滴具有独立上升、回落和淡出，而非以几何圆环冒充水。</p>
<div class="pills"><span>256² 浅水视觉场</span><span>透明水体 + 独立折射图</span><span>289 点三分区水冠网格</span><span>40 独立粒子轨道</span></div>
<div class="toolbar"><button id="play">播放</button><button id="reset">重播</button><label>V2 层 <select id="mode"><option value="combination">完整</option><option value="atom">仅水膜和波面</option><option value="splash">仅水冠、浪尖、水滴</option></select></label><label><input id="refraction" type="checkbox" checked>背景折射</label><label>底图 <select id="background"><option value="game">实际地砖裁片</option><option value="dark">暗底审片</option><option value="light">亮底审片</option></select></label><label>速度 <select id="speed"><option value="1">1×</option><option value=".5">0.5×</option><option value=".25">0.25×</option></select></label></div>
<label id="time"></label><input id="seek" type="range" min="0" max="43" value="8" aria-label="同步时间轴">
<section class="pair"><div class="card"><h2>V1 · 发光环</h2><p>实际原生旧 MZ 画面，原样保留。</p><canvas id="old" width="384" height="384"></canvas></div><div class="card"><h2>V2 · 水膜与飞溅</h2><p>实际 MZ 帧，折射背景单独合成。</p><canvas id="new" width="384" height="384"></canvas></div></section>
<h2>独立原稿</h2><div id="raw" class="strip"></div><p class="note">折射基于独立求解者的动态位移图，对实际已存游戏地板取样，透明水膜与粒子原稿不包含背景。本次是资产/渲染预览，尚未接入游戏实时 shader 或正式技能。关闭背景折射可审核单独的透明贴图、网格和粒子效果。</p>
<h2>相同时间的实际前后帧</h2><img id="contact" class="contact" alt="V1与V2同一背景和时间轴逐帧对照"></main><dialog id="zoom"><button id="close">关闭</button><img alt="透明纹理原稿"></dialog><script>
const M=__MANIFEST__,meta=__META__,P=__PICS__,$=s=>document.querySelector(s),loaded={},data={};const media=matchMedia('(prefers-reduced-motion: reduce)');let frame=8,playing=!media.matches,start=performance.now()-320,ready=false;
function load(p){return loaded[p]??=new Promise((ok,no)=>{let im=new Image();im.onload=()=>ok(im);im.onerror=no;im.src=P[p]||p})}
const bg=load('preview/game-floor.png');$('#contact').src=P['preview/before-after.jpg'];
function tile(ctx,img,n,info){let i=Math.min(info.count-1,n);ctx.drawImage(img,i%info.cols*384,Math.floor(i/info.cols)*384,384,384,0,0,384,384)}
function paint(){if(!ready)return;const mode=$('#mode').value,background=$('#background').value,ref=$('#refraction').checked;for(const id of ['old','new']){const c=$('#'+id),ctx=c.getContext('2d');ctx.clearRect(0,0,384,384);if(background==='game'){if(id==='new'&&ref&&mode!=='splash')tile(ctx,data.refraction,frame,meta.refraction);else ctx.drawImage(data.bg,0,0,384,384)}else{ctx.fillStyle=background==='light'?'#88968f':'#23343f';ctx.fillRect(0,0,384,384)}if(id==='old'){tile(ctx,data.old,Math.min(meta.old.count-1,frame),meta.old)}else tile(ctx,data[mode],frame,meta[mode]);c.dataset.frame=frame;c.dataset.mode=id==='old'?'old':mode;c.dataset.refraction=String(id==='new'&&ref&&background==='game'&&mode!=='splash')}$('#seek').value=frame;$('#time').textContent=(frame*40)+' / 1720 ms（同相位）'}
Promise.all(Object.entries(meta).map(async([k,v])=>{data[k]=await load(v.file)})).then(async()=>{data.bg=await bg;ready=true;$('#old').dataset.ready=$('#new').dataset.ready='true';start=performance.now()-frame*40;paint()});
function tick(now){if(ready&&playing){const t=((now-start)*(+$('#speed').value))%2280;const f=Math.min(43,Math.floor(t/40));if(f!==frame){frame=f;paint()}}requestAnimationFrame(tick)}requestAnimationFrame(tick);$('#play').textContent=playing?'暂停':'播放';$('#play').onclick=e=>{playing=!playing;e.target.textContent=playing?'暂停':'播放';start=performance.now()-frame*40/(+$('#speed').value)};$('#reset').onclick=()=>{playing=true;start=performance.now();$('#play').textContent='暂停'};$('#seek').oninput=e=>{playing=false;$('#play').textContent='播放';frame=+e.target.value;paint()};for(const k of ['mode','background','refraction'])$('#'+k).onchange=paint;$('#speed').onchange=()=>{start=performance.now()-frame*40/(+$('#speed').value)};for(const a of M.items){let i=new Image();i.src=P[a.texture];i.alt=a.id;i.onclick=()=>{$('#zoom img').src=P[a.raw];$('#zoom').showModal()};$('#raw').append(i)}$('#close').onclick=()=>$('#zoom').close();
</script></body></html>'''
pics={p:p for p in ['preview/game-floor.png','preview/before-after.jpg']}
for x in m['items']:
 for key in ['raw','texture']:pics[x[key]]=x[key]
for x in meta.values():pics[x['file']]=x['file']
def make(p,portable):
 d={k:('data:image/'+('jpeg' if k.endswith('.jpg')else 'webp' if k.endswith('.webp')else 'png')+';base64,'+base64.b64encode((r/k).read_bytes()).decode() if portable else k) for k in pics}
 p.write_text(template.replace('__MANIFEST__',json.dumps(m,ensure_ascii=False)).replace('__META__',json.dumps(meta)).replace('__PICS__',json.dumps(d)),encoding='utf-8')
make(r/'review.html',False)
if len(sys.argv)>1:make(Path(sys.argv[1]),True)
print('max refraction',maxshift,'distinct background pixels',max(diffs))
