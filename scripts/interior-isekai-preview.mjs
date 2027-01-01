// Reusable architecture + furniture assembly demonstration, not a game room.
import {residentReference} from './ai-art/bake-residents.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root='art-source/interior-isekai-v1/baked';
const encode=(f,mime='image/png')=>'data:'+mime+';base64,'+fs.readFileSync(f).toString('base64');
export function interiorIsekaiHTML(dir=root,repo='.'){
 const spec=JSON.parse(fs.readFileSync(path.join(dir,'interior-art.json'),'utf8'));
 const assets=spec.assets.map(a=>({...a,data:encode(path.join(dir,a.file))}));
 const actor={hero:encode(path.join(repo,'public/assets/web/dawn-hero.webp'),'image/webp'),cast:residentReference()};
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>像素尽头 · 异世界室内素材库</title>
<style>*{box-sizing:border-box}body{background:#121a29;color:#f8e7ce;margin:0;font:14px -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif}.wrap{max-width:1240px;margin:auto;padding:12px}h1{margin:0 0 4px;font-size:21px}p{color:#b9cbd0;margin:6px 0;line-height:1.5}nav{display:flex;flex-wrap:wrap;gap:7px;margin:10px 0}button{font:inherit;border:1px solid #4c747b;background:#223746;color:#f8e7ce;border-radius:8px;min-height:44px;padding:0 12px;cursor:pointer}button[aria-pressed=true]{background:#2f7877;border-color:#cde4d1}.scene{background:#101726;border:1px solid #5a7d7d;border-radius:8px;overflow:hidden}canvas{display:block;width:100%;height:auto;aspect-ratio:16/9;margin:auto}.full .wrap{max-width:none;padding:0}.full h1,.full p,.full nav{display:none}.full .scene{height:100vh;display:grid;place-items:center;border:0;border-radius:0}.full canvas{width:min(100vw,calc(100vh*16/9));max-height:100vh}.catalog{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}.tile{border:1px solid #4c747b;border-radius:8px;text-align:center;background:#1b2c3a;padding:7px 7px 8px;min-width:0}.tile img{width:100%;height:92px;object-fit:contain;display:block;background:repeating-conic-gradient(#263b4b 0% 25%,#304654 0% 50%) 50%/12px 12px;border-radius:4px;margin-bottom:4px}.tile small{color:#bac5ce;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hide{display:none}</style>
<div class="wrap"><h1>异世界 · 可复用室内素材库</h1><p>43 个共用素材 + 12 个酒馆专用素材 + 12 个公会专用素材。三层大厅为同一套素材的独立组合预览，不代表游戏楼层已实现。</p><nav id="tabs"></nav><section id="catalog" class="catalog hide"></section><div class="scene" id="frame"><canvas id="scene" width="1920" height="1080" aria-label="独立楼层地图美术样板"></canvas></div><p>16 px 逻辑网格 / 3× HD / 真实原角色图集的世界比例。楼梯、门和高低层连通仅表达美术意图，不创建实际碰撞或切层逻辑。</p></div>
<script>
const assets=${JSON.stringify(assets)},actors=${JSON.stringify(actor)};const modes={catalog:'素材库（67）',shell:'一层 · 空建筑',floor1:'一层 · 公会大厅',floor2:'二层 · 阅读与客房',floor3:'三层 · 魔法工坊'};
const names=['普通墙','窗墙','开口拱门','柱','直栏杆','转角栏杆','北向楼梯','楼梯平台','月鹿高拱','木门','晶石吊灯','墙壁灯','圆桌','单椅','长椅','双人床','书柜','药剂柜','吧台','矮柜','壁炉','小木箱','大木箱','盆栽','案台','暖木地板','浅木地板','灰石地板','奶油砖','青蓝砖','一对楼梯 · 下层上行','一对楼梯 · 上层下行','短梯口 · 上行','短梯口 · 下行','北墙完整板','西墙端部','东墙端部','前景矮墙','北墙连续件','西墙连续件','东墙连续件','短上梯前景框','短下梯前景框','月鹿挂徽','蘑菇汤锅','蘑菇汤碗','汤餐托盘','酒杯','木桶架','食材袋','厨房案台','面包篮','食品壁架','柴火篮','旅行背包','公会盾徽','委托告示板','接待柜台','卷轴档案架','战略地图桌','登记簿','封缄委托','公会旗','训练展示','公会物资箱','公会落地晶灯','地图篮'];
const C=document.getElementById('scene'),c=C.getContext('2d'),params=new URLSearchParams(location.search),MAP={},catalog=document.getElementById('catalog');
if(params.get('full')==='1')document.body.classList.add('full');
const load=async src=>{const im=new Image();im.src=src;await im.decode();return im};
const B=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
const ellipse=(x,y,rx,ry,color)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill()};
function put(id,x,y,scale=1){const a=MAP[id];c.drawImage(a.img,x-a.anchor.x*scale,y-a.anchor.y*scale,a.logicalWidth*scale,a.logicalHeight*scale)}
function pattern(id,x,y,w,h){const a=MAP[id];c.save();c.beginPath();c.rect(x,y,w,h);c.clip();for(let j=y;j<y+h;j+=a.logicalHeight)for(let i=x;i<x+w;i+=a.logicalWidth)c.drawImage(a.img,i,j,a.logicalWidth,a.logicalHeight);c.restore()}
function rug(x,y,w,h,color='#347477'){B(x+2,y+3,w,h,'#784f3f');B(x,y,w,h,color);B(x+2,y+2,w-4,h-4,'#dfbb75');B(x+5,y+5,w-10,h-10,color);for(let j=y+16;j<y+h-11;j+=24){B(x+w/2-2,j,4,10,'#d3b476');B(x+w/2-5,j+3,10,4,'#d3b476')} }
function wall(side,floor){pattern(floor,42,100,556,225);B(38,100,7,225,'#8b5c40');B(41,100,4,225,'#e2ad73');B(594,100,7,225,'#734937');B(594,100,3,225,'#e9ad77');B(42,320,245,9,'#a46840');B(353,320,245,9,'#a46840');B(42,320,246,3,'#e9b87d');B(353,320,245,3,'#e9b87d');B(288,320,65,9,'#d9c7aa');B(42,100,556,8,'rgba(65,33,37,.18)');
 const wallIds=side===1?['wall_plain','wall_window','wall_plain','high_arch_moon_deer','wall_plain','wall_window','wall_plain','wall_window','wall_plain']:side===2?['wall_window','wall_plain','wall_window','wall_open_arch','wall_plain','wall_window','wall_plain','wall_window','wall_plain']:['wall_plain','wall_window','wall_plain','wall_window','high_arch_moon_deer','wall_window','wall_plain','wall_window','wall_plain'];
 for(let i=0;i<wallIds.length;i++)put(wallIds[i],72+i*62,105,1);
 for(let j=145;j<=300;j+=78){put('column',41,j,.7);put('column',599,j,.7)}
 }
const stairLinks=[{id:'A',from:1,to:2,x:560,y:240,footprint:[4,6],lowerEntry:[560,256],upperEntry:[560,128]},{id:'B',from:2,to:3,x:80,y:288,footprint:[4,6],lowerEntry:[80,304],upperEntry:[80,176]}];
const props={
 1:[['bookcase',98,132],['potion_cabinet',158,132],['bar_counter',141,172],['flower_planter',54,141],['hearth',456,146],['flower_planter',392,139],['round_table',451,211],['chair_front',420,220],['chair_front',482,220],['bench',437,266],['round_table',146,256],['chair_front',109,263],['chair_front',181,263],['bench',146,226,.8],['flower_planter',67,281],['chest_small',482,267]],
 2:[['double_bed',137,171],['chest_drawer',185,162],['double_bed',245,171],['chest_small',270,174],['bookcase',420,138],['bookcase',472,138],['flower_planter',395,143],['writing_desk',450,204],['chair_front',450,230],['round_table',179,260],['chair_front',145,265],['chair_front',215,265],['bench',438,279]],
 3:[['bookcase',128,136],['potion_cabinet',181,136],['potion_cabinet',234,136],['writing_desk',181,188],['chair_front',181,219],['hearth',476,137],['chest_large',432,145],['writing_desk',463,215],['flower_planter',385,146],['round_table',195,270],['chair_front',160,277],['chair_front',230,277],['chest_small',389,291]]
};
let hero,cast;
function person(o){const w=(o.hero?45:42)*.85;ellipse(o.x,o.y,7,2.4,'#62402b66');c.drawImage(o.hero?hero:cast,(o.cell%4)*96,Math.floor(o.cell/4)*96,96,96,o.x-w/2,o.y-w*94/96,w,w)}
function drawFloor(n,empty){c.setTransform(3,0,0,3,0,0);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';B(0,0,640,360,'#101727');wall(n,n===3?'floor_gray_stone':n===2?'floor_pale_wood':'floor_honey_wood');
 if(n!==3){rug(293,113,53,198,n===1?'#357878':'#7c6b9d');rug(n===1?83:121,217,n===1?129:126,82,n===1?'#6e739b':'#587b80');if(n===1)rug(396,170,105,82,'#6e739b');else rug(396,161,105,88,'#6d719a');}else{pattern('floor_teal_tile',281,127,76,154);rug(299,139,40,130,'#405c8a')}
 // Matching footprint on both floors. The upper north mouth opens to a
 // landing on the same plane; the southern fall edge is guarded. Each stair
 // is a single architectural module with separate lower/upper cutaway art.
 const stair=(upper,x,y)=>{const right=x>320,edge=right?x+25:42;const w=right?598-edge:x-25-edge;B(edge,y-96,w,96,'#8f6047');B(right?edge+w-3:edge,y-96,3,96,'#b17e55');B(edge,y-96,w,2,'#dfac78');put(upper?'stair_link_upper':'stair_link_lower',x,y);};
 for(const link of stairLinks)if(n===link.from||n===link.to)stair(n===link.to,link.x,link.y);
 if(n===3){put('bookcase',551,144);put('flower_planter',580,162)}
 if(n===2){B(206,106,8,81,'#9e6747');B(207,107,4,80,'#e7be85');put('column',210,188,.55);}
 for(const x of [252,370])put('crystal_pendant',x,125,.9);for(const x of [55,585])put('wall_lantern',x,140,.9);
 if(!empty){const entries=props[n].map(([id,x,y,scale=1])=>({id,x,y,scale}));entries.push({hero:true,cell:4,x:319,y:278},{hero:false,cell:6,x:n===1?137:149,y:n===1?137:176},{hero:false,cell:13,x:409,y:254});entries.sort((a,b)=>a.y-b.y);for(const o of entries){if('hero'in o)person(o);else{const a=MAP[o.id];ellipse(o.x,o.y-1,a.artWidth*.35*o.scale,4,'#4c2d2b45');put(o.id,o.x,o.y,o.scale)}}}
 // A small warm and cool lighting pass affects the art, not gameplay brightness.
 c.globalCompositeOperation='screen';for(const [x,y,r,co] of [[252,143,56,'rgba(98,183,243,.13)'],[370,143,56,'rgba(98,183,243,.13)'],[455,151,54,'rgba(232,146,68,.16)']]){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,co);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)}c.globalCompositeOperation='source-over';
 B(0,338,640,22,'#172637');c.fillStyle='#e2d7b8';c.font='bold 9px sans-serif';c.fillText('F'+n+' · '+(n===1?'GUILD HALL':n===2?'GUEST ROOMS / LIBRARY':'ARCANE WORKSHOP')+'   /   REUSABLE ART MODULES',42,351);
}
let mode=params.get('view') in modes?params.get('view'):'floor1';function show(id){if(!(id in modes))throw Error(id);mode=id;const isCatalog=id==='catalog';catalog.classList.toggle('hide',!isCatalog);document.getElementById('frame').classList.toggle('hide',isCatalog);if(!isCatalog)drawFloor(id==='shell'?1:Number(id.slice(-1)),id==='shell');for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b.dataset.mode===id));document.body.dataset.mode=id}
(async()=>{for(let i=0;i<assets.length;i++){const a=assets[i],img=await load(a.data);if(img.width!==a.logicalWidth*3||img.height!==a.logicalHeight*3)throw Error('size '+a.id);MAP[a.id]={...a,img};const d=document.createElement('div');d.className='tile';const n=names[i];d.innerHTML='<img alt="'+n+'"><strong>'+n+'</strong><small>'+a.artWidth+' × '+a.artHeight+' px</small>';d.firstChild.src=a.data;catalog.append(d)}[hero,cast]=await Promise.all([load(actors.hero),load(actors.cast)]);for(const [id,label] of Object.entries(modes)){const b=document.createElement('button');b.dataset.mode=id;b.textContent=label;b.onclick=()=>show(id);document.getElementById('tabs').append(b)}window.__interiorIsekai={show,modes:Object.keys(modes),assets:assets.map(({data,...a})=>a),stairLinks,actorScale:.85};show(mode);document.body.dataset.ready='1'})().catch(e=>{document.body.dataset.error=String(e);throw e});
</script>`;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){if(!process.argv[2])throw Error('preview output missing');fs.writeFileSync(process.argv[2],interiorIsekaiHTML())}
