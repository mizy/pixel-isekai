"""Offline review with genuine studio samples, no runtime/registration claims."""
import base64,io,json,sys
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
root=Path(__file__).resolve().parent
tmp=Path(sys.argv[1])
fit=json.loads((tmp/'.frames.json').read_text())
mix=json.loads((tmp/'mix-frames.json').read_text())
dirs=['down','se','right','ne','up','nw','left','sw']
names={'rosa':'罗莎','vera':'薇拉','aila':'艾拉','lake_watcher':'缇雅'}
source_id=lambda a:'tiya' if a=='lake_watcher' else a
def raw_path(a,d,s):
 p=root/'atoms'/f'{source_id(a)}-{d}-{s}-bound.png'
 return p if p.exists() else root/'atoms'/f'{source_id(a)}-{d}-{s}-raw.png'
def dec(s):return Image.open(io.BytesIO(base64.b64decode(s.split(',')[1]))).convert('RGBA')
def uri(im,typ='WEBP'):
 b=io.BytesIO();im.save(b,typ,quality=84,method=4);return 'data:image/'+typ.lower()+';base64,'+base64.b64encode(b.getvalue()).decode()
# Identical common crop across each native clip (preserves exact positioning between sampled poses).
boxes=[]
for actor,acts in fit.items():
 for a,orient in acts.items():
  for d,seq in orient.items():
   for s in seq: boxes.append(dec(s).getbbox())
union=(min(b[0] for b in boxes)-6,min(b[1] for b in boxes)-6,max(b[2] for b in boxes)+6,max(b[3] for b in boxes)+6)
def de(s):
 im=dec(s).crop(union);im.thumbnail((230,330));return uri(im)
frames={k:{a:{d:[de(s) for s in seq] for d,seq in ds.items()} for a,ds in acts.items()} for k,acts in fit.items()}
mixes={k:{d:[de(s) for s in seq] for d,seq in ds.items()} for k,ds in mix.items()}
raw={a:{s:{d:uri(Image.open(raw_path(a,d,s)).convert('RGBA')) for d in dirs[:5]}for s in ['face','hair']}for a in names}
data={'native':frames,'mix':mixes,'raw':raw,'union':union,'names':names,'dirs':dirs}
# full montage in true direction order. All pixels below from native studio, never generated composite.
canvas=Image.new('RGB',(8*185,8*320),'#243042');draw=ImageDraw.Draw(canvas);font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',14)
for ri,(k,acts) in enumerate(frames.items()):
 for i,d in enumerate(dirs):
  im=dec(acts['idle'][d][1]);im.thumbnail((180,300));canvas.paste(im,(i*185+(185-im.width)//2,ri*320+16),im)
  draw.text((i*185+4,ri*320+2),k.replace('lake_watcher','tiya')+' / '+d,font=font,fill='white')
canvas.save(root/'preview'/'native-before-after-all-directions.jpg',quality=94)
canvas=Image.new('RGB',(8*175,16*280),'#243042');draw=ImageDraw.Draw(canvas)
for ri,(k,ds) in enumerate(mixes.items()):
 for i,d in enumerate(dirs):
  im=dec(ds[d][0]);im.thumbnail((170,265));canvas.paste(im,(i*175+(175-im.width)//2,ri*280+15),im)
  draw.text((i*175+3,ri*280),k.replace('lake_watcher','tiya').replace('-face-','/').replace('-hair','')+' '+d,font=font,fill='white')
canvas.save(root/'preview'/'native-sixteen-mixes.jpg',quality=94)
html='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>居民头部原子 · 五向与实际八向验证</title>
<style>body{margin:0;background:#151d2a;color:#e7edf6;font:16px system-ui}main{max-width:1150px;margin:auto;padding:24px}h1{font-size:clamp(24px,4vw,38px);margin:6px 0}p{color:#aab9cc;line-height:1.6}section{background:#233044;border:1px solid #3a4b63;border-radius:16px;padding:18px;margin:14px 0}h2{margin:0 0 14px;font-size:20px}.controls{display:flex;flex-wrap:wrap;gap:10px;align-items:center}button,select{font:inherit;color:inherit;padding:8px 12px;background:#34445d;border:1px solid #526e8a;border-radius:8px}button:focus-visible,select:focus-visible{outline:2px solid #66cfbc}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}.pair{display:flex;gap:4px;justify-content:center}.pair div{text-align:center;min-width:0;flex:1}.pair img{max-width:100%;height:clamp(130px,22vw,230px);object-fit:contain}.label{font-size:12px;color:#aab9cc}.raw{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px}.raw img{width:100%;aspect-ratio:1;object-fit:contain;background:#182233;border-radius:6px}.mix{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.mix div{text-align:center;font-size:12px}.mix img{width:100%;max-height:220px;object-fit:contain;background:#182233;border-radius:8px}#facts{font-size:13px;color:#aab9cc}@media(max-width:550px){main{padding:10px}section{padding:12px}.grid{grid-template-columns:1fr}.pair img{height:185px}}</style>
<main><h1>四名居民 · 独立脸型与发型</h1><p>真实原稿 40 个方向裁片，8 个可复用原子、两张分类原生图集。罗莎、薇拉、艾拉、缇雅各自恢复身份与职业辨识；候选仅替换 face / hair，不修改实际居民配置或游戏运行时代码。</p>
<section><h2>原生工厂：当前与候选对照</h2><div class="controls"><label>动作 <select id="action"><option>idle</option><option>walk</option><option>run</option><option>greet</option></select></label><label>方向 <select id="direction"></select></label><button id="prev">前一帧</button><button id="next">后一帧</button><button id="play">播放三采样</button><span id="frame" class="label">帧 1 / 3</span></div><div id="cards" class="grid"></div></section>
<section><h2>原子裁片 · 五个真实角度（近前长发绑定修形）</h2><label>角色 <select id="actor"></select></label><h3>脸型（无头发）</h3><div id="face" class="raw"></div><h3>发型（无皮肤）</h3><div id="hair" class="raw"></div><p class="label">顺序：正面 / 斜前 / 侧面 / 斜后 / 背面；其余三个方向由原生运行时镜像。</p></section>
<section><h2>独立复用 · 4 × 4 实际组合</h2><p>所有十六个组合均从工厂真实走路采样，展示不同脸与头发槽位可组合；非正式居民配方。</p><div id="mix" class="mix"></div></section><p id="facts"></p></main>
<script>const DATA=__DATA__;const $=x=>document.getElementById(x),CN=['正面','斜前','侧面','斜后','背面','左斜后','左侧','左斜前'];let f=1,t=0;
for(const [i,d] of DATA.dirs.entries())$('direction').add(new Option(CN[i],d));for(const [a,n] of Object.entries(DATA.names))$('actor').add(new Option(n,a));
function make(){for(const [a,name]of Object.entries(DATA.names)){$('cards').insertAdjacentHTML('beforeend',`<article><h3>${name}</h3><div class="pair"><div><img id="${a}-before"><div class="label">现有通用</div></div><div><img id="${a}-after"><div class="label">独立候选</div></div></div></article>`)}for(const k of Object.keys(DATA.mix)){$('mix').insertAdjacentHTML('beforeend',`<div><img id="${k}"><p>${k.split('-')[0]} 脸 + ${k.split('-')[2]} 发</p></div>`)}}
function update(){const a=$('action').value,d=$('direction').value;for(const k of Object.keys(DATA.native))$(k).src=DATA.native[k][a][d][f];for(const k of Object.keys(DATA.mix))$(k).src=DATA.mix[k][d][f%2];$('frame').textContent=`帧 ${f+1} / 3`}
function parts(){for(const s of ['face','hair'])$(s).innerHTML=DATA.dirs.slice(0,5).map((d,i)=>`<div><img alt="${CN[i]}" src="${DATA.raw[$('actor').value][s][d]}"><small>${CN[i]}</small></div>`).join('')}
$('next').onclick=()=>{f=(f+1)%3;update()};$('prev').onclick=()=>{f=(f+2)%3;update()};$('play').onclick=()=>{if(t){clearInterval(t);t=0;$('play').textContent='播放三采样'}else{t=setInterval(()=>{f=(f+1)%3;update()},240);$('play').textContent='暂停'}};
$('action').onchange=$('direction').onchange=update;$('actor').onchange=parts;make();update();parts();$('facts').textContent='实际原生采样：768 前后八向帧 + 256 独立混搭步行帧 = 1024；固定原生画布裁切范围 '+DATA.union.join(', ')+'。只读隔离验收，未经正式注册。';</script></html>'''
(root/'review.html').write_text(html.replace('__DATA__',json.dumps(data,ensure_ascii=False,separators=(',',':'))))
print(root/'review.html',(root/'review.html').stat().st_size,'union',union)
