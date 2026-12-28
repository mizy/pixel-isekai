// Generate a self-contained visual review HTML from the delivered PNG kit.
// It illustrates one possible composition, NOT a game scene or map query.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export function previewHTML(dir){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'studio-art.json'),'utf8'));
 const assets=m.assets.map(a=>({...a,data:'data:image/png;base64,'+fs.readFileSync(path.join(dir,a.file)).toString('base64')}));
 return `<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>遗忘的画室 · 场景美术素材样板</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#1a1c29;color:#f3dfcf;font:14px -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;padding:14px}
h1{font-size:22px;margin:0 0 3px}p{color:#c4bdc9;line-height:1.5;margin:0 0 12px}
.wrap{width:min(100%,960px);margin:auto}.scene{background:#12141e;border:1px solid #564f62;border-radius:8px;overflow:hidden}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated;background:#171924}
h2{font-size:17px;margin:16px 0 8px}.kit{display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:8px}
figure{min-width:0;background:#2d2e3f;border:1px solid #454558;margin:0;padding:8px;border-radius:6px;display:flex;align-items:center;flex-direction:column;justify-content:flex-end;gap:5px}
figure img{image-rendering:pixelated;width:auto;height:auto;max-width:100%;max-height:140px;object-fit:contain}figcaption{font-size:11px;color:#d1c6d5;text-align:center;overflow-wrap:anywhere}small{color:#a6a0b0}.note{font-size:12px;margin-top:16px}
</style><div class="wrap"><h1>遗忘的画室 · 场景美术样板</h1><p>第二章 · 被遗忘的颜色｜19个独立模块 · 16px逻辑格 / 3×原生PNG · 非游戏实装</p>
<section class="scene"><canvas id="scene" width="480" height="270"></canvas></section><h2>可复用素材</h2><div class="kit" id="kit"></div>
<p class="note">组合仅用于视觉评审，区域、进出条件、碰撞、怪物、剧情和奖励尚未接入。<br>墙边家具独立素材，中央保留自由空间；样板未定义任何可交互点。</p></div>
<script>
const assets=${JSON.stringify(assets)};
const names={paper_floor:'纸面底砖',paper_crease:'折痕纸砖',paper_pigment:'残色纸砖',wall:'旧墙基块',window:'褪色窗框',empty_frame:'缺稿画框',door_trim:'透明门框饰件',paper_cabinet:'旧稿柜',easel:'立式画架',easel_study:'人物草稿画架',drawing_table:'作画长桌',canvases:'堆叠画板',stool:'旧木凳',paper_scraps:'散落画稿',ink_stain:'干墨痕',pigment_tray:'颜料盘',large_canvas:'未完成的大画布',pinned_studies:'墙上旧稿',torn_folio:'破损大张画稿'};
function assert(x,m){if(!x)throw Error(m)}
(async()=>{
const c=document.getElementById('scene'),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;
const map={};for(const a of assets){const img=new Image();img.src=a.data;await img.decode();assert(img.width===a.logicalWidth*3&&img.height===a.logicalHeight*3,'size '+a.id);map[a.id]={...a,img};}
const draw=(id,x,y)=>{const a=map[id];ctx.drawImage(a.img,x,y,a.logicalWidth,a.logicalHeight)};
const at=(id,x,y)=>{const a=map[id];draw(id,x-a.anchor.x,y-a.anchor.y)};
ctx.fillStyle='#181927';ctx.fillRect(0,0,480,270);
const f=['paper_floor','paper_crease','paper_pigment'];
for(let z=3;z<15;z++)for(let x=2;x<28;x++){
 if(x>=11&&x<=12&&(z<6||z>12))continue;
 const n=(x*19+z*11+x*z*3)%23;draw(n<3?f[2]:n<9?f[1]:f[0],x*16,z*16);
}
// Top and partition are only sample composition, no runtime geometry.
for(let x=2;x<28;x++)draw('wall',x*16,16);
ctx.fillStyle='#373847';ctx.fillRect(16,48,16,192);ctx.fillRect(448,48,16,192);
ctx.fillStyle='#464755';ctx.fillRect(29,48,3,192);ctx.fillRect(448,48,3,192);
for(let z=3;z<6;z++){ctx.fillStyle='#363746';ctx.fillRect(11*16,z*16,32,16);ctx.fillStyle='#535361';ctx.fillRect(11*16,z*16,2,16);}
for(let z=13;z<15;z++){ctx.fillStyle='#363746';ctx.fillRect(11*16,z*16,32,16);ctx.fillStyle='#535361';ctx.fillRect(11*16,z*16,2,16);}
ctx.fillStyle='#303240';ctx.fillRect(32,240,8,10);ctx.fillRect(88,240,360,10);
ctx.fillStyle='#555365';ctx.fillRect(32,240,8,2);ctx.fillRect(88,240,360,2);
for(let x=3;x<5;x++)draw('paper_floor',x*16,240);
// Visible empty trim at the sample entry; no logic or obstacle implied.
at('door_trim',64,245);at('window',78,51);at('pinned_studies',148,48);
at('empty_frame',245,49);at('empty_frame',424,49);at('window',318,51);
const props=[
 ['paper_cabinet',52,89],['paper_cabinet',94,89],['canvases',154,94],
 ['drawing_table',82,142],['stool',112,158],['easel_study',145,176],['canvases',44,212],
 ['large_canvas',344,109],['easel_study',256,112],['canvases',409,101],
 ['drawing_table',425,155],['stool',398,159],['easel',231,222]
];
for(const [id,x,y] of [['torn_folio',102,196],['paper_scraps',162,116],['ink_stain',64,153],['paper_scraps',248,125],['ink_stain',421,171],['paper_scraps',383,109],['pigment_tray',406,191],['torn_folio',416,218]])at(id,x,y);
props.sort((a,b)=>a[2]-b[2]);for(const p of props)at(...p);
for(const a of assets){const figure=document.createElement('figure'),img=new Image();img.src=a.data;img.width=a.logicalWidth*2;img.height=a.logicalHeight*2;const cap=document.createElement('figcaption');cap.textContent=names[a.id]+' · '+a.logicalWidth+'×'+a.logicalHeight;figure.append(img,cap);document.getElementById('kit').append(figure)}
document.body.dataset.ready='1';window.__studioArt={assets:assets.map(({id,kind,logicalWidth,logicalHeight,anchor})=>({id,kind,logicalWidth,logicalHeight,anchor})),width:c.width,height:c.height};
})().catch(e=>{document.body.dataset.error=String(e);throw e});
</script>`
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const dir=process.argv[2]??'public/assets/environments/forgotten-studio';
 const out=process.argv[3];if(!out)throw new Error('Usage: node scripts/forgotten-studio-preview.mjs <kit-directory> <output.html>');
 fs.writeFileSync(out,previewHTML(dir));
}
