"""Native current shared assembly factory evidence. Use direct canvas-pixel
samples and lossless originals, no simulated movement or body art generation."""
from pathlib import Path
from PIL import Image,ImageDraw
import json,base64,io,sys,math
r=Path(__file__).parent;data=json.loads((r/'.frames.json').read_text());man=json.loads((r/'asset-manifest.json').read_text());dirs=['down','se','right','ne','up','nw','left','sw'];actions=['idle','run','cut0','cast'];hats=[x['id'] for x in man['candidates']]
paths=set();meta={'dirs':dirs,'actions':actions,'groups':{}}
def im(b):return Image.open(io.BytesIO(base64.b64decode(b.split(',')[1]))).convert('RGBA')
bbs=[im(x).getbbox() for v in data.values() for ar in v.values() for x in(ar if isinstance(ar,list) else [z for ls in ar.values() for z in ls])]
u=[min(x[0] for x in bbs),min(x[1] for x in bbs),max(x[2] for x in bbs),max(x[3] for x in bbs)]
assert len(bbs)==1856,len(bbs)
assert u[0]>1 and u[1]>1 and u[2]<1079 and u[3]<679,u
crop=[u[0]-6,max(0,u[1]-6),u[2]+6,min(680,u[3]+6)]
scale=.53;w,h=[round((crop[i+2]-crop[i])*scale)for i in range(2)];meta['size']=[w,h];meta['crop']=crop;meta['displayScale']='53% directly from actual native canvas crop, source PNG untouched'
def actual(b):
 return im(b).crop(crop).resize((w,h),Image.Resampling.LANCZOS)
def atlas(name,seq,cols):
 out=Image.new('RGBA',(w*cols,h*math.ceil(len(seq)/cols)))
 for i,b in enumerate(seq):out.paste(actual(b),(i%cols*w,i//cols*h))
 p='preview/'+name+'.webp';out.save(r/p,quality=85,method=4,alpha_quality=100,exact=True);paths.add(p)
 assert Image.open(r/p).convert('RGBA').getchannel('A').tobytes()==out.getchannel('A').tobytes()
 return dict(file=p,cols=cols,count=len(seq),size=[w,h])
for key,v in data.items():
 meta['groups'][key]={}
 for a in actions:meta['groups'][key][a]=atlas(key+'-'+a,[b for d in dirs for b in v[a][d]],3)
 for a in ['idle','run']:
  if 'motion-'+a in v:meta['groups'][key]['motion-'+a]=atlas(key+'-motion-'+a,v['motion-'+a],5)
# Actual five source views and eight displayed orientations of the navy hairstyle.
meta['contact']={}
for body in ['male','female']:
 for hat in hats:
  key=body+'--'+hat+'--navy';out=Image.new('RGBA',(8*150,265),'#263b43')
  for j,d in enumerate(dirs):
   q=actual(data[key]['idle'][d][1]);q.thumbnail((144,257),Image.Resampling.LANCZOS);out.alpha_composite(q,(j*150+(150-q.width)//2,(265-q.height)//2))
  p='preview/'+body+'-'+hat+'-eight.png';out.save(r/p);paths.add(p);meta['contact'][body+'--'+hat]=p
for q in man['items']:paths.update([q['raw'],q['art4x']])
(r/'preview-manifest.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
report=json.loads((r/'preview/fit-report.json').read_text());report['nativeCanvas']=dict(samples=len(bbs),unionAlphaBounds=u,size=[1080,680],allInside=True,crop=crop);(r/'preview/fit-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
template='''<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>高清头部装备 · 共用男女试穿</title><style>
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#14212b;color:#f0ede2;font:15px/1.5 system-ui,sans-serif}main{max-width:1120px;margin:auto;padding:24px 18px}h1{font-size:clamp(27px,4vw,42px);line-height:1.2;margin:6px 0}h2{margin:7px 0}p{color:#c0cbd0;margin:6px 0 12px}.eye{color:#cbbd89;font-size:12px;font-weight:700;letter-spacing:.13em}.grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:12px}.panel{background:#263b47;border:1px solid #54717c;border-radius:12px;padding:13px;min-width:0}.stage{display:grid;place-items:center;min-height:380px;background:radial-gradient(ellipse,#3b5963,#1d343e);border-radius:8px}.stage canvas{height:365px;max-width:100%;object-fit:contain}.row{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin:8px 0}button,select{font:inherit;background:#365362;border:1px solid #6a8791;color:#edf0e7;padding:8px 10px;border-radius:7px;cursor:pointer}button[aria-pressed=true]{background:#d2d9b2;color:#26373a}button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid #e9cc8b;outline-offset:3px}.contact{width:100%;display:block;background:#1d333d;border-radius:8px;cursor:zoom-in;margin-top:9px}.grid2{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px}.atom{background:#283e48;border:1px solid #4f707e;border-radius:7px;padding:8px;min-width:0;text-align:center}.atom img{width:100%;height:105px;object-fit:contain;cursor:zoom-in}.atom small{display:block;color:#c0d0d5}.note{border-left:3px solid #cbbe8a;padding-left:9px}.codes{color:#a8d8c1;font-size:13px}dialog{background:#293d48;color:#eee;border:1px solid #7897a0;border-radius:9px;max-width:95vw}dialog img{display:block;max-width:86vw;max-height:75vh;object-fit:contain;margin:8px auto}dialog::backdrop{background:#041315eb}@media(max-width:700px){main{padding:15px 10px}.grid{grid-template-columns:1fr}.grid2{grid-template-columns:repeat(3,minmax(0,1fr))}.stage{min-height:330px}.stage canvas{height:310px}.atom img{height:88px}.panel{padding:10px}}
</style><main><div class="eye">PIXEL ISEKAI / UNIFIED WARDROBE CANDIDATES</div><h1>星雨、山脊、沙行与工匠</h1><p>4个独立帽/护目镜装备原子，20张高分辨率透明五向原稿。当前主会话新的男女共用拼装工作台真实试穿，使用同一套素材及归一挂点；男性实际系数来自共享渲染器，不复制全头。仅候选预览，不正式登记。</p><div class="grid"><section class="panel"><h2>真实统一拼装实时预览</h2><div class="stage"><canvas id="avatar"></canvas></div><div class="row"><label>体型 <select id="body"><option value="male">标准男性</option><option value="female">标准女性</option></select></label><label>发型 <select id="hair"><option value="navy">深蓝短发</option><option value="bob">栗色短发</option></select></label></div><div class="row"><label>头部装备 <select id="hat"><option value="starfall-mage">星雨法帽</option><option value="ridgeguard-helm">山脊卫兵轻盔</option><option value="wayfarer-turban">沙行旅巾</option><option value="artificer-goggles">工匠护目镜</option></select></label></div><div class="row"><label>方向 <select id="dir"><option value="down">正面</option><option value="se">右前</option><option value="right">右侧</option><option value="ne">右后</option><option value="up">背面</option><option value="nw">左后</option><option value="left">左侧</option><option value="sw">左前</option></select></label><label>动作 <select id="action"><option value="idle">待机</option><option value="run">奔跑</option><option value="cut0">横斩</option><option value="cast">施法</option></select></label></div><div class="row"><button id="motion" aria-pressed="false">右前真实连续帧</button><button id="play" aria-pressed="true">播放 / 暂停</button><input id="seek" type="range" min="0" max="2" value="0" aria-label="相位"><span id="phase">0%</span></div><p class="codes">男女 × 4件帽 × 2种发型 × 8向 × 4动作，相位可独立选择；深蓝发型右前待机/跑步有连续真实样本。</p></section><section class="panel"><h2>五源 · 八向真实效果</h2><p>切换装备与体型，以下八向来自当前实际原生画布（5个原创角度，现有工厂镜像另外3向）。点击可放大。</p><img id="maleContact" class="contact" alt="男性真实八向"><p>标准男性</p><img id="femaleContact" class="contact" alt="女性真实八向"><p>标准女性</p><p class="note">上身沿用当前主会话罗兰/米拉已有搭配，只替换头部装备及发型。头部素材由原始空件生成；显示证据直接从原生画布53%采样，高质量色彩WebP、完整透明度。</p></section></div><h2>真实独立透明源 · 20 个方向图</h2><div id="atoms"></div></main><dialog id="zoom"><button id="close">关闭</button><img alt="高清原始透明件或实际八向"></dialog><script>
const M=__META__,A=__MAN__,P=__PICS__,$=q=>document.querySelector(q),c=$('#avatar'),ctx=c.getContext('2d'),cache={};c.width=M.size[0];c.height=M.size[1];let active=0,playing=true,continuous=false,loaded=null,token=0;
const load=p=>cache[p]??=new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=no;i.src=P[p]||p});function zoom(path){$('#zoom img').src=P[path]||path;$('#zoom').showModal()}
function contacts(){for(const b of ['male','female']){const p=M.contact[b+'--'+$('#hat').value];$('#'+b+'Contact').src=P[p];$('#'+b+'Contact').onclick=()=>zoom(p)}}
const cn={down:'正面',se:'右前',right:'右侧',ne:'右后',up:'背面'};for(const a of A.candidates){let sec=document.createElement('section');sec.innerHTML='<h3>'+a.name+'</h3><div class="grid2"></div>';$('#atoms').append(sec);for(const item of A.items.filter(i=>i.set===a.id)){let el=document.createElement('article');el.className='atom';el.innerHTML='<img alt="'+a.name+' '+cn[item.view]+'"><small>'+cn[item.view]+' · '+item.sourceSize.join('×')+'px</small>';el.firstChild.src=P[item.art4x];el.firstChild.onclick=()=>zoom(item.raw);sec.lastChild.append(el)}}
const key=()=>['body','hat','hair'].map(x=>$('#'+x).value).join('--');
async function change(){let k=key(),a=$('#action').value,d=$('#dir').value,tk=++token;let can=M.groups[k]['motion-'+a]&&d==='se';$('#motion').disabled=!can;if(!can)continuous=false;$('#motion').setAttribute('aria-pressed',String(continuous));let f=M.groups[k][continuous?'motion-'+a:a],im=await load(f.file);if(tk!==token)return;let n=continuous?20:3;loaded={f,im,n,i:continuous?0:M.dirs.indexOf(d)};active=Math.min(active,n-1);$('#seek').max=n-1;draw();document.body.dataset.ready='true'}
function draw(){if(!loaded)return;let {f,im,n,i}=loaded,w=M.size[0],h=M.size[1],idx=i*n+active;ctx.clearRect(0,0,w,h);ctx.drawImage(im,idx%f.cols*w,Math.floor(idx/f.cols)*h,w,h,0,0,w,h);$('#seek').value=active;$('#phase').textContent=Math.round(active/(n-1)*100)+'%';c.dataset.combo=key();c.dataset.action=$('#action').value;c.dataset.dir=$('#dir').value;c.dataset.phase=active;c.dataset.continuous=String(continuous)}
for(const id of ['body','hat','hair','dir','action'])$('#'+id).onchange=()=>{active=0;contacts();change()};$('#motion').onclick=()=>{continuous=!continuous;active=0;change()};$('#play').onclick=()=>{playing=!playing;$('#play').setAttribute('aria-pressed',String(playing))};$('#seek').oninput=()=>{playing=false;$('#play').setAttribute('aria-pressed','false');active=+$('#seek').value;draw()};$('#close').onclick=()=>$('#zoom').close();setInterval(()=>{if(playing&&loaded){active=(active+1)%loaded.n;draw()}},85);contacts();change();
</script></html>'''
def make(dest,portable):
 pics={}
 for p in sorted(paths):
  if not portable:pics[p]=p;continue
  if p.endswith('.png'):
   s=Image.open(r/p).convert('RGBA');buf=io.BytesIO();s.save(buf,format='WEBP',lossless=True,method=3,exact=True);content=buf.getvalue();assert Image.open(io.BytesIO(content)).convert('RGBA').tobytes()==s.tobytes()
  else:content=(r/p).read_bytes()
  pics[p]='data:image/webp;base64,'+base64.b64encode(content).decode()
 dest.write_text(template.replace('__META__',json.dumps(meta)).replace('__MAN__',json.dumps(man,ensure_ascii=False)).replace('__PICS__',json.dumps(pics)),encoding='utf-8')
make(r/'review.html',False);make(Path(sys.argv[1]),True);print('native canvas',len(bbs),u,'portable bytes',Path(sys.argv[1]).stat().st_size)
