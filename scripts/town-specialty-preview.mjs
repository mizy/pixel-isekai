// Independent visual review of two art arrangements; not a game map.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export function specialtyPreviewHTML(dir){
 const spec=JSON.parse(fs.readFileSync(path.join(dir,'town-specialty-art.json'),'utf8'));
 const sharedManifest=path.resolve(dir,spec.sharedKit.manifest);
 const shared=JSON.parse(fs.readFileSync(sharedManifest,'utf8')).assets.filter(a=>a.group===spec.sharedKit.group);
 const files=(assets,base)=>assets.map(a=>({...a,data:'data:image/png;base64,'+fs.readFileSync(path.join(base,a.file)).toString('base64')}));
 const assets=[...files(spec.assets,dir),...files(shared,path.dirname(sharedManifest))];
 return `<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>晨星镇 · 醉月鹿酒馆与铁匠铺</title>
<style>*{box-sizing:border-box}body{margin:0;padding:8px 12px;background:#191d27;color:#f5e4ca;font:14px -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif}.wrap{width:min(100%,960px);margin:auto}header{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:44px;margin-bottom:6px}h1{font-size:18px;margin:0 auto 0 0}button{font:inherit;font-size:13px;border:1px solid #665e50;background:#2d3037;color:#e1d4c1;border-radius:6px;min-height:42px;padding:0 12px;cursor:pointer}button[aria-selected=true]{background:#69503a;border-color:#c89b62;color:#fff0ca}.scene{border:1px solid #474d5b;border-radius:7px;overflow:hidden;background:#131723}canvas{display:block;width:100%;height:auto;image-rendering:pixelated;margin:auto}canvas[hidden]{display:none}h2{font-size:17px;margin:14px 0 6px}.kit{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px}figure{margin:0;background:#303341;border:1px solid #545665;border-radius:6px;padding:8px;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:5px}figure img{image-rendering:pixelated;max-width:100%;height:auto;width:auto;max-height:135px;object-fit:contain}figcaption{text-align:center;font-size:11px;overflow-wrap:anywhere}p{font-size:12px;color:#c5c7cc;line-height:1.55}@media(orientation:landscape) and (max-height:600px){.scene canvas{width:auto;max-width:100%;height:calc(100vh - 70px)}}@media(max-width:640px){h1{font-size:15px}button{padding:0 9px}}</style>
<div class="wrap"><header><h1>晨星镇 · 室内艺术样板</h1><button type="button" id="show-tavern" aria-selected="true">醉月鹿酒馆</button><button type="button" id="show-smithy" aria-selected="false">铁匠铺</button></header>
<div class="scene"><canvas id="tavern" width="480" height="270" aria-label="醉月鹿酒馆美术样板"></canvas><canvas id="smithy" width="480" height="270" aria-label="铁匠铺美术样板" hidden></canvas></div>
<p>16张全新原创 · 复用18张城镇通用素材 · 非游戏实装，未定义入口、任务、交互与碰撞。</p>
<h2>酒馆专属 · 8件</h2><div id="tavern-kit" class="kit"></div><h2>铁匠铺专属 · 8件</h2><div id="smithy-kit" class="kit"></div><h2>跨房间复用 · 18件基础组件（原图）</h2><div id="town_common-kit" class="kit"></div></div>
<script>
const assets=${JSON.stringify(assets)};
const names={moon_deer_sign:'醉月鹿徽牌',tavern_bar:'暖木吧台',cask:'木酒桶',bottle_rack:'瓶罐酒架',soup_pot:'蘑菇浓汤锅',soup_bowl:'蘑菇汤碗',tavern_hearth:'石壁炉',hanging_utensils:'挂厨具',stone_forge:'炭火锻炉',anvil:'铁砧',bellows:'风箱',quench_tub:'淬火槽',ore_ingots:'矿石和铁锭',tool_rack:'墙上工具架',forge_workbench:'锻造台',weapon_display:'展示架'};
(async()=>{
 const map={};for(const a of assets){const img=new Image();img.src=a.data;await img.decode();if(img.width!==a.logicalWidth*3||img.height!==a.logicalHeight*3)throw Error('asset size '+a.id);map[a.id]={...a,img};}
 const uses={tavern:{},smithy:{}};
 function paint(room){
  const c=document.getElementById(room),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;
  const draw=(id,x,y)=>{const a=map[id];ctx.drawImage(a.img,x,y,a.logicalWidth,a.logicalHeight);uses[room][id]=(uses[room][id]||0)+1};
  const at=(id,x,y)=>{const a=map[id];draw(id,x-a.anchor.x,y-a.anchor.y)};
  const shade=(x,y,r,a)=>{const g=ctx.createRadialGradient(x,y,4,x,y,r);g.addColorStop(0,'rgba(246,179,98,'+a+')');g.addColorStop(1,'rgba(246,179,98,0)');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r)};
  const tavern=room==='tavern';
  ctx.fillStyle='#171922';ctx.fillRect(0,0,480,270);
  for(let z=3;z<15;z++)for(let x=2;x<28;x++){
   const n=(x*19+z*11+x*z*3)%23,stone=tavern?(x<=7&&z<=7||x>=12&&x<=17&&z>=13):!(x<=10&&z>=4&&z<=13);
   draw(stone?(n===4?'stone_floor_crack':'stone_floor'):['wood_floor','wood_floor_worn','wood_floor_knot'][n<4?2:n<9?1:0],x*16,z*16);
  }
  // Common plaster wall and accessible visual floor only. Smithy gets a heavy stone apron.
  for(let x=2;x<28;x++)draw('timber_wall',x*16,16);
  if(!tavern){
   ctx.fillStyle='#625e5e';ctx.fillRect(32,37,416,12);
   for(let x=32;x<448;x+=16){ctx.fillStyle='#858080';ctx.fillRect(x+1,38,14,9);ctx.fillStyle='#ada29a';ctx.fillRect(x+2,39,12,1)}
  }
  ctx.fillStyle=tavern?'#5e4439':'#625e5e';ctx.fillRect(20,48,12,192);ctx.fillRect(448,48,12,192);
  ctx.fillStyle=tavern?'#b18a60':'#a79d8e';ctx.fillRect(30,48,2,192);ctx.fillRect(448,48,2,192);
  ctx.fillStyle='#44383b';ctx.fillRect(32,240,176,12);ctx.fillRect(272,240,176,12);ctx.fillStyle='#87664e';ctx.fillRect(32,240,176,2);ctx.fillRect(272,240,176,2);
  for(let x=13;x<=16;x++)draw('stone_floor',x*16,240);
  for(const x of [38,134,344,442])at('timber_post',x,51);
  for(const x of (tavern?[131,355]:[245]))at('warm_window',x,48);
  at('arch_trim',240,250);
  shade(111,64,90,.14);shade(366,64,90,.14);
  if(tavern){
   // Fire and service behind the bar; two seated islands to the left, a clear entrance.
   shade(75,95,104,.20);
   at('tavern_hearth',74,90);at('hanging_utensils',169,54);
   at('moon_deer_sign',278,51);at('bottle_rack',406,90);
   at('cask',429,130);at('cask',396,130);at('wood_crate',423,205);
   at('tavern_bar',310,111);at('soup_pot',336,85);at('mug_set',299,82);
   at('stool',272,142);at('stool',311,142);at('stool',350,142);
   at('bench',111,129);at('long_table',111,157);at('soup_bowl',102,138);at('mug_set',126,138);at('bench',111,176);
   at('bench',352,203);at('long_table',352,223);at('soup_bowl',337,202);at('mug_set',367,204);at('stool',399,223);
   at('cloak_rack',49,124);at('wall_sconce',205,47);at('wall_sconce',326,47);
  }else{
   // Heavy stone workshop: forge and tools, separate quench and workbench, open middle.
   ctx.fillStyle='rgba(48,42,43,.16)';ctx.fillRect(272,48,176,128);shade(367,96,112,.21);
   at('tool_rack',82,64);at('weapon_display',170,72);at('stone_forge',366,96);
   at('bellows',300,105);at('ore_ingots',415,116);at('quench_tub',393,162);
   at('forge_workbench',97,113);at('wood_crate',50,157);
   at('anvil',304,162);at('ore_ingots',95,188);at('wood_crate',51,211);
   at('wall_sconce',215,49);at('wall_sconce',438,49);
   // Sparse charcoal-like floor wear in empty fringe; no hotspot or interaction.
   ctx.fillStyle='#817971';for(const [x,y] of [[348,124],[358,135],[332,117],[409,179],[430,182],[102,166]])ctx.fillRect(x,y,4,2);
  }
 }
 paint('tavern');paint('smithy');
 for(const a of assets){const f=document.createElement('figure'),img=new Image();img.src=a.data;img.width=a.logicalWidth*2;img.height=a.logicalHeight*2;const caption=document.createElement('figcaption');caption.textContent=(names[a.id]||a.id)+' · '+a.logicalWidth+'×'+a.logicalHeight;f.append(img,caption);document.getElementById(a.group+'-kit').append(f);}
 for(const room of ['tavern','smithy'])document.getElementById('show-'+room).onclick=()=>{for(const id of ['tavern','smithy']){document.getElementById(id).hidden=id!==room;document.getElementById('show-'+id).setAttribute('aria-selected',String(id===room))}};
 window.__townSpecialty={assets:assets.map(({id,kind,group,logicalWidth,logicalHeight,anchor})=>({id,kind,group,logicalWidth,logicalHeight,anchor})),width:480,height:270,uses};
 document.body.dataset.ready='1';
})().catch(e=>{document.body.dataset.error=String(e);throw e});
</script>`
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const dir=process.argv[2]??'public/assets/environments/town-specialties',out=process.argv[3];
 if(!out)throw new Error('Usage: node scripts/town-specialty-preview.mjs <kit-directory> <output.html>');
 fs.writeFileSync(out,specialtyPreviewHTML(dir));
}
