"""Encode actual sampled native canvases, only directly resampled and cropped."""
from pathlib import Path
from PIL import Image
import json,base64,io,sys,math
r=Path(__file__).parent;f=json.loads((r/'.frames.json').read_text());man=json.loads((r/'asset-manifest.json').read_text());dirs=['down','se','right','ne','up','nw','left','sw'];actions=['idle','run','cut0'];paths=set();meta={'dirs':dirs,'actions':actions,'groups':{}}
def im(b):return Image.open(io.BytesIO(base64.b64decode(b.split(',')[1]))).convert('RGBA')
bounds=[im(x).getbbox() for v in f.values() for a,ds in v.items() for x in (ds if isinstance(ds,list) else [z for d,ls in ds.items() for z in ls])]
assert len(bounds)==696
u=[min(x[0] for x in bounds),min(x[1] for x in bounds),max(x[2] for x in bounds),max(x[3] for x in bounds)]
assert u[0]>0 and u[1]>0 and u[2]<1080 and u[3]<680,u
crop=[max(0,u[0]-12),max(0,u[1]-12),min(1080,u[2]+12),min(680,u[3]+12)];meta['crop']=crop
scale=.60;w,h=[round((crop[i+2]-crop[i])*scale) for i in range(2)];meta['size']=[w,h];meta['displayScale']='60% directly resampled native canvas crop, source untouched'
def actual(b):return im(b).crop(crop).resize((w,h),Image.Resampling.LANCZOS)
def atlas(name,seq,cols):
 out=Image.new('RGBA',(cols*w,math.ceil(len(seq)/cols)*h))
 for i,b in enumerate(seq):out.paste(actual(b),(i%cols*w,i//cols*h))
 file='preview/'+name+'.webp';out.save(r/file,quality=86,method=4,alpha_quality=100,exact=True);paths.add(file)
 assert Image.open(r/file).convert('RGBA').getchannel('A').tobytes()==out.getchannel('A').tobytes()
 return dict(file=file,cols=cols,count=len(seq),size=[w,h])
for key,v in f.items():
 meta['groups'][key]={}
 for a in actions:meta['groups'][key][a]=atlas(key+'-'+a,[b for d in dirs for b in v[a][d]],3)
 for a in actions:
  if 'motion-'+a in v:meta['groups'][key]['motion-'+a]=atlas(key+'-motion-'+a,v['motion-'+a],5)
for key in ['dawnsteel--dawnsteel--dawnsteel','duskleaf--duskleaf--duskleaf']:
 c=Image.new('RGBA',(8*150,255),'#1a2933')
 for j,d in enumerate(dirs):
  q=actual(f[key]['idle'][d][1]);q.thumbnail((144,247),Image.Resampling.LANCZOS);c.alpha_composite(q,(j*150+(150-q.width)//2,(255-q.height)//2))
 name='preview/'+key+'-eight.png';c.save(r/name);paths.add(name);meta['groups'][key]['eight']=name
for i in man['items']:paths.update([i['raw'],i['art4x']])
(r/'preview-manifest.json').write_text(json.dumps(meta,indent=2)+'\n')
report=json.loads((r/'preview/fit-report.json').read_text());report['canvasGeometry']=dict(samples=len(bounds),unionAlphaBounds=u,nativeCanvas=[1080,680],crop=crop,allInside=True);(r/'preview/fit-report.json').write_text(json.dumps(report,indent=2)+'\n')
template='''<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>晨钢与暮叶 · 男性装备原子</title><style>
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#121c27;color:#eef0eb;font:15px/1.5 system-ui,sans-serif}main{max-width:1120px;margin:auto;padding:25px 18px}.eye{font-size:12px;color:#a9d4da;font-weight:700;letter-spacing:.13em}h1{margin:7px 0;font-size:clamp(26px,4vw,41px);line-height:1.18}h2{margin:7px 0}p{color:#b7c6ce;margin:5px 0 12px}.grid{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:12px}.panel{background:#20313e;border:1px solid #496878;border-radius:13px;padding:13px;min-width:0}.stage{display:grid;place-items:center;min-height:360px;background:radial-gradient(ellipse,#435d6b,#253846);border-radius:8px}.stage canvas{height:350px;max-width:100%;object-fit:contain}.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:9px}button,select{font:inherit;border:1px solid #698999;border-radius:7px;color:#f1f5fa;background:#354f60;padding:8px 10px;cursor:pointer}button[aria-pressed=true]{background:#b9dcd8;color:#213237}.contact{width:100%;border:1px solid #5b776f;border-radius:8px;cursor:zoom-in;display:block;margin-top:6px}.atom-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-bottom:12px}.atom{background:#243746;border:1px solid #486878;padding:7px;border-radius:8px;text-align:center;min-width:0}.atom img{width:100%;height:116px;object-fit:contain;cursor:zoom-in}.atom small{color:#c8d6dc;display:block}.note{border-left:3px solid #dbca97;padding-left:10px}dialog{background:#243746;max-width:95vw;color:#f1ece0;border:1px solid #72917a;border-radius:9px}dialog img{display:block;max-width:85vw;max-height:75vh;object-fit:contain;margin:10px auto}dialog::backdrop{background:#091613e7}button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid #efd291;outline-offset:3px}@media(max-width:680px){main{padding:15px 11px}.grid{grid-template-columns:1fr}.atom-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.stage{min-height:325px}.stage canvas{height:310px}.atom img{height:96px}}
</style><main><div class="eye">PIXEL ISEKAI / MODULAR MALE EQUIPMENT / FIVE ORIGINAL VIEWS</div><h1>晨钢巡卫 × 暮叶斥候</h1><p>6个独立装备槽组，50张真实原创透明分件，8种上身 / 腰部 / 腿靴组合。主会话当前未发布的男性罗兰原生骨架与换装工厂隔离实测；未修改共享工厂和游戏运行时。</p><div class="grid"><section class="panel"><h2>独立装备搭配</h2><div class="stage"><canvas id="avatar"></canvas></div><div class="row"><label>上身 <select id="coat"><option value="dawnsteel">晨钢层甲</option><option value="duskleaf">暮叶皮布衣</option></select></label><label>腰部 <select id="waist"><option value="dawnsteel">晨钢腰甲</option><option value="duskleaf">暮叶腰封</option></select></label><label>腿靴 <select id="legs"><option value="dawnsteel">晨钢护胫靴</option><option value="duskleaf">暮叶旅行靴</option></select></label></div><div class="row"><label>方向 <select id="dir"><option value="down">正面</option><option value="se">右前</option><option value="right">右侧</option><option value="ne">右后</option><option value="up">背面</option><option value="nw">左后</option><option value="left">左侧</option><option value="sw">左前</option></select></label><label>动作 <select id="action"><option value="idle">待机</option><option value="run">奔跑</option><option value="cut0">横斩</option></select></label></div><div class="row"><button id="motion" aria-pressed="false">右前连续动画</button><button id="play" aria-pressed="true">播放 / 暂停</button><input id="seek" type="range" min="0" max="2" value="0" aria-label="相位"><span id="phase">0%</span></div><p>所有八种混搭均有真实工厂八方向三动作的采样帧；两套完整装备可切换右前连续20帧。头部沿用当前罗兰原生头部组合，用于验证装备而非新角色。</p></section><section class="panel"><h2>八方向真实效果</h2><p>五个真实独立原始视角，另外三向由原生镜像。腰部六条纹理带跟随骨架，单腿按实际方向拆分膝 / 靴；不把镜像或拆片重复算成新装备。</p><img class="contact" id="steel" alt="晨钢巡卫八方向"><p>晨钢：银蓝甲片与青布</p><img class="contact" id="leaf" alt="暮叶斥候八方向"><p>暮叶：皮布结构与旅行装备</p><p class="note">真实原生画布裁片60%直接缩放及高质量色彩WebP，完整保留alpha；下方原始透明PNG等效无损内嵌，放大看结构。当前是候选验证，不是生产注册。</p></section></div><h2>50张高清独立原子</h2><div id="atoms"></div></main><dialog id="zoom"><button id="close">关闭</button><img alt="原画透明分件或实际八向证据"></dialog><script>
const M=__META__,A=__MAN__,P=__PICS__,$=s=>document.querySelector(s),c=$('#avatar'),q=c.getContext('2d'),cache={};c.width=M.size[0];c.height=M.size[1];let playing=true,continuous=false,active=0,loaded=null,token=0;
function img(path){return cache[path]??=new Promise((ok,no)=>{let im=new Image;im.onload=()=>ok(im);im.onerror=no;im.src=P[path]||path})}
function zoom(path){$('#zoom img').src=P[path]||path;$('#zoom').showModal()}
for(const [id,k] of [['steel','dawnsteel--dawnsteel--dawnsteel'],['leaf','duskleaf--duskleaf--duskleaf']]){const p=M.groups[k].eight;$('#'+id).src=P[p];$('#'+id).onclick=()=>zoom(p)}
const cn={down:'正面',se:'右前',right:'右侧',ne:'右后',up:'背面'},pt={body:'身片','upper-sleeve':'上臂袖','lower-sleeve':'前臂手套',waist:'腰部',leg:'单腿靴'};for(const a of A.candidates){let sec=document.createElement('section');sec.innerHTML='<h3>'+a.name+'</h3><div class="atom-grid"></div>';$('#atoms').append(sec);for(const item of A.items.filter(i=>i.set===a.id)){let el=document.createElement('article');el.className='atom';el.innerHTML='<img alt="'+a.name+' '+cn[item.view]+'"><small>'+pt[item.part]+' · '+cn[item.view]+' · '+item.sourceSize.join('×')+'px</small>';el.firstChild.src=P[item.art4x];el.firstChild.onclick=()=>zoom(item.raw);sec.lastChild.append(el)}}
const key=()=>['coat','waist','legs'].map(x=>$('#'+x).value).join('--');
async function change(){let k=key(),a=$('#action').value,d=$('#dir').value,tk=++token;let can=M.groups[k]['motion-'+a]&&d==='se';$('#motion').disabled=!can;if(!can)continuous=false;$('#motion').setAttribute('aria-pressed',String(continuous));let f=M.groups[k][continuous?'motion-'+a:a],im=await img(f.file);if(tk!==token)return;let n=continuous?20:3;loaded={f,im,n,i:continuous?0:M.dirs.indexOf(d)};active=Math.min(active,n-1);$('#seek').max=n-1;draw();document.body.dataset.ready='true'}
function draw(){if(!loaded)return;let {f,im,n,i}=loaded,w=M.size[0],h=M.size[1],idx=i*n+active;q.clearRect(0,0,w,h);q.drawImage(im,idx%f.cols*w,Math.floor(idx/f.cols)*h,w,h,0,0,w,h);$('#seek').value=active;$('#phase').textContent=Math.round(active/(n-1)*100)+'%';c.dataset.combo=key();c.dataset.action=$('#action').value;c.dataset.dir=$('#dir').value;c.dataset.phase=String(active);c.dataset.continuous=String(continuous)}
for(const id of ['coat','waist','legs','dir','action'])$('#'+id).onchange=()=>{active=0;change()};$('#motion').onclick=()=>{continuous=!continuous;active=0;change()};$('#play').onclick=()=>{playing=!playing;$('#play').setAttribute('aria-pressed',String(playing))};$('#seek').oninput=()=>{playing=false;$('#play').setAttribute('aria-pressed','false');active=+$('#seek').value;draw()};$('#close').onclick=()=>$('#zoom').close();setInterval(()=>{if(playing&&loaded){active=(active+1)%loaded.n;draw()}},85);change();
</script></html>'''
def make(dest,portable):
 pics={}
 for k in sorted(paths):
  if not portable:pics[k]=k;continue
  if k.endswith('.png'):
   s=Image.open(r/k).convert('RGBA');buf=io.BytesIO();s.save(buf,format='WEBP',lossless=True,method=3,exact=True);content=buf.getvalue();assert Image.open(io.BytesIO(content)).convert('RGBA').tobytes()==s.tobytes()
  else:content=(r/k).read_bytes()
  pics[k]='data:image/webp;base64,'+base64.b64encode(content).decode()
 dest.write_text(template.replace('__META__',json.dumps(meta)).replace('__MAN__',json.dumps(man,ensure_ascii=False)).replace('__PICS__',json.dumps(pics)),encoding='utf-8')
make(r/'review.html',False);make(Path(sys.argv[1]),True)
print('Native samples',len(bounds),'alpha bounds',u,'portable bytes',Path(sys.argv[1]).stat().st_size)
