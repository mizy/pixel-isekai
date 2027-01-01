// Tavern V2 layered art-only preview. No game state, collision, input or interaction.
import {residentReference} from './ai-art/bake-residents.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const source='art-source/tavern-v2/baked';
const encode=(file,mime='image/png')=>'data:'+mime+';base64,'+fs.readFileSync(file).toString('base64');
export function tavernV2HTML(dir=source,repo='.'){
 const spec=JSON.parse(fs.readFileSync(path.join(dir,'tavern-art.json'),'utf8'));
 const assets=spec.assets.map(a=>({...a,data:encode(path.join(dir,a.file))}));
 const atlas={
  hero:encode(path.join(repo,'public/assets/web/dawn-hero.webp'),'image/webp'),
  cast:residentReference(),
  // Existing world fallback source assets, never regenerated or committed twice.
 };
 const art=encode(path.join(repo,'art-source/tavern-v2/tavern-concept.png'));
 return `<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>醉月鹿酒馆 · 新美术重构</title>
<style>*{box-sizing:border-box}body{margin:0;background:#100f1a;color:#f4e4c4;font:14px -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif}.wrap{width:min(100%,1120px);margin:auto;padding:12px}.header{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}h1{font-size:20px;margin:2px 0 8px}nav{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}button{min-height:42px;border:1px solid #705c48;border-radius:6px;background:#24232d;color:#e9d5b7;padding:0 11px;font:inherit;cursor:pointer}button.active{background:#654736;color:#fff0c3;border-color:#c69b60}.frame{position:relative;overflow:hidden;width:100%;background:#0e0f19;border:1px solid #4c3e37;border-radius:8px}canvas{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:contain;margin:auto;image-rendering:auto}.status{font-size:12px;color:#b8b8c3;line-height:1.6;margin:8px 0}.full .wrap{width:100%;padding:0}.full .header,.full nav,.full .status{display:none}.full .frame{border:0;border-radius:0;height:100vh;display:grid;place-items:center}.full canvas{width:min(100vw,calc(100vh * 16 / 9));height:auto;max-height:100vh}.guide{position:absolute;inset:0;pointer-events:none;display:none}.guide.on{display:block}.hudmark{position:absolute;border:1px dashed #ffe4b0aa;background:#20172c65;color:#ffe8b6;font-size:9px;display:flex;justify-content:center;align-items:center;text-align:center;pointer-events:none}.circle{border-radius:50%}.guide-title{position:absolute;bottom:3px;left:50%;transform:translateX(-50%);font-size:9px;white-space:nowrap;background:#20182bee;padding:3px;color:#ffe1ac}</style>
<div class="wrap"><section class="header"><h1>醉月鹿酒馆 · 视觉标杆 V2</h1><span>独立世界美术 · 非游戏实装</span></section><nav id="tabs"></nav><div class="frame"><canvas id="scene" width="1440" height="810" aria-label="醉月鹿酒馆美术样板"></canvas><div class="guide" id="guide"></div></div><p class="status">原生角色图集与 0.85 世界缩放，480×270 逻辑画面，3× HD。人物、交互位置和手机触控遮挡仅为等比例美术预览；未创建正式游戏房间或入口。</p></div>
<script>
const assets=${JSON.stringify(assets)},atlas=${JSON.stringify(atlas)},concept=${JSON.stringify(art)};
const modes={empty:'空建筑',furnished:'完整家具',entry:'入门视角',service:'吧台站位',hearth:'炉旁站位',night:'夜间氛围',hud:'触控占位',concept:'构图参考'};
const C=document.getElementById('scene'),ctx=C.getContext('2d'),params=new URLSearchParams(location.search);
const full=params.get('full')==='1';if(full)document.body.classList.add('full');
const layout=[
 {id:'wood_rack',x:156,y:110},{id:'bottle_cabinet',x:395,y:108},{id:'cask_rack',x:423,y:141},
 {id:'service_bar',x:320,y:143},{id:'round_table',x:107,y:147},{id:'armchair',x:162,y:150},
 {id:'dining_booth',x:101,y:215},{id:'round_table',x:411,y:172,scale:.82},{id:'travel_pack',x:306,y:220}
];
const seats=[{id:'pip',cell:13,x:75,y:119},{id:'tom',cell:12,x:150,y:196}];
function circ(x,y,rx,ry,color){ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill()}
function gradient(x,y,r,stops){const g=ctx.createRadialGradient(x,y,0,x,y,r);for(const [v,c] of stops)g.addColorStop(v,c);return g}
(async()=>{
 const map={};const load=async src=>{const img=new Image();img.src=src;await img.decode();return img};
 for(const a of assets){const img=await load(a.data);if(img.width!==a.logicalWidth*3||img.height!==a.logicalHeight*3)throw Error(a.id+' size');map[a.id]={...a,img}}
 const [hero,cast,reference]=await Promise.all([load(atlas.hero),load(atlas.cast),load(concept)]);
 function put(id,x,y,scale=1){const a=map[id];ctx.drawImage(a.img,x-a.anchor.x*scale,y-a.anchor.y*scale,a.logicalWidth*scale,a.logicalHeight*scale)}
 function shadow(o){const a=map[o.id],w=a.logicalWidth*(o.scale||1);circ(o.x+1,o.y-1,w*.37,5,'rgba(18,12,15,.34)');circ(o.x+1,o.y-1,w*.27,2,'rgba(15,10,12,.36)')}
 function actor(o){
  // Source game constants: ACTOR_ATLAS cell=96, foot=94, heroWidth=45,
  // npcWidth=42; WORLD_ACTOR_SCALE=.85. Static atlas frame, not a live rig.
  const isHero=o.id==='hero',w=(isHero?45:42)*.85,cell=isHero?(o.dir==='up'?4:0):o.cell;
  circ(o.x,o.y,7*.85,2*.85,'rgba(16,11,38,.6)');
  ctx.drawImage(isHero?hero:cast,cell%4*96,Math.floor(cell/4)*96,96,96,o.x-w/2,o.y-w*94/96,w,w);
 }
 function light(night){
  // Lighting on the assembled room, including furniture and characters;
  // screen warm areas, dark tinted peripheral areas. No game renderer use.
  ctx.globalCompositeOperation='multiply';ctx.fillStyle=night?'#a5a2b9':'#ebe1d8';ctx.fillRect(0,0,480,270);
  ctx.globalCompositeOperation='screen';
  for(const [x,y,r,a] of [[96,89,88,night?.24:.16],[318,106,88,night?.17:.12],[236,238,41,.06]]){
   ctx.fillStyle=gradient(x,y,r,[[0,'rgba(244,153,55,'+a+')'],[.45,'rgba(226,125,48,'+a*.45+')'],[1,'rgba(201,86,24,0)']]);ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  ctx.globalCompositeOperation='source-over';
 }
 function paint(mode){
  ctx.setTransform(3,0,0,3,0,0);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.fillStyle='#10101a';ctx.fillRect(0,0,480,270);
  if(mode==='concept'){ctx.drawImage(reference,0,0,480,270);return}
  ctx.drawImage(map.room_shell.img,0,0,480,270);
  if(mode==='empty')return;
  put('worn_runner',230,229);
  const people=['entry','service','hearth','night','hud'].includes(mode);
  const heroPos=mode==='service'||mode==='hud'?{x:312,y:160,dir:'up'}:mode==='hearth'?{x:174,y:115,dir:'up'}:{x:237,y:211,dir:'up'};
  const entities=layout.map(o=>({...o,type:'prop'}));
  if(people){entities.push({id:'rosa',cell:6,x:312,y:99,type:'actor'},...seats.map(p=>({...p,type:'actor'})),{id:'hero',...heroPos,type:'actor'})}
  // Interleave art and scale stand-ins by ground anchor; the service bar
  // obscures only the lower body behind it, not the head or approach.
  const sorted=entities.sort((a,b)=>a.y-b.y);
  for(const o of sorted){if(o.type==='actor')actor(o);else{shadow(o);put(o.id,o.x,o.y,o.scale||1)}}
  ctx.drawImage(map.front_cutaway.img,0,0,480,270);light(mode==='night');
 }
 function guides(on){
  const host=document.getElementById('guide');host.replaceChildren();host.classList.toggle('on',on);
  if(!on)return;
  const w=innerWidth,h=innerHeight,v=Math.min(w,h);const clamp=(min,val,max)=>Math.max(min,Math.min(max,val));
  // Values copied from current src/style.css for zero-safe-area landscape scopes.
  const joy=h<=340?84:clamp(92,.22*v,128),attack=clamp(60,.175*v,76),action=clamp(44,.125*v,54),near=attack+30,base=12,far=near+action+10,upper=base+attack+12;
  const draw=(label,x,y,bw,bh,round=true)=>{const d=document.createElement('div');d.className='hudmark'+(round?' circle':'');d.textContent=label;Object.assign(d.style,{left:x+'px',top:y+'px',width:bw+'px',height:bh+'px'});host.append(d)};
  draw('摇杆',14,h-12-joy,joy,joy);
  draw('互动',w-14-attack,h-base-attack,attack,attack);
  draw('技能',w-near-action,h-base-3-action,action,action);
  draw('技能',w-(near-10)-action,h-base-action-16-action,action,action);
  draw('技能',w-far-action,h-base-action*.55-action,action,action);
  draw('画笔',w-14-(attack-action)/2-action,h-upper-action,action,action,false);
  draw('药水',h<=340?114:joy+32,h-base-4-action,action,action,false);
  const rect=C.getBoundingClientRect(),s=rect.width/480;
  if(w-480*Math.min(w/480,h/270)<144){const bottom=h<=340?105:joy+24;draw('行囊',8,h-bottom-44,48,44,false);draw('暂停',64,h-bottom-44,48,44,false)}else{draw('行囊',8,8,62,44,false);draw('暂停',w-70,8,62,44,false)}
  draw('状态栏',rect.left+6*s,rect.top+6*s,147*s,57*s,false);draw('时间',rect.right-60*s,rect.top+8*s,54*s,16*s,false);
  const label=document.createElement('div');label.className='guide-title';label.textContent='触控与 HUD 遮挡示意 · 非实际交互';host.append(label);
 }
 let mode=params.get('view') in modes?params.get('view'):'entry';
 const render=()=>{
  paint(mode);guides(mode==='hud');
  for(const b of document.querySelectorAll('nav button')){b.classList.toggle('active',b.dataset.mode===mode);b.setAttribute('aria-pressed',String(b.dataset.mode===mode))}
  document.body.dataset.mode=mode;
 };
 for(const [id,label] of Object.entries(modes)){const b=document.createElement('button');b.dataset.mode=id;b.textContent=label;b.onclick=()=>{mode=id;render()};document.getElementById('tabs').append(b)}
 addEventListener('resize',()=>guides(mode==='hud'));
 window.__tavernV2={assets:assets.map(({id,logicalWidth,logicalHeight,kind,anchor})=>({id,logicalWidth,logicalHeight,kind,anchor})),layout,renderMode(id){if(!(id in modes))throw Error(id);mode=id;render()},modeNames:Object.keys(modes),actorScale:.85,heroWidth:45,npcWidth:42,heroFoot:94};
 render();document.body.dataset.ready='1';
})().catch(e=>{document.body.dataset.error=String(e);throw e});
</script>`
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const out=process.argv[2];if(!out)throw Error('Usage: node scripts/tavern-v2-preview.mjs output.html');
 fs.writeFileSync(out,tavernV2HTML());
}
