"""Self-contained A/B playback of the four existing authorized nonmusic scroll foley variants."""
from pathlib import Path
import json,base64
r=Path(__file__).resolve().parent;parent=r.parent
quality=json.loads((r/'quality.json').read_text());manifest=json.loads((parent/'asset-manifest.json').read_text())
g=next(x for x in quality['groups'] if x['id']=='scroll-turn-paper');source=next(x for x in manifest['groups'] if x['id']==g['id'])
data=[]
for v in source['variants']:
 a=next(x for x in g['recommended'] if x['id']==v['id']);q=next(x for x in quality['rows'] if x['id']==v['id'])
 data.append(dict(id=v['id'],durationMs=v['durationMs'],original=q['metrics']['activeRmsDbFS'],gainDb=a['gainDb'],gain=a['gainLinear'],after=a['afterActiveRmsDbFS'],source=v['sourcePage'],author=v['author'],wav=base64.b64encode((parent/v['path']).read_bytes()).decode()))
payload=json.dumps(data,ensure_ascii=False,separators=(',',':'))
tpl='''<!doctype html><html lang="zh-Hans"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CC0 拟音质量 · 翻页原声与电平候选</title>
<style>*{box-sizing:border-box}body{margin:0;background:#121d29;color:#eaf1f7;font:16px system-ui,sans-serif}main{max-width:900px;padding:22px;margin:auto}h1{font-size:clamp(24px,5vw,36px)}p{color:#bfccd6;line-height:1.6}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(245px,1fr));gap:11px}.card{padding:14px;background:#213346;border:1px solid #476274;border-radius:10px}.bar{height:12px;background:#537b9c;border-radius:3px;margin:4px 0 12px}.after{background:#75c9a5}button{font:inherit;background:#294a60;color:white;border:1px solid #5a8599;padding:9px 12px;border-radius:6px;margin:4px 3px 4px 0}button:focus{outline:2px solid #a7e4ff}small{color:#9cc0d3}a{color:#a7d7fc}.status{min-height:2em;color:#9cddaf}b{display:block}</style>
<main><small>PIXEL ISEKAI · CC0 FOLEY · BENCHMARK V2</small><h1>翻页拟音：保留真实原声，检查电平一致性</h1><p>27个既有非音乐拟音，结构门禁27/27通过。只发现翻页组的有效电平差距明显，12.24 dB。候选仅调整播放增益，材料、时序、音高完全不变；下方可逐个A/B试听。原资产不覆盖，未正式接入。</p>
<div class="grid" id="cards"></div><div class="status" id="status" aria-live="polite">点击试听（默认安全音量）</div><button id="stop">停止</button><p>估算四倍过采样峰值保留至少3.1 dB余量。有效RMS与听觉感受不是同一指标，最终哪种听感合适仍需实听确认。</p><p><a href="quality.json">完整27项真实验收与负例</a> · <a href="../review.html">既有完整拟音库试听</a></p></main>
<script id="data" type="application/json">__DATA__</script>
<script>const V=JSON.parse(document.getElementById('data').textContent);let ctx,node,seq=0;const root=document.getElementById('cards');function bar(n){return Math.max(3,Math.min(100,(n+45)/30*100))};for(const v of V){const c=document.createElement('article');c.className='card';c.dataset.id=v.id;c.innerHTML='<b>翻页 '+v.id.slice(-2)+'</b><small>'+v.durationMs+' ms · '+v.author+'</small><p>原始 '+v.original.toFixed(2)+' dB</p><div class="bar" style="width:'+bar(v.original)+'%"></div><p>候选 '+v.after.toFixed(2)+' dB</p><div class="bar after" style="width:'+bar(v.after)+'%"></div><small>仅增益 '+(v.gainDb>=0?'+':'')+v.gainDb.toFixed(2)+' dB</small><br><button data-mode="original">原版</button><button data-mode="balanced">候选</button>';c.querySelectorAll('button').forEach(b=>b.onclick=()=>play(v,b.dataset.mode));root.append(c);}
function stop(){seq++;if(node){try{node.stop()}catch{}node=null;}document.body.dataset.playing='';document.getElementById('status').textContent='已停止'}
async function play(v,mode){stop();const current=seq;ctx??=new AudioContext();await ctx.resume();const raw=Uint8Array.from(atob(v.wav),x=>x.charCodeAt(0));const buf=await ctx.decodeAudioData(raw.buffer);if(current!==seq)return;node=ctx.createBufferSource();const gain=ctx.createGain();gain.gain.value=.42*(mode==='balanced'?v.gain:1);node.buffer=buf;node.connect(gain).connect(ctx.destination);document.body.dataset.playing=v.id+'/'+mode;document.getElementById('status').textContent='试听：'+v.id+' · '+(mode==='original'?'原版':'候选');node.onended=()=>{if(current===seq){document.getElementById('status').textContent='试听结束';document.body.dataset.playing=''}};node.start();}
document.getElementById('stop').onclick=stop;document.body.dataset.ready='true';</script></html>'''
(r/'review.html').write_text(tpl.replace('__DATA__',payload))
