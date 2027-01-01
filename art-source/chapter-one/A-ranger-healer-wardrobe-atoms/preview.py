"""Visual evidence from actual captured workspace native canvas pixels, cropped only;
portable preview uses high-quality WebP color and exact alpha; source PNG is untouched."""
from pathlib import Path
from PIL import Image,ImageDraw
import json,base64,io,sys,math
r=Path(__file__).parent;f=json.loads((r/'.frames.json').read_text());man=json.loads((r/'asset-manifest.json').read_text());dirs=['down','se','right','ne','up','nw','left','sw'];actions=['idle','run','cut0','cast'];paths=set();meta={'dirs':dirs,'actions':actions,'groups':{},'crop':[350,24,730,650]}
crop=meta['crop'];w,h=274,451;meta['size']=[w,h];meta['displayScale']='72% directly resampled from captured native canvas crop, source PNG intact'
def im(b):return Image.open(io.BytesIO(base64.b64decode(b.split(',')[1]))).convert('RGBA')
def actual(b):
    p=im(b);q=p.getbbox()
    assert q[0]>crop[0] and q[1]>crop[1] and q[2]<crop[2] and q[3]<crop[3],q
    return p.crop(crop).resize((w,h),Image.Resampling.LANCZOS)
def atlas(name,seq,cols):
    out=Image.new('RGBA',(cols*w,math.ceil(len(seq)/cols)*h))
    for i,b in enumerate(seq):out.paste(actual(b),(i%cols*w,i//cols*h))
    file='preview/'+name+'.webp';out.save(r/file,quality=90,method=4,alpha_quality=100,exact=True);paths.add(file)
    # Alpha/geometry stays exactly intact even though display color is compressed.
    assert Image.open(r/file).convert('RGBA').getchannel('A').tobytes()==out.getchannel('A').tobytes()
    return dict(file=file,cols=cols,count=len(seq),size=[w,h])
for key,v in f.items():
    meta['groups'][key]={}
    for a in actions:meta['groups'][key][a]=atlas(key+'-'+a,[b for d in dirs for b in v[a][d]],3)
    for a in ['idle','run','cut0']:
        if 'motion-'+a in v:meta['groups'][key]['motion-'+a]=atlas(key+'-motion-'+a,v['motion-'+a],5)
# Contact picture: actual 5 source views mirrored by existing renderer to 8.
for key in ['trail-vest--trail-skirt','moon-blouse--moon-skirt']:
    canvas=Image.new('RGBA',(8*150,245),'#26362f')
    for j,d in enumerate(dirs):canvas.alpha_composite(actual(f[key]['idle'][d][1]).resize((145,239),Image.Resampling.LANCZOS),(j*150+2,3))
    name='preview/'+key+'-eight.png';canvas.save(r/name);paths.add(name);meta['groups'][key]['eight']=name
for a in man['items']:paths.update([a['raw'],a['art4x']])
(r/'preview-manifest.json').write_text(json.dumps(meta,indent=2)+'\n')
template='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>高清换装原子 · 森径与月华</title><style>
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#15231f;color:#f0eee4;font:15px/1.5 system-ui,sans-serif}main{max-width:1120px;margin:auto;padding:25px 18px}.eyebrow{font-size:12px;color:#cfbc8b;font-weight:700;letter-spacing:.13em}h1{margin:6px 0;font-size:clamp(28px,4vw,41px);line-height:1.2}h2{margin:8px 0}p{color:#bdcbbf;margin:5px 0 12px}.grid{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:12px}.panel{background:#263830;border:1px solid #4f6a56;border-radius:13px;padding:13px;min-width:0}.stage{display:grid;place-items:center;min-height:360px;background:radial-gradient(ellipse,#405948,#1d302a);border-radius:8px}.stage canvas{height:350px;max-width:100%;max-height:390px;object-fit:contain}.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:9px}button,select{font:inherit;border:1px solid #6a8a72;border-radius:7px;color:#f0f3e4;background:#334d3e;padding:7px 10px;cursor:pointer}button[aria-pressed=true]{background:#d1dcaf;color:#213327;border-color:#d3e3ae}button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid #efd291;outline-offset:3px}.contact{width:100%;border:1px solid #5b7767;border-radius:8px;cursor:zoom-in;display:block;margin-top:6px}.atom-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-bottom:12px}.atom{background:#26392e;border:1px solid #48614f;padding:7px;border-radius:8px;text-align:center;min-width:0}.atom img{width:100%;height:110px;object-fit:contain;cursor:zoom-in}.atom small{color:#c8d6c0;display:block}.note{border-left:3px solid #dbca97;padding-left:10px}.source-group{font-size:19px;margin:16px 0 6px}dialog{background:#263a2e;max-width:95vw;color:#f1ece0;border:1px solid #72917a;border-radius:9px}dialog img{display:block;max-width:85vw;max-height:75vh;object-fit:contain;margin:10px auto}dialog::backdrop{background:#091613e7}@media(max-width:680px){main{padding:15px 11px}.grid{grid-template-columns:1fr}.atom-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.stage{min-height:325px}.stage canvas{height:310px}.atom img{height:93px}}
</style><main><div class="eyebrow">PIXEL ISEKAI / WARDROBE ATOMS / FIVE ORIGINAL VIEWS</div><h1>森径与月华 · 衣裙独立原子</h1><p>两款独立上衣（含单袖）、两款独立裙装，五个真实独立角度。可独立搭配与重绑；本次在主会话当前「女性素体·换装」未发布工作台的实际只读快照中验证，无共享资源改动、并非正式登记。</p><div class="grid"><section class="panel"><h2>真实新换装工厂预览</h2><div class="stage"><canvas id="avatar" width="274" height="451"></canvas></div><div class="row"><label>上衣 <select id="hat"><option value="trail-vest">森径蜡布马甲</option><option value="moon-blouse">月华医师上衣</option></select></label><label>裙装 <select id="shoe"><option value="trail-skirt">森径野外裙</option><option value="moon-skirt">月华织物裙</option></select></label></div><div class="row"><label>方向 <select id="dir"><option value="down">正面</option><option value="se">右前</option><option value="right">右侧</option><option value="ne">右后</option><option value="up">背面</option><option value="nw">左后</option><option value="left">左侧</option><option value="sw">左前</option></select></label><label>动作 <select id="action"><option value="idle">待机</option><option value="run">奔跑</option><option value="cut0">横斩</option><option value="cast">施法</option></select></label></div><div class="row"><button id="motion" aria-pressed="false">右前连续动画</button><button id="play" aria-pressed="true">播放 / 暂停</button><input id="seek" type="range" min="0" max="2" value="0" aria-label="相位"><span id="phase">0%</span></div><p>四个上衣与裙装组合的所有八向和四种动作均来自真实工作台采样。同套可切右前连续20帧示范。</p></section><section class="panel"><h2>五源 · 八向实测</h2><p>上衣身片、独立袖与裙装的五个真实原创方向没有伪造第六到第八源；现有新工厂使用镜像派生左侧方向。</p><img class="contact" id="trail" alt="森径实际八向"><p>森径蜡布马甲与野外裙</p><img class="contact" id="moon" alt="月华实际八向"><p>月华医师上衣与织物裙</p><p class="note">以下是新装备原稿。实际渲染只在独立浏览器请求层使用新的候选切图与盒坐标，未写主会话开发目录、未动角色工厂。显示图由真实画布裁片直接缩小至 72% 并高质量 WebP 编码，源PNG保真。</p></section></div><h2>透明原子 · 30 个独立部件</h2><div id="atoms"></div></main><dialog id="zoom"><button id="close">关闭</button><img alt="高清源透明纹理或原生方向证据"></dialog><script>
const M=__META__,A=__MAN__,P=__PICS__,$=s=>document.querySelector(s),c=$('#avatar'),q=c.getContext('2d'),cache={};let playing=true,continuous=false,active=0,loaded=null,token=0;
function img(path){return cache[path]??=new Promise((ok,no)=>{let im=new Image;im.onload=()=>ok(im);im.onerror=no;im.src=P[path]||path})}
function zoom(path){$('#zoom img').src=P[path]||path;$('#zoom').showModal()}
$('#trail').src=P[M.groups['trail-vest--trail-skirt'].eight];$('#moon').src=P[M.groups['moon-blouse--moon-skirt'].eight];$('#trail').onclick=()=>zoom(M.groups['trail-vest--trail-skirt'].eight);$('#moon').onclick=()=>zoom(M.groups['moon-blouse--moon-skirt'].eight);
const cn={down:'正面',se:'右前',right:'右侧',ne:'右后',up:'背面'};for(const a of A.candidates){let sec=document.createElement('section');sec.innerHTML='<h3 class="source-group">'+a.name+'</h3><div class="atom-grid"></div>';$('#atoms').append(sec);for(const item of A.items.filter(i=>i.set===a.id)){let el=document.createElement('article');el.className='atom';el.innerHTML='<img alt="'+a.name+' '+cn[item.view]+'"><small>'+({body:'身片',sleeve:'单袖',skirt:'裙装'}[item.part]||'')+' · '+cn[item.view]+' · '+item.sourceSize.join('×')+'px</small>';el.firstChild.src=P[item.art4x];el.firstChild.onclick=()=>zoom(item.raw);sec.lastChild.append(el)}}
async function change(){let key=$('#hat').value+'--'+$('#shoe').value,a=$('#action').value,dir=$('#dir').value,tk=++token;let can=M.groups[key]['motion-'+a]&&dir==='se';$('#motion').disabled=!can;if(!can)continuous=false;$('#motion').setAttribute('aria-pressed',String(continuous));let f=M.groups[key][continuous?'motion-'+a:a],im=await img(f.file);if(tk!==token)return;let n=continuous?20:3;loaded={f,im,n,i:continuous?0:M.dirs.indexOf(dir)};active=Math.min(active,n-1);$('#seek').max=n-1;draw();document.body.dataset.ready='true'}
function draw(){if(!loaded)return;let {f,im,n,i}=loaded,w=M.size[0],h=M.size[1],idx=i*n+active;q.clearRect(0,0,w,h);q.drawImage(im,idx%f.cols*w,Math.floor(idx/f.cols)*h,w,h,0,0,w,h);$('#seek').value=active;$('#phase').textContent=Math.round(active/(n-1)*100)+'%';c.dataset.combo=$('#hat').value+'--'+$('#shoe').value;c.dataset.action=$('#action').value;c.dataset.dir=$('#dir').value;c.dataset.phase=String(active);c.dataset.continuous=String(continuous)}
for(const id of ['hat','shoe','dir','action'])$('#'+id).onchange=()=>{active=0;change()};$('#motion').onclick=()=>{continuous=!continuous;active=0;change()};$('#play').onclick=()=>{playing=!playing;$('#play').setAttribute('aria-pressed',String(playing))};$('#seek').oninput=()=>{playing=false;$('#play').setAttribute('aria-pressed','false');active=+$('#seek').value;draw()};$('#close').onclick=()=>$('#zoom').close();setInterval(()=>{if(playing&&loaded){active=(active+1)%loaded.n;draw()}},85);change();
</script></html>'''
def make(dest,portable):
    pics={}
    for k in sorted(paths):
        if not portable:pics[k]=k;continue
        if k.endswith('.png'):
            src=Image.open(r/k).convert('RGBA');buf=io.BytesIO();src.save(buf,format='WEBP',lossless=True,method=3,exact=True);content=buf.getvalue()
            assert Image.open(io.BytesIO(content)).convert('RGBA').tobytes()==src.tobytes()
        else:content=(r/k).read_bytes()
        pics[k]='data:image/webp;base64,'+base64.b64encode(content).decode()
    dest.write_text(template.replace('__META__',json.dumps(meta)).replace('__MAN__',json.dumps(man,ensure_ascii=False)).replace('__PICS__',json.dumps(pics)),encoding='utf-8')
make(r/'review.html',False);make(Path(sys.argv[1]),True)
