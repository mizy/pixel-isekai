import {reference} from './palette.mjs';
import {render,recipe,actions} from './model.mjs';
const host=document.querySelector('#producer');
host.innerHTML='<button type="button">＋ 装配与生产</button> <a href="compare.html">同步审片 ↗</a>';
const panel=document.createElement('dialog');
panel.id='assembly';
document.body.append(panel);
panel.innerHTML=`
<style>
#producer a{color:#89dbc8;text-decoration:none;font:14px system-ui}
#assembly{margin:auto;max-width:min(880px,95vw);max-height:95dvh;padding:20px;color:#f6f4e8;background:#0e1926;border:1px solid #456275;border-radius:18px;font:14px system-ui}
#assembly::backdrop{background:#050915bf}
#assembly .layout{display:grid;grid-template-columns:1.1fr 1fr;gap:20px}
#assembly .turn{background:radial-gradient(#354d63,#132132);border-radius:14px;text-align:center}
#assembly canvas{width:100%;height:auto;max-height:52vh;object-fit:contain;image-rendering:pixelated}
#assembly label{display:flex;align-items:center;gap:10px;margin:8px 0}
#assembly input,#assembly select,#assembly button,#assembly textarea{background:#192d40;color:inherit;min-height:38px;min-width:0;padding:5px;border:1px solid #456275;border-radius:7px;font:inherit}
#assembly input,#assembly select{flex:1}
#assembly input[type=color]{width:45px}#assembly button{cursor:pointer;padding:9px}
#assembly .primary{background:#8ce1bf;color:#102534;font-weight:bold}
#assembly h2{margin:0 0 12px;font-size:20px}
#assembly small{color:#a7bbd2;line-height:1.7}
#assembly textarea{width:100%;height:85px}
@media(max-width:600px){#assembly .layout{grid-template-columns:1fr}}
</style>
<button style="float:right" data-close>关闭</button><h2>装配台　/　铁剑</h2>
<div class="layout"><div class="turn">
<canvas width="192" height="192"></canvas>
<label>旋转<input type="range" min="0" max="8" step=".02" value="7" name="angle"></label>
<label>俯视<input type="range" min="0" max="1.1" step=".02" value=".34" name="tilt"></label>
<label>动作<select name="action"></select><button data-play>暂停</button></label>
<label>帧<input type="range" min="0" max="11" value="6" name="frame"></label>
</div><div>
<small>模板关键词 · 主角 / 剑士 / 银发 / 红巾 / 绿衣</small>
<label><input name="prompt" value="银发红巾剑士" maxlength="30"><button data-apply>套用</button></label>
<details><summary>原画取色 · 仅本地读取</summary><label><input type="file" accept="image/png,image/jpeg,image/webp" name="reference"></label>
<label>应用到<select name="target"><option value="coat">外衣</option><option value="hair">头发</option><option value="scarf">围巾</option><option value="metal">铁剑</option></select></label><div data-chips></div></details>
<div data-colors></div>
<label>发型<select name="cut"><option value="short">碎发</option><option value="tail">高马尾</option></select></label>
<label>渲染<select name="style"><option value="normal">日漫色块</option><option value="crisp">限定色阶</option><option value="soft">柔和光照</option></select></label>
<label>批量配色<input name="count" type="number" min="1" max="8" value="1"></label>
<details><summary>导入或导出 AI 配方 JSON</summary><textarea aria-label="配方"></textarea><button data-read>读入</button><button data-write>导出到文本框</button></details>
<p><small>每套 5 个动作 × 8 个方向 × 12 帧。旋转和俯视仅用于预览。生产后追加到本地资产库。</small></p>
<button class="primary">生成图集并入库</button> <span role="status"></span>
</div></div>`;
const $=sel=>panel.querySelector(sel), field=n=>$('[name="'+n+'"]'), status=$('[role=status]');
const colors={hair:'头发',coat:'外衣',scarf:'围巾',metal:'铁剑'};
for(const [k,label] of Object.entries(colors))$('[data-colors]').insertAdjacentHTML('beforeend','<label>'+label+'<input type="color" name="'+k+'"></label>');
for(const [key,label] of Object.entries(actions))field('action').add(new Option(label,key));
field('action').value='heavy';
function use(r){
 if(!r||typeof r.name!=='string'||!Object.keys(colors).every(k=>/^[a-f0-9]{6}$/i.test(r[k])))throw Error('配方缺少名称或六位色值');
 field('prompt').value=r.name;
 field('cut').value=r.cut??'short';field('style').value=r.style??'normal';
 for(const k in colors)field(k).value='#'+r[k];
 status.textContent='';
}
function read(){
 const r={name:field('prompt').value.trim()};
 for(const k in colors)r[k]=field(k).value.slice(1);
 if(field('cut').value==='tail')r.cut='tail';
 if(field('style').value!=='normal')r.style=field('style').value;
 return r;
}
function attempt(f){try{f()}catch(e){status.textContent=e.message}}
$('[data-read]').onclick=()=>attempt(()=>use(JSON.parse($('textarea').value)));
$('[data-write]').onclick=()=>$('textarea').value=JSON.stringify(read(),null,2);
$('[data-apply]').onclick=()=>attempt(()=>use(recipe(field('prompt').value)));
const ctx=$('canvas').getContext('2d');
let play=true,timer;
function draw(){
 const f=render(read(),field('action').value,+field('frame').value,+field('angle').value,+field('tilt').value);
 ctx.putImageData(new ImageData(f.rgba,192),0,0)
}
function playback(value){play=value;$('[data-play]').textContent=play?'暂停':'播放'}
$('[data-play]').onclick=()=>playback(!play);
field('frame').oninput=()=>playback(false);
reference(panel,field,draw);
panel.oninput=draw;
host.querySelector('button').onclick=()=>{
 panel.showModal();draw();
 timer=setInterval(()=>{if(play){field('frame').value=(+field('frame').value+1)%12;draw()}},85)
};
panel.onclose=()=>clearInterval(timer);
$('[data-close]').onclick=()=>panel.close();
use(recipe('银发红巾剑士'));
$('.primary').onclick=async e=>{
 const n=Number(field('count').value);
 if(!Number.isInteger(n)||n<1||n>8){status.textContent='请输入 1–8';return}
 const batch=Array.from({length:n},(_,i)=>{
 const item=read();
 if(i){item.coat=['238676','9f365a','7143b4','22517a','86532e','283040','498fb6'][i-1];item.name+=' '+(i+1)}
 return item;
 });
 const button=e.currentTarget;button.disabled=true;
 status.textContent='烘焙 '+n*480+' 帧…';
 try{
 const res=await fetch('/__iron_bake',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(batch)});
 if(!res.ok)throw Error((await res.text()).slice(0,60));
 location.reload();
 }catch(err){status.textContent=err.message;button.disabled=false}
};
