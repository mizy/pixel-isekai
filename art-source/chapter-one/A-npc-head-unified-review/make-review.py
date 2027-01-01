"""One combined picture and offline review: 14 genuine atom crops and 7 real native candidates."""
import json,base64,io,sys
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
root=Path(__file__).resolve().parent;repo=root.parents[2]
male=Path(sys.argv[1]);female=Path(sys.argv[2]);unified=Path(sys.argv[3])
frames=json.loads((unified/'unified-frames.json').read_text());before={**json.loads((male/'.frames.json').read_text()),**json.loads((female/'.frames.json').read_text())}
names={'geln':'格伦 · 铁匠','balo':'巴洛 · 行商','pip':'老皮 · 酒客','rosa':'罗莎 · 旅店','vera':'薇拉 · 草药师','aila':'艾拉 · 冒险者','lake_watcher':'缇雅 · 湖畔'}
dirs=['down','se','right','ne','up','nw','left','sw'];labels=['正面','斜前','侧面','斜后','背面','左斜后','左侧','左斜前'];slots=['face','hair']
def dec(s):return Image.open(io.BytesIO(base64.b64decode(s.split(',')[1]))).convert('RGBA')
def uri(i,quality=84):
 b=io.BytesIO();i.save(b,'WEBP',quality=quality,method=4);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
# Exact published source pages, not fabricated rotations or composite art.
atoms={}
for slot,folder in [('face','faces'),('hair','hair')]:
 for stem in ['dot-adult-npc-heads','dot-female-npc-heads']:
  p=repo/'art-source/actor-parts'/folder/stem
  atlas=Image.open(p.with_suffix('.png')).convert('RGBA')
  for a in json.loads(p.with_suffix('.json').read_text()):
   v={};who=a['id'][4:-len(slot)-1];who='lake_watcher' if who=='tiya' else who
   for d in dirs[:5]:
    x,y,w,h=a['views'][d]['head']['uv'];i=atlas.crop((x,y,x+w,y+h));assert i.getbbox();v[d]=i.crop(i.getbbox())
   atoms.setdefault(who,{})[slot]=v
assert len(atoms)==7 and all(len(a)==2 for a in atoms.values())
W=2360;header=160;row=478;H=header+7*row+58;im=Image.new('RGB',(W,H),'#182231');draw=ImageDraw.Draw(im)
font='/System/Library/Fonts/Hiragino Sans GB.ttc'
def F(n):return ImageFont.truetype(font,n,index=0)
def put(i,rect):
 x,y,w,h=rect;i=i.copy();i.thumbnail((w,h),Image.Resampling.LANCZOS);im.paste(i,(x+(w-i.width)//2,y+(h-i.height)//2),i)
draw.text((32,22),'像素尽头 · 7 名居民脸型 / 发型五向原子',font=F(44),fill='#eef5ff')
draw.text((34,85),'14 个新增独立原子 · 70 张真实方向裁片 · 原生试穿前后 · 男 / 女素体独立，不增加正式 NPC 配方',font=F(23),fill='#b6c4d8')
draw.text((34,130),'角色 / 槽位',font=F(20),fill='#97adc8')
left=238;cw=316
for j,l in enumerate(labels[:5]):draw.text((left+j*cw+cw//2,136),l,font=F(24),fill='#e5eef8',anchor='mm')
draw.text((2050,136),'原生试穿 · 前 / 后',font=F(22),fill='#e5eef8',anchor='mm')
for r,(who,name) in enumerate(names.items()):
 y=header+r*row
 draw.rounded_rectangle((22,y,2338,y+row-10),radius=14,fill='#223146' if r%2==0 else '#1f2b3c')
 draw.rectangle((22,y+7,28,y+row-17),fill='#bc9572' if r<3 else '#9ebbd6')
 draw.text((42,y+24),name,font=F(25),fill='#f3f6fa')
 draw.text((42,y+102),'脸型',font=F(22),fill='#e7c390');draw.text((42,y+131),'无头发',font=F(15),fill='#a9bdd4')
 draw.text((42,y+334),'发型',font=F(22),fill='#94d0c4');draw.text((42,y+363),'无脸部',font=F(15),fill='#a9bdd4')
 for j,d in enumerate(dirs[:5]):
  x=left+j*cw
  for k,slot in enumerate(slots):
   draw.rounded_rectangle((x+5,y+k*228+8,x+cw-8,y+k*228+224),radius=8,fill='#172333')
   put(atoms[who][slot][d],(x+14,y+k*228+12,cw-28,207))
 for j,v in enumerate(['before','after']):
  d=before[who+'-'+v]['idle']['down'][1];i=dec(d);i=i.crop(i.getbbox())
  put(i,(1826+j*250,y+35,245,row-80))
  draw.text((1948+j*250,y+row-23),('现有','候选')[j],font=F(19),fill=('#b0bfce','#8ee1cd')[j],anchor='mm')
draw.text((33,H-42),'当前总计划 60/60：之前 46 个装备 + 此 14 个脸发。已逐批真实八向动作、25 组独立混搭与 4 页合并验收；候选未写正式 cast。',font=F(18),fill='#b6c4d8')
out=root/'preview'/'all-14-five-view.png';im.save(out,optimize=True)
# Cache actual current native all-four-page frames in one portable review, separate source textures preserved.
bounds=[dec(s).getbbox() for group in frames.values() for act in group.values() for ds in act.values() for s in ds]
union=(min(b[0] for b in bounds)-6,min(b[1] for b in bounds)-6,max(b[2] for b in bounds)+6,max(b[3] for b in bounds)+6)
def compact(s):
 i=dec(s).crop(union);i.thumbnail((220,330));return uri(i)
data={'names':names,'dirs':dirs,'labels':labels,'frames':{a:{act:{d:[compact(s) for s in ds] for d,ds in g.items()}for act,g in actgroup.items()} for a,actgroup in frames.items()},'atoms':{who:{slot:{d:uri(i,92) for d,i in ds.items()}for slot,ds in sl.items()}for who,sl in atoms.items()},'before':{a:{d:compact(before[a+'-before']['idle'][d][1]) for d in dirs}for a in names}}
html='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>14个脸型发型原子 · 统一验收</title><style>body{margin:0;background:#172231;color:#edf4fc;font:16px system-ui}main{max-width:1060px;margin:auto;padding:20px}h1{font-size:clamp(24px,4vw,36px)}p{color:#b0bfd3;line-height:1.6}section{background:#243349;border:1px solid #3b4b63;border-radius:14px;margin:14px 0;padding:16px}.controls{display:flex;align-items:center;flex-wrap:wrap;gap:10px}button,select{font:inherit;color:inherit;background:#334964;border:1px solid #597493;border-radius:8px;padding:8px 10px}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.card{background:#172333;border-radius:10px;padding:8px;text-align:center}.pair{display:flex;gap:4px}.pair img{width:50%;height:210px;object-fit:contain}small{color:#b0bfd3}.atoms{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}.atoms div{min-width:0}.atoms img{width:100%;aspect-ratio:1;object-fit:contain;background:#172333;border-radius:6px}@media(max-width:480px){main{padding:10px}.cards{grid-template-columns:1fr}.pair img{height:180px}section{padding:10px}}</style><main><h1>14个独立脸发原子：统一验收</h1><p>7位居民真实五向分件与工厂运行时八向。项目已完成计划 60/60；此轮 14 个新原子。4 个新分类源页同时加载；动作仅采样，不代替正式动画或注册。</p><section><h2>原生真实试穿前后</h2><div class="controls"><label>当前动作 <select id="act"><option>idle</option><option>walk</option></select></label><label>方向 <select id="dir"></select></label><button id="frame">切换采样</button><button id="play">播放</button></div><p><small>左侧现有静态 idle 对照，右侧候选 native 当前动作。</small></p><div id="cards" class="cards"></div></section><section><h2>独立脸发原子 · 五向</h2><label>角色 <select id="who"></select></label><h3>脸型</h3><div id="face" class="atoms"></div><h3>发型</h3><div id="hair" class="atoms"></div></section><p>男性3×3、女性4×4真实配方组合共25；前后1344帧、混搭400帧、统一224帧，共1968次原生采样。正式配方待主对话接入。</p></main><script>const D=__DATA__,$=id=>document.getElementById(id);let f=0,t=0;for(const [i,d]of D.dirs.entries())$('dir').add(new Option(D.labels[i],d));for(const [a,n]of Object.entries(D.names)){$('who').add(new Option(n,a));$('cards').insertAdjacentHTML('beforeend',`<div class="card"><b>${n}</b><div class="pair"><img id="${a}-before"><img id="${a}-after"></div><small>现有 / 候选</small></div>`)}function draw(){let d=$('dir').value,a=$('act').value;for(const k of Object.keys(D.names)){$(k+'-before').src=D.before[k][d];$(k+'-after').src=D.frames[k][a][d][f]}}function parts(){for(const s of ['face','hair'])$(s).innerHTML=D.dirs.slice(0,5).map((d,i)=>`<div><img alt="${D.labels[i]}" src="${D.atoms[$('who').value][s][d]}"><small>${D.labels[i]}</small></div>`).join('')}function step(){f=1-f;draw()}$('frame').onclick=step;$('play').onclick=()=>{if(t){clearInterval(t);t=0;$('play').textContent='播放'}else{t=setInterval(step,300);$('play').textContent='暂停'}};$('act').onchange=$('dir').onchange=draw;$('who').onchange=parts;draw();parts();</script></html>'''
(root/'review.html').write_text(html.replace('__DATA__',json.dumps(data,ensure_ascii=False,separators=(',',':'))))
print('unified review',out,out.stat().st_size,(root/'review.html').stat().st_size,'union',union)
