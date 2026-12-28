// Standalone composition samples, never game maps or interaction entrypoints.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export function townPreviewHTML(dir){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'town-interior-art.json'),'utf8'));
 const assets=m.assets.map(a=>({...a,data:'data:image/png;base64,'+fs.readFileSync(path.join(dir,a.file)).toString('base64')}));
 return `<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>晨星镇公会 · 独立美术样板</title>
<style>*{box-sizing:border-box}body{margin:0;padding:12px;background:#171c26;color:#f5dfbd;font:14px -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif}.wrap{width:min(100%,960px);margin:auto}h1{font-size:22px;margin:0 0 3px}p{margin:0 0 10px;line-height:1.4;color:#cbd1cf}h2{font-size:17px;margin:15px 0 6px}.scene{border:1px solid #465266;border-radius:7px;overflow:hidden;background:#131723}canvas{display:block;width:100%;height:auto;image-rendering:pixelated;margin:auto}@media (orientation:landscape) and (max-height:600px){.scene canvas{width:auto;max-width:100%;height:calc(100vh - 82px)}}.kit{display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:8px}figure{margin:0;border:1px solid #425067;border-radius:6px;background:#293246;padding:8px;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:5px}figure img{image-rendering:pixelated;width:auto;height:auto;max-width:100%;max-height:140px;object-fit:contain}figcaption{font-size:11px;text-align:center;color:#ded6c9;overflow-wrap:anywhere}.note{font-size:12px;margin-top:12px;color:#acb8c5}</style>
<div class="wrap"><h1>晨星镇公会 · 场景美术样板</h1><p>24个独立模块 · 16px逻辑格 / 3×原生PNG · 非游戏实装</p>
<div class="scene"><canvas id="guild" width="480" height="270"></canvas></div>
<h2>可复用城镇室内基础 · 不含公会专属标志</h2><div class="scene"><canvas id="common" width="480" height="270"></canvas></div>
<h2>公会专属与通用素材</h2><div id="kit" class="kit"></div>
<p class="note">组合仅示意接待区、等候区和留白的入口动线，不定义任务或碰撞。委托栏为低调墙边美术，原地图米拉与室外实际委托板不移动、不增加交互。</p></div>
<script>
const assets=${JSON.stringify(assets)};
const names={wood_floor:'木地板',wood_floor_worn:'磨损木板',wood_floor_knot:'木节木板',stone_floor:'米灰石砖',stone_floor_crack:'旧石砖',timber_wall:'木梁灰泥墙',timber_post:'木梁柱',warm_window:'暖色窗格',arch_trim:'透明门框',long_table:'长木桌',bench:'长凳',stool:'旧凳',book_cabinet:'藏册柜',wood_crate:'木收纳箱',wall_sconce:'壁灯素材',notice_papers:'散页',mug_set:'木杯组合',cloak_rack:'旧披风挂架',blue_rug:'蓝金边织毯',guild_crest:'剑盾纹章',guild_banner:'蓝金星旗',quest_board:'委托纸板',reception_counter:'公会接待台',ledger:'登记卷册'};
(async()=>{
 const map={};for(const a of assets){const img=new Image();img.src=a.data;await img.decode();if(img.width!==a.logicalWidth*3||img.height!==a.logicalHeight*3)throw Error('asset size '+a.id);map[a.id]={...a,img};}
 function paint(canvas,isGuild){
  const c=document.getElementById(canvas),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;
  const draw=(id,x,y)=>{const a=map[id];ctx.drawImage(a.img,x,y,a.logicalWidth,a.logicalHeight)};
  const at=(id,x,y)=>{const a=map[id];draw(id,x-a.anchor.x,y-a.anchor.y)};
  ctx.fillStyle='#151925';ctx.fillRect(0,0,480,270);
  const wood=['wood_floor','wood_floor_worn','wood_floor_knot'];
  for(let z=3;z<15;z++)for(let x=2;x<28;x++){
   const n=(x*19+z*11+x*z*3)%23;
   const stone=(x>=12&&x<=17&&z>=12);
   draw(stone?(n===4?'stone_floor_crack':'stone_floor'):wood[n<4?2:n<9?1:0],x*16,z*16);
  }
  for(let x=2;x<28;x++)draw('timber_wall',x*16,16);
  // Side and lower architectural trim merely illustrate room boundaries.
  ctx.fillStyle='#5e4439';ctx.fillRect(20,48,12,192);ctx.fillRect(448,48,12,192);
  ctx.fillStyle='#b18a60';ctx.fillRect(30,48,2,192);ctx.fillRect(448,48,2,192);
  ctx.fillStyle='#44383b';ctx.fillRect(32,240,176,12);ctx.fillRect(272,240,176,12);
  ctx.fillStyle='#87664e';ctx.fillRect(32,240,176,2);ctx.fillRect(272,240,176,2);
  for(let x=13;x<=16;x++)draw('stone_floor',x*16,240);
  for(const x of [38,133,344,442])at('timber_post',x,51);
  for(const x of [90,392])at('warm_window',x,48);
  at('arch_trim',240,250);
  // Subtle baked-looking atmosphere in the SAMPLE only. No runtime new light.
  for(const x of [92,394]){
   const g=ctx.createRadialGradient(x,65,5,x,65,90);
   g.addColorStop(0,'rgba(238,186,105,.17)');g.addColorStop(1,'rgba(238,186,105,0)');
   ctx.fillStyle=g;ctx.fillRect(x-90,48,180,110);
  }
  if(isGuild){
   // A clear first sightline from the threshold, toward the reception desk.
   at('blue_rug',240,220);
   at('guild_crest',240,48);at('guild_banner',165,65);at('guild_banner',315,65);
   at('wall_sconce',211,49);at('wall_sconce',269,49);
   at('book_cabinet',48,98);at('book_cabinet',430,98);
   at('quest_board',101,123);at('wood_crate',58,164);at('cloak_rack',128,52);
   at('bench',380,99);at('long_table',380,128);at('mug_set',380,109);at('bench',380,146);
   at('bench',380,171);at('long_table',380,198);at('mug_set',392,179);at('bench',380,216);
   at('stool',112,182);at('wood_crate',49,216);
   at('reception_counter',240,108);at('ledger',228,84);
   // Only static decorative paper, no quest marker or text.
   at('notice_papers',115,135);
  }else{
   // Same sixteen common pieces only, plausible furnished town room.
   at('book_cabinet',68,98);at('book_cabinet',402,98);at('cloak_rack',247,49);
   at('wall_sconce',160,49);at('wall_sconce',320,49);
   at('bench',121,115);at('long_table',121,144);at('mug_set',121,125);at('bench',121,163);
   at('long_table',360,157);at('mug_set',370,138);at('bench',360,176);at('stool',397,157);
   at('wood_crate',58,208);at('notice_papers',140,181);at('notice_papers',382,203);
  }
 }
 paint('guild',true);paint('common',false);
 for(const a of assets){const f=document.createElement('figure'),img=new Image();img.src=a.data;img.width=a.logicalWidth*2;img.height=a.logicalHeight*2;const caption=document.createElement('figcaption');caption.textContent=names[a.id]+' · '+a.logicalWidth+'×'+a.logicalHeight;f.append(img,caption);document.getElementById('kit').append(f);}
 window.__townInterior={assets:assets.map(({id,kind,group,logicalWidth,logicalHeight,anchor})=>({id,kind,group,logicalWidth,logicalHeight,anchor})),width:480,height:270};
 document.body.dataset.ready='1';
})().catch(e=>{document.body.dataset.error=String(e);throw e});
</script>`
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const dir=process.argv[2]??'public/assets/environments/town-interiors',out=process.argv[3];
 if(!out)throw new Error('Usage: node scripts/town-interior-preview.mjs <kit-directory> <output.html>');
 fs.writeFileSync(out,townPreviewHTML(dir));
}
