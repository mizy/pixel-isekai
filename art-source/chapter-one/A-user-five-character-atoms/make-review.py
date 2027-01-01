"""Offline evidence from actual read-only factory samples and original user source atoms."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import io,base64,json,sys
R=Path(__file__).resolve().parent;REPO=R.parents[2];P=Path(sys.argv[1])
profiles=json.loads((R/'source/profiles.json').read_text());recipes=json.loads((R/'candidate-recipes.json').read_text())
mapping={'rosa':'tavern_singer','luna':'tower_scribe','vera':'market_perfumer','nico':'forest_scout','portal_bookbinder':'portal_keeper'}
raw=json.loads((P/'.frames.json').read_text());expressions=json.loads((P/'expression-frames.json').read_text())
names={p['id']:p['name']for p in profiles};D=['down','se','right','ne','up','nw','left','sw'];CN=['正面','斜前','侧面','斜后','背面','左斜后','左侧','左斜前']
def dec(s):return Image.open(io.BytesIO(base64.b64decode(s.split(',')[1]))).convert('RGBA')
def uri(i,size=None,q=86):
 i=i.copy()
 if size:i.thumbnail(size,Image.Resampling.LANCZOS)
 b=io.BytesIO();i.save(b,'WEBP',quality=q,method=4);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
# Body bottom labels belong to temporary host identities, not the user's 5 names. Crop away labels only.
def actor_crop(i):
 return i.crop((0,0,i.width,min(600,i.height)))
bounds=[actor_crop(dec(s)).getbbox()for k,v in raw.items()if k.endswith('-after') for g in v.values()for seq in g.values()for s in seq]
union=(min(b[0]for b in bounds)-4,min(b[1]for b in bounds)-4,max(b[2]for b in bounds)+4,max(b[3]for b in bounds)+4)
def native(s): return actor_crop(dec(s)).crop(union)
body={v:{a:{d:[uri(native(s),(220,320))for s in seq]for d,seq in ds.items()}for a,ds in raw[k+'-after'].items()}for k,v in mapping.items()}
portrait={mapping[k]:{m:[uri(dec(s).crop(dec(s).getbbox()),(280,280))for s in seq]for m,seq in ds.items()}for k,ds in expressions.items()}
atom={}
dirs=D[:5]
for slot,folder in [('face','faces'),('hair','hair'),('coat','coats'),('skirt','skirts'),('socks','socks'),('shoes','shoes')]:
 p=REPO/'art-source/actor-parts'/folder/'user-five-npc-atoms';atlas=Image.open(p.with_suffix('.png')).convert('RGBA')
 for a in json.loads(p.with_suffix('.json').read_text()):
  who=next(id for id,r in recipes.items()if r['slots'].get(slot)==a['id'])
  group={}
  for d in dirs:
   group[d]=[]
   for bone,v in a['views'][d].items():
    x,y,w,h=v['uv'];i=atlas.crop((x,y,x+w,y+h));group[d].append([bone,uri(i.crop(i.getbbox()),(150,150),94)])
  atom.setdefault(who,{})[slot]=group
data={'names':names,'body':body,'portrait':portrait,'atoms':atom,'dirs':D,'labels':CN}
fontpath='/System/Library/Fonts/Hiragino Sans GB.ttc'
def font(n):return ImageFont.truetype(fontpath,n,index=0)
# Candidate-only image at stable actual camera framing. Correct user-provided profile names are outside live temporary canvas labels.
W=2040;ROW=350;H=122+5*ROW+45
out=Image.new('RGB',(W,H),'#1b293a');dd=ImageDraw.Draw(out)
dd.text((20,12),'用户提供 · 五款角色原子包原生试穿',font=font(34),fill='#eaf2fb')
dd.text((20,65),'28 个候选原子 / 140 张真实来源方向 · 五向源 + 原生八向 · 非正式角色登记',font=font(19),fill='#a8bad0')
for j,d in enumerate(CN):dd.text((188+j*229+114,110),d,font=font(21),fill='#c8d9eb',anchor='mm')
for i,(host,uid) in enumerate(mapping.items()):
 y=122+i*ROW;dd.rounded_rectangle((12,y,W-12,y+ROW-8),radius=10,fill='#253449' if i%2==0 else '#213044')
 n=names[uid].split('·');dd.text((22,y+27),n[0],font=font(19),fill='#a8c3d9');dd.text((22,y+59),n[1],font=font(27),fill='#f0f5fb')
 for j,d in enumerate(D):
  im=native(raw[host+'-after']['idle'][d][1]);im.thumbnail((215,315),Image.Resampling.LANCZOS);out.paste(im,(188+j*229+(229-im.width)//2,y+15+(315-im.height)//2),im)
dd.text((20,H-34),'仅隔离工厂试穿、新增素材库候选；正式 NPC 配方未修改。单侧原稿标记仍受镜像运行时限制。',font=font(16),fill='#a5b8cf')
out.save(R/'preview'/'native-five-eight.png',optimize=True)
# Walking/running holdout contact sheet; all original samples from actual renderer.
out=Image.new('RGB',(W,122+5*ROW*2),'#1b293a');dd=ImageDraw.Draw(out)
dd.text((20,20),'五套候选 · 原生走 / 跑代表动作',font=font(32),fill='#eaf2fb')
for j,d in enumerate(CN):dd.text((188+j*229+114,105),d,font=font(21),fill='#c8d9eb',anchor='mm')
for i,(host,uid) in enumerate(mapping.items()):
 for k,a in enumerate(['walk','run']):
  y=122+(i*2+k)*ROW;dd.rectangle((12,y,W-12,y+ROW-6),fill='#253449' if k==0 else '#213044');dd.text((20,y+30),names[uid].split('·')[1],font=font(25),fill='#eaf2fb');dd.text((20,y+68),a,font=font(22),fill='#a8bad0')
  for j,d in enumerate(D):
   im=native(raw[host+'-after'][a][d][1]);im.thumbnail((215,315));out.paste(im,(188+j*229+(229-im.width)//2,y+15+(315-im.height)//2),im)
out.save(R/'preview'/'native-motion.png',optimize=True)
html='''<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>五款角色原子包 · 导入验收</title><style>body{background:#172333;color:#e8f0fa;margin:0;font:16px system-ui}main{max-width:1100px;margin:auto;padding:20px}h1{font-size:clamp(25px,4vw,38px)}p{color:#b4c6da;line-height:1.6}section{background:#24354a;border:1px solid #3b5068;border-radius:14px;padding:15px;margin:14px 0}.controls{display:flex;flex-wrap:wrap;gap:10px;align-items:center}select,button{font:inherit;padding:8px 10px;border-radius:8px;border:1px solid #597594;color:inherit;background:#334b66}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}.card{padding:8px;background:#1a293b;border-radius:9px;text-align:center}.card img{width:100%;height:240px;object-fit:contain}.cells{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}.cell{min-width:0;text-align:center;background:#1a293b;border-radius:8px;padding:4px}.cell img{max-width:100%;max-height:100px;object-fit:contain}.cell small{display:block;color:#b4c6da;overflow-wrap:anywhere}@media(max-width:500px){main{padding:8px}.card img{height:180px}section{padding:9px}.cell img{max-height:75px}}</style><main><h1>五款角色原子包 · 导入验收</h1><p>用户原包完整保留。28个实际候选 / 140真实方向 → 6张原生分类源页，服装按实际骨架拆件，白色假脸与导出描边修整。全部为候选，未添加正式NPC，未改现有游戏配方。</p><section><h2>原生八向试穿</h2><div class="controls"><label>动作 <select id="act"><option>idle</option><option>walk</option><option>run</option><option>greet</option></select></label><label>方向 <select id="dir"></select></label><button id="step">下一采样</button><button id="play">播放</button></div><div id="body" class="grid"></div></section><section><h2>原生对话表情</h2><div class="controls"><label>表情 <select id="mood"><option>speak</option><option>think</option><option>surprise</option></select></label><button id="stepP">下一采样</button></div><div id="portrait" class="grid"></div></section><section><h2>原子原生裁片 · 真五向</h2><label>角色 <select id="who"></select></label><div id="atoms"></div></section><p>原生全套试穿前后 960 帧、表情 75 帧。源图每方向154×256，未将上采样宣称为高清。非对称单侧标记在额外镜像方向会交换，待独立八向合同支持；诺兰衣料实际候选对男性挂点适配，原包生成版型与设计文案有差异，建议正式使用前审美确认。</p></main><script>const D=__DATA__,$=id=>document.getElementById(id);let f=1,pf=0,t=0;for(const [i,d]of D.dirs.entries())$('dir').add(new Option(D.labels[i],d));for(const [id,n]of Object.entries(D.names)){$('who').add(new Option(n,id));$('body').insertAdjacentHTML('beforeend',`<div class="card"><b>${n}</b><img id="${id}-body"></div>`);$('portrait').insertAdjacentHTML('beforeend',`<div class="card"><b>${n}</b><img id="${id}-portrait"></div>`)}function body(){for(const k of Object.keys(D.names))$(k+'-body').src=D.body[k][$('act').value][$('dir').value][f]}function pose(){for(const k of Object.keys(D.names))$(k+'-portrait').src=D.portrait[k][$('mood').value][pf]}function parts(){let a=D.atoms[$('who').value],slots={face:'脸型',hair:'发型',coat:'上装',skirt:'腰衣',socks:'腿部裤袜',shoes:'鞋靴'};$('atoms').innerHTML=Object.entries(a).map(([k,v])=>`<h3>${slots[k]}</h3><div class="cells">${D.dirs.slice(0,5).map((d,i)=>`<div class="cell"><small>${D.labels[i]}</small>${v[d].map(([b,s])=>`<img alt="${b}" src="${s}"><small>${b}</small>`).join('')}</div>`).join('')}</div>`).join('')}$('step').onclick=()=>{f=(f+1)%3;body()};$('stepP').onclick=()=>{pf=(pf+1)%5;pose()};$('play').onclick=()=>{if(t){clearInterval(t);t=0;$('play').textContent='播放'}else{t=setInterval(()=>{f=(f+1)%3;body()},250);$('play').textContent='暂停'}};$('act').onchange=$('dir').onchange=body;$('mood').onchange=pose;$('who').onchange=parts;body();pose();parts()</script></html>'''
(R/'review.html').write_text(html.replace('__DATA__',json.dumps(data,ensure_ascii=False,separators=(',',':'))))
print('review', (R/'review.html').stat().st_size, union)
