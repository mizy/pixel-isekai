"""Portable visual receipt; all body pixels are actual source captures, never synthetic rig mockups."""
from pathlib import Path
from PIL import Image,ImageDraw
import json,base64,io,sys,hashlib
r=Path(__file__).parent;pr=r/'preview';pr.mkdir(exist_ok=True)
def uri(b,typ):return 'data:image/'+typ+';base64,'+base64.b64encode(b).decode()
def webp(im,q=88):
 b=io.BytesIO();im.save(b,'WEBP',quality=q,method=4);return b.getvalue()
def loadframe(s):return Image.open(io.BytesIO(base64.b64decode(s.split(',')[1]))).convert('RGBA')
def data(path,q=86,limit=None):
 im=Image.open(path).convert('RGBA')
 if limit:im.thumbnail(limit,Image.Resampling.LANCZOS)
 return uri(webp(im,q),'webp')
sources={p.stem:data(p,92,(1600,1000)) for p in sorted((r/'source').glob('*.png'))}
mani=json.loads((r/'asset-manifest.json').read_text());bind=json.loads((r/'bindings.json').read_text())
raw_items={}
for t in mani['items']:raw_items[t['id']]=data(r/t['raw'],93)
full=json.loads((r/'.frames.json').read_text());mix=json.loads((r/'.mix-frames.json').read_text());motion=json.loads((r/'.motion-frames.json').read_text())
# crop with the same union across before/after, directions and animated frames; no per-frame recentering
allsets=[full,mix,motion]; bounds=[];count=0
for f in allsets:
 for k,acts in f.items():
  for a,dirs in acts.items():
   for d,seq in dirs.items():
    for s in seq:
     im=loadframe(s);bb=im.getbbox();assert bb is not None
     bounds.append(bb);count+=1
union=[min(b[0] for b in bounds),min(b[1] for b in bounds),max(b[2] for b in bounds),max(b[3] for b in bounds)]
assert union[0]>0 and union[1]>0 and union[2]<1080 and union[3]<680,union
crop=[max(0,union[0]-12),max(0,union[1]-8),min(1080,union[2]+12),min(680,union[3]+8)]
def frame(s):
 im=loadframe(s).crop(crop);im.thumbnail((220,310),Image.Resampling.LANCZOS);return uri(webp(im,77),'webp')
def convert(f):return {k:{a:{d:[frame(s) for s in seq] for d,seq in dirs.items()}for a,dirs in acts.items()}for k,acts in f.items()}
payload={'full':convert(full),'mix':convert(mix),'motion':convert(motion),'sources':sources,'items':raw_items,
 'rawMeta':mani['items'],'counts':{'frames':count,'original':sum(1 for _ in mani['items']),'bindings':len(bind['bindings']),'groups':sum(len(c['countsAsNew']) for c in mani['candidates']),'crop':crop,'union':union}}
for k in ['geln','balo','pip']:
 out=Image.new('RGBA',(8*180,320),'#1e293b')
 for i,d in enumerate(['down','se','right','ne','up','nw','left','sw']):
  im=loadframe(full[k+'-after']['idle'][d][1]).crop(crop);im.thumbnail((175,315));out.alpha_composite(im,(i*180+(180-im.width)//2,0))
 out.save(pr/f'{k}-eight-directions.webp','WEBP',lossless=True)
html='''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>像素尽头 · NPC 装备原子 01</title><style>
*{box-sizing:border-box}body{margin:0;background:#111923;color:#e8e8e3;font:15px/1.55 system-ui,sans-serif}header,main{max-width:1220px;margin:auto;padding:25px 20px}header{border-bottom:1px solid #344157}h1{font-size:clamp(25px,4vw,43px);margin:0 0 8px;letter-spacing:.02em}h2{margin:0 0 10px;color:#f3d29a}h3{margin:6px 0}.tag{background:#243c39;color:#a6ead3;padding:4px 9px;border-radius:5px;font-size:12px}.note{color:#aebccd}.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}button,select{font:inherit;color:#f0f2f4;background:#253143;border:1px solid #58677c;border-radius:7px;padding:8px 12px;cursor:pointer}button.active{background:#aa8143;color:#101217;border-color:#e8c083}section{padding:20px;margin:15px 0;background:#1b2635;border:1px solid #435166;border-radius:12px}.compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.panel{background:#111d29;border:1px solid #40546b;border-radius:9px;text-align:center;padding:8px;min-width:0}.panel img{display:block;max-width:100%;height:clamp(220px,42vw,430px);object-fit:contain;margin:auto}.eight{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:5px;margin-top:12px}.eight img{width:100%;height:145px;object-fit:contain;display:block}.eight button{padding:5px}.atlas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.atlas img{width:100%;height:auto;display:block;background:#192332}.tilegrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(108px,1fr));gap:8px}.tile{padding:7px;border:1px solid #4a5c72;background:#131c28;border-radius:5px;text-align:center;font-size:11px;overflow-wrap:anywhere}.tile img{height:92px;width:100%;object-fit:contain}.foot{font-size:12px;color:#b2bdc6}@media(max-width:620px){header,main{padding:12px}section{padding:12px}.eight{grid-template-columns:repeat(4,minmax(0,1fr))}.eight img{height:112px}.atlas{grid-template-columns:1fr}.panel img{height:clamp(210px,67vw,340px)}}
</style></head><body><header><span class="tag">原子资产供应 · 候选证据</span><h1>第一批 NPC 职业换装</h1><p>铁匠格伦、行商巴洛、酒客老皮；真正的原画、独立衣裤靴与当前角色工厂实际采样。十组新装备原子，95 个独立原稿部件，138 个骨骼绑定条目。另有芬、巴洛混搭试穿。未正式登记，当前角色工厂的默认面貌不在本轮装备改动内。</p></header><main>
<section><h2>当前角色 · 真实八向对照</h2><div id="actors" class="row"></div><p id="roleNote" class="note"></p><div class="row"><label>动作 <select id="action"></select></label><label>方向 <select id="dir"></select></label><label>采样帧 <select id="frame"><option value="0">0%</option><option selected value="1">43%</option><option value="2">78%</option></select></label><button id="play">右前连续试穿 · 播放</button><button id="stop">停止</button></div><p id="mode" class="note"></p><div class="compare"><div class="panel"><h3>原搭配</h3><img id="before" alt="实际原搭配"></div><div class="panel"><h3>候选装备</h3><img id="after" alt="实际候选"></div></div><div id="eight" class="eight"></div></section>
<section><h2>组合复用试穿</h2><p class="note">标准男性芬：老皮上装＋格伦裤＋巴洛鞋。壮硕巴洛：格伦上装/围裙＋巴洛裤＋老皮鞋。仅验证可重组，不是正式角色新搭配。</p><div class="row"><button data-mix="ranger">男性芬</button><button data-mix="balo">壮硕巴洛</button><label>动作 <select id="mixAction"><option value="idle">待机</option><option value="walk">步行</option></select></label></div><div class="eight" id="mixEight"></div></section>
<section><h2>高清原始图集</h2><p class="note">源图真正五个方向；其余三向通过对称镜像。以下为缩放显示的原图，仓库保留全尺寸 PNG。</p><div id="atlas" class="atlas"></div></section>
<section><h2>独立部件</h2><p class="note">袖、裤腿、鞋、围裙分开。下装的正/背整腿与腰衣属于真实源图派生；不额外凑计数。</p><div id="parts" class="tilegrid"></div></section><footer class="foot" id="foot"></footer></main><script>
const P=__PAYLOAD__;const dirs=['down','se','right','ne','up','nw','left','sw'],names=['下','右下','右','右上','上','左上','左','左下'],actors={geln:'铁匠·格伦',balo:'行商·巴洛',pip:'酒客·老皮'},actions={idle:'待机',walk:'行走',run:'跑步',greet:'招手'},notes={geln:'围裙胸片、双袖、皮围裙、粗布裤和耐热工靴。保持当前工作台已有头部。',balo:'刺绣旅行马甲、独立袖、行旅裤、皮短靴。同料腰片派生。',pip:'夹棉旧马甲、补缀袖、松软羊毛长裤、柔底鞋。同料腰衣派生。'};const $=(id)=>document.getElementById(id);let actor='geln',mixActor='ranger',timer=null;
function opt(el,values,labels){el.replaceChildren(...values.map((v,i)=>{let e=document.createElement('option');e.value=v;e.textContent=labels[i];return e}))}
function stop(){if(timer!==null){clearInterval(timer);timer=null}$('mode').textContent='实际采样帧 · 不是重画动画';}
function grid(container,seqs,click){container.replaceChildren(...dirs.map((d,i)=>{const b=document.createElement('button'),im=new Image();im.src=seqs[d][1];im.alt=names[i];b.append(im,names[i]);b.onclick=()=>click?.(d);return b}))}
function render(){stop();const a=$('action').value,d=$('dir').value,i=+$('frame').value;const fa=P.full[actor+'-after'][a],fb=P.full[actor+'-before'][a];$('before').src=fb[d][i];$('after').src=fa[d][i];grid($('eight'),fa,d=>{$('dir').value=d;render()});$('roleNote').textContent=notes[actor]}
function setActor(k){actor=k;for(let b of $('actors').children)b.classList.toggle('active',b.dataset.actor===k);opt($('action'),Object.keys(P.full[k+'-after']),Object.keys(P.full[k+'-after']).map(a=>actions[a]));$('dir').value='se';render()}
for(let k in actors){let b=document.createElement('button');b.textContent=actors[k];b.dataset.actor=k;b.onclick=()=>setActor(k);$('actors').append(b)}
opt($('dir'),dirs,names);for(let id of ['action','dir','frame'])$(id).onchange=render;
$('play').onclick=()=>{stop();let a=$('action').value;if(!P.motion[actor+'-after'][a])a='walk';$('action').value=a;$('dir').value='se';const seq=P.motion[actor+'-after'][a].se;$('before').src=P.full[actor+'-before'][a].se[1];let n=0;$('mode').textContent='右前方向 · '+seq.length+' 个实际原生连续采样帧；左侧原搭配静帧';timer=setInterval(()=>{$('after').src=seq[n++%seq.length]},90);};$('stop').onclick=render;
for(let b of document.querySelectorAll('[data-mix]'))b.onclick=()=>{mixActor=b.dataset.mix;refreshMix()};$('mixAction').onchange=refreshMix;
function refreshMix(){grid($('mixEight'),P.mix[mixActor+'-after'][$('mixAction').value])}refreshMix();
for(let [k,v] of Object.entries(P.sources)){const a=document.createElement('div');let im=new Image();im.src=v;im.alt=k;a.append(im,k);$('atlas').append(a)}for(let t of P.rawMeta){let e=document.createElement('div');e.className='tile';let im=new Image();im.src=P.items[t.id];im.alt=t.id;e.append(im,t.id,' · '+t.rawSize.join('×'));$('parts').append(e)}$('foot').textContent='实际角色工厂采样合计 '+P.counts.frames+' 帧，原始画布非裁边 '+P.counts.union.join(',')+'。预览图压缩，仓库原稿与绑定 PNG 保留透明原像素。候选验证不等于生产登记或剧情动作验收。';setActor('geln');
</script></body></html>'''
(r/'review.html').write_text(html.replace('__PAYLOAD__',json.dumps(payload,ensure_ascii=False,separators=(',',':'))))
(pr/'preview-manifest.json').write_text(json.dumps(payload['counts'],ensure_ascii=False,indent=2)+'\n')
print('preview', (r/'review.html').stat().st_size, payload['counts'])
