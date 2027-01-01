from pathlib import Path
from PIL import Image
import base64,json,io,math,sys
r=Path(__file__).parent
frames=json.loads((r/'.frames.json').read_text());data=json.loads((r/'asset-manifest.json').read_text())['items'];meta={}
for k,clips in frames.items():
 meta[k]={}
 for name,clip in clips.items():
  n=clip['count'];w=384;cols=5;c=Image.new('RGBA',(w*cols,w*math.ceil(n/cols)))
  for i,b in enumerate(clip['images']):
   im=Image.open(io.BytesIO(base64.b64decode(b))).convert('RGBA');assert im.size==(w,w)
   c.paste(im,(i%cols*w,i//cols*w))
  f=r/'review-frames'/f'{k}-{name}.webp';c.save(f,lossless=True,method=2,exact=True)
  assert Image.open(f).convert('RGBA').tobytes()==c.tobytes()
  meta[k][name]={'file':str(f.relative_to(r)),'count':n,'duration':clip['duration'],'cols':cols,'size':w}
(r/'review-manifest.json').write_text(json.dumps(meta,indent=2)+'\n')
template='''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>共鸣技能 · 原子视觉库 01</title><style>
*{box-sizing:border-box}body{margin:0;background:#10171e;color:#e7edf0;font:15px system-ui,sans-serif}main{max-width:1050px;margin:auto;padding:30px 20px}header{margin-bottom:26px}h1{font-size:clamp(25px,5vw,38px);margin:.35em 0}p{line-height:1.6;color:#b7c6d0;margin:8px 0}.eyebrow{font-size:12px;letter-spacing:.14em;color:#9ac5c1}.layout{display:grid;grid-template-columns:1fr 1fr;gap:14px}.card{min-width:0;padding:16px;border:1px solid #344550;border-radius:12px;background:#1a252d}.card h2{margin:0;font-size:22px}.card span{color:#a4bbb9;font-size:13px}.preview{width:100%;min-height:280px;display:grid;place-items:center;background:radial-gradient(ellipse at center,#202b32,#11171b);border-radius:8px;margin:12px 0;overflow:hidden;position:relative}.preview.light{background:radial-gradient(ellipse at center,#867d71,#575652)}.preview canvas{width:min(100%,384px);aspect-ratio:1}.thumb{width:76px;height:76px;object-fit:contain;vertical-align:middle;cursor:zoom-in;background:#19212a;border-radius:6px}.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.controls{display:flex;flex-wrap:wrap;gap:7px}.controls button,button{border:1px solid #526269;border-radius:5px;padding:7px 13px;background:#263740;color:#e8f1ee;cursor:pointer;font:inherit;font-size:13px}.controls button[aria-pressed=true]{color:#071a1a;background:#9bdcd1;border-color:#9bdcd1}.seek{width:100%;margin:8px 0;accent-color:#9bdcd1}small{display:block;color:#a9b9c3;font-size:12px}dialog{background:#202b32;border:1px solid #64767c;border-radius:10px;color:white;max-width:90vw}dialog img{max-width:75vw;max-height:70vh;object-fit:contain}.summary{border-top:1px solid #3b4950;padding-top:16px;margin-top:20px}@media(max-width:720px){.layout{grid-template-columns:1fr}main{padding:18px 12px}}
</style></head><body><main><header><div class="eyebrow">PIXEL ISEKAI / ASSET SUPPLY / 01</div><h1>共鸣技能 · 高清视觉原子</h1><p>八种真实透明纹理；每种含可编辑 MZ 动效、独立播放及配合第二原子的组合。默认停在关键帧，点击重播查看完整动效。点击原稿放大；拖时间轴逐帧看纹理、节奏与消散效果。锚点固定在画布中心。没有修改伤害、技能玩法或正式接入。</p><div class="row"><button id="theme">切换亮背景</button><button id="all">全部重播</button></div></header><div class="layout" id="grid"></div><div class="summary"><p>新增：8 个独立纹理原子，而非 16 个动画。4× 由透明原稿直接降采样，1× 兼容层另存。场景/玩法绑定由主会话处理。</p></div></main><dialog id="zoom"><button id="close">关闭</button><br><img alt="透明原始裁片"></dialog><script>
const data=__ASSET_JSON__,meta=__FRAME_JSON__,grid=document.querySelector('#grid'),state=[];
function draw(st){const {canvas,ctx,img,info,frame}=st;ctx.clearRect(0,0,384,384);ctx.drawImage(img,frame%info.cols*384,Math.floor(frame/info.cols)*384,384,384,0,0,384,384);st.seek.value=frame;st.label.textContent=(Math.round(frame*info.duration/(info.count-1)))+' / '+info.duration+' ms';canvas.dataset.frame=String(frame);canvas.dataset.mode=st.mode;}
for(const item of data){const card=document.createElement('article');card.className='card';card.dataset.id=item.id;card.innerHTML='<h2>'+item.name+'</h2><span>'+item.visual+' · 原稿 '+item.sourceSize.join('×')+'px</span><div class="preview"><canvas width="384" height="384"></canvas></div><div class="controls"><button data-mode="atom" aria-pressed="true">独立</button><button data-mode="combination" aria-pressed="false">复用组合</button><button class="play">重播</button><button class="pause">继续</button></div><input class="seek" type="range" min="0" value="0"><div class="row"><img class="thumb" alt="4× 纹理" src="'+item.texture+'"><div><small class="time"></small><small>组合：'+data.find(x=>x.id===item.secondary).name+'</small><small>点击左图查看高清原稿</small></div></div>';grid.append(card);
const st={canvas:card.querySelector('canvas'),seek:card.querySelector('.seek'),label:card.querySelector('.time'),mode:'atom',frame:0,playing:false,start:performance.now(),loaded:false};st.ctx=st.canvas.getContext('2d');state.push(st);
async function load(mode){st.loaded=false;st.mode=mode;st.info=meta[item.id][mode];let img=new Image();img.src=st.info.file;await img.decode();st.img=img;st.loaded=true;st.frame=Math.round((st.info.count-1)*.40);st.seek.max=st.info.count-1;st.start=performance.now();st.playing=false;card.querySelector('.pause').textContent='继续';st.canvas.dataset.loaded='true';draw(st);}
card.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{card.querySelectorAll('[data-mode]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));load(b.dataset.mode)});
card.querySelector('.play').onclick=()=>{st.playing=true;st.start=performance.now();card.querySelector('.pause').textContent='暂停';};card.querySelector('.pause').onclick=e=>{st.playing=!st.playing;e.target.textContent=st.playing?'暂停':'继续';st.start=performance.now()-st.frame*st.info.duration/(st.info.count-1);};st.seek.oninput=()=>{st.playing=false;card.querySelector('.pause').textContent='继续';st.frame=+st.seek.value;draw(st)};card.querySelector('.thumb').onclick=()=>{const dlg=document.querySelector('#zoom');dlg.querySelector('img').src=item.raw;dlg.showModal();};load('atom');}
function tick(now){for(const s of state)if(s.loaded&&s.playing){let tm=(now-s.start)%(s.info.duration+850);let f=Math.min(s.info.count-1,Math.round(tm*(s.info.count-1)/s.info.duration));if(f!==s.frame){s.frame=f;draw(s);}}requestAnimationFrame(tick)}requestAnimationFrame(tick);
document.querySelector('#theme').onclick=e=>{let light=!document.querySelector('.preview').classList.contains('light');document.querySelectorAll('.preview').forEach(p=>p.classList.toggle('light',light));e.target.textContent=light?'切换暗背景':'切换亮背景';};
document.querySelector('#all').onclick=()=>state.forEach(s=>{s.playing=true;s.start=performance.now()});document.querySelector('#close').onclick=()=>document.querySelector('#zoom').close();
</script></body></html>'''
def get(d,m):return template.replace('__ASSET_JSON__',json.dumps(d,ensure_ascii=False),1).replace('__FRAME_JSON__',json.dumps(m,ensure_ascii=False),1)
(r/'review.html').write_text(get(data,meta))
if len(sys.argv)>1:
 def embed(f):return 'data:image/'+('webp' if f.endswith('.webp') else 'png')+';base64,'+base64.b64encode((r/f).read_bytes()).decode()
 for item in data:
  for key in ['raw','texture']:item[key]=embed(item[key])
 for clips in meta.values():
  for clip in clips.values():clip['file']=embed(clip['file'])
 out=Path(sys.argv[1]);out.parent.mkdir(parents=True,exist_ok=True);out.write_text(get(data,meta))
