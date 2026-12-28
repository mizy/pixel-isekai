// Small-house art rehearsal for short wall-integrated floor links. Standalone
// preview of the same unified library, not a room, route or floor-state system.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root='art-source/interior-isekai-v1/baked';const encode=(file,mime='image/png')=>'data:'+mime+';base64,'+fs.readFileSync(file).toString('base64');
export function compactIsekaiHTML(dir=root,repo='.'){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'interior-art.json'),'utf8'));
 const ids=['short_stair_portal_up','short_stair_portal_down','short_stair_frame_up','short_stair_frame_down','wall_north_panel','wall_north_run','wall_west_end','wall_east_end','wall_west_run','wall_east_run','wall_foreground_cutaway','column','wall_window','floor_honey_wood','floor_pale_wood','floor_cream_tile','hearth','flower_planter','round_table','chair_front','double_bed','writing_desk','chest_drawer','bookcase','wall_lantern'];
 const assets=m.assets.filter(a=>ids.includes(a.id)).map(a=>({...a,data:encode(path.join(dir,a.file))}));
 const atlas={hero:encode(path.join(repo,'public/assets/web/dawn-hero.webp'),'image/webp'),cast:encode(path.join(repo,'public/assets/web/dawn-cast.webp'),'image/webp')};
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>像素尽头 · 紧凑楼梯与拼接建筑</title>
<style>*{box-sizing:border-box}body{margin:0;background:#14212d;color:#f2e4cf;font:14px -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif}.wrap{max-width:1000px;margin:auto;padding:12px}h1{font-size:21px;margin:0 0 5px}p{color:#b6c8cf;margin:6px 0;line-height:1.6}nav{display:flex;flex-wrap:wrap;gap:7px;margin:10px 0}button{font:inherit;border:1px solid #537779;background:#203747;color:#f8e7ce;border-radius:9px;min-height:44px;padding:0 13px;cursor:pointer}button[aria-pressed=true]{background:#367879;border-color:#c0e3cf}.frame{background:#101727;border:1px solid #58797d;border-radius:8px;overflow:hidden}canvas{display:block;width:100%;height:auto;aspect-ratio:16/9;margin:auto}.full .wrap{max-width:none;padding:0}.full h1,.full p,.full nav{display:none}.full .frame{height:100vh;display:grid;place-items:center;border:0;border-radius:0}.full canvas{width:min(100vw,calc(100vh*16/9));max-height:100vh}</style>
<div class="wrap"><h1>异世界室内 · 标准短楼梯口</h1><p>同一建筑上下楼层共享短楼梯口、墙体和门口坐标。室内素材组合示范，非实际游戏房间。</p><nav id="tabs"></nav><div class="frame"><canvas id="scene" width="1440" height="810"></canvas></div><p>原角色尺度 45/42×0.85；两层独立显示，同一入口落点。姿态为静态演示，不实现互动、碰撞或楼层切换。</p></div>
<script>
const assets=${JSON.stringify(assets)},sources=${JSON.stringify(atlas)},map={},C=document.getElementById('scene'),c=C.getContext('2d');const params=new URLSearchParams(location.search);if(params.get('full')==='1')document.body.classList.add('full');
const modes={ground:'1F · 短梯上行',guest:'2F · 短梯下行',threshold:'入口遮挡',shell:'建筑拼接',components:'11 个新增模块'};
const load=async src=>{const i=new Image;i.src=src;await i.decode();return i};const B=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
function ellipse(x,y,rx,ry,col){c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill()}
function put(id,x,y,scale=1){const a=map[id];c.drawImage(a.img,x-a.anchor.x*scale,y-a.anchor.y*scale,a.logicalWidth*scale,a.logicalHeight*scale)}
function tile(id,x,y,w,h){const a=map[id];c.save();c.beginPath();c.rect(x,y,w,h);c.clip();for(let j=y;j<y+h;j+=a.logicalHeight)for(let i=x;i<x+w;i+=a.logicalWidth)c.drawImage(a.img,i,j,a.logicalWidth,a.logicalHeight);c.restore()}
function rug(x,y,w,h,co){B(x+1,y+2,w,h,'#704c3a66');B(x,y,w,h,co);B(x+2,y+2,w-4,h-4,'#ddbc77');B(x+5,y+5,w-10,h-10,co);for(let xx=x+14;xx<x+w-8;xx+=17){B(xx,y+h/2-1,7,3,'#e5c47e');B(xx+2,y+h/2-3,3,7,'#e5c47e')}}
const room={x:48,y:96,w:384,h:144,portal:{x:176,y:96,width:64,clearWidth:28,stand:[176,112]},door:{x:240,y:240,width:48},floorLinks:[{from:1,to:2,anchor:[176,96],approach:[176,112]}]};
const wallSequence=[['wall_north_panel',64],['wall_north_run',32],['portal',64],['wall_north_run',32],['wall_window',64],['wall_north_run',32],['wall_north_run',32],['wall_north_panel',64]];
function build(floor,foreground=true){tile(floor===1?'floor_honey_wood':'floor_pale_wood',48,96,384,144);
 let x=48;for(const [id,w] of wallSequence){let use=id==='portal'?floor===1?'short_stair_portal_up':'short_stair_portal_down':id;if(use==='wall_window'){const a=map[use];c.drawImage(a.img,6,6,a.artWidth*3,a.artHeight*3,x,32,64,64)}else put(use,x+w/2,96);x+=w;}
 // Joining y-runs at exact 16px pitch, ends placed as their own architecture.
 for(let y=96;y<=224;y+=16){put('wall_west_run',49,y+16);put('wall_east_run',431,y+16)}
 put('wall_west_end',49,119);put('wall_east_end',431,119);put('column',49,237,.64);put('column',431,237,.64);
 if(foreground){for(const [l,r] of [[48,216],[264,432]]){c.save();c.beginPath();c.rect(l,215,r-l,35);c.clip();for(let x=l;x<r;x+=64)put('wall_foreground_cutaway',x+32,247);c.restore()}B(216,240,48,7,'#dbc29b');B(216,240,48,2,'#edd8b3');}
 // Thin natural boundary shadow; no collision or fake doors.
 B(55,96,370,3,'#532d252f');
}
let hero,cast;
function person(x,y,dir,who='hero',cell=0){const w=(who==='hero'?45:42)*.85;const idx=who==='hero'?(dir==='up'?4:0):cell;ellipse(x,y,6.5,2.1,'#5a372944');c.drawImage(who==='hero'?hero:cast,idx%4*96,Math.floor(idx/4)*96,96,96,x-w/2,y-w*94/96,w,w)}
function prop(id,x,y,scale=1){const a=map[id];ellipse(x,y-1,a.artWidth*.36*scale,4,'#44292d4d');put(id,x,y,scale)}
function furniture(floor){if(floor===1){rug(72,153,113,55,'#6b729e');prop('hearth',365,125);prop('round_table',125,181);prop('chair_front',94,185);prop('chair_front',155,185);prop('writing_desk',337,192);prop('chair_front',337,209);prop('flower_planter',398,209)}else{rug(275,156,115,55,'#44797c');prop('double_bed',101,166);prop('chest_drawer',145,151);prop('bookcase',334,136);prop('writing_desk',332,182);prop('chair_front',332,203);prop('flower_planter',399,208)}}
function compactPaint(mode){c.setTransform(3,0,0,3,0,0);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';B(0,0,480,270,'#111b2b');
 if(mode==='components'){const list=['short_stair_portal_up','short_stair_portal_down','wall_north_panel','wall_north_run','wall_west_end','wall_east_end','wall_foreground_cutaway','wall_west_run','wall_east_run','short_stair_frame_up','short_stair_frame_down'];for(let n=0;n<list.length;n++){const a=map[list[n]],x=60+(n%4)*120,y=74+Math.floor(n/4)*87;B(x-52,y-68,104,78,'#1d3443');put(a.id,x,y-4,Math.min(.9,59/a.artHeight));c.font='8px sans-serif';c.fillStyle='#d1c2a5';c.textAlign='center';c.fillText(['UP','DOWN','FULL NORTH','REPEAT NORTH','WEST END','EAST END','FOREGROUND','REPEAT WEST','REPEAT EAST','UP FRAME','DOWN FRAME'][n],x,y+7);}c.textAlign='left';return;}
 const floor=mode==='guest'?2:1; build(floor,mode!=='shell');if(mode!=='shell'){furniture(floor);put('wall_lantern',267,107,.82);put('wall_lantern',399,107,.82);if(mode==='threshold'){
   // Actual reusable foreground frame: the portal base is on the wall,
   // the static actor is drawn next, then the independently cut-out frame.
   person(176,102,'up');put('short_stair_frame_up',176,96);
  }else person(176,125,'up');person(floor===1?352:116,floor===1?139:181,'down','cast',6)}
 B(0,252,480,18,'#172637');c.font='bold 9px sans-serif';c.fillStyle='#e2d7b8';c.fillText((floor===1?'1F · SHORT WALL STAIR UP':'2F · SHORT WALL STAIR DOWN')+'   /   NO RUNTIME',48,263);
}
let mode=params.get('view') in modes?params.get('view'):'ground';function show(id){if(!(id in modes))throw Error(id);mode=id;compactPaint(id);for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b.dataset.mode===id));document.body.dataset.mode=id}
(async()=>{for(const a of assets){const img=await load(a.data);if(img.width!==a.logicalWidth*3||img.height!==a.logicalHeight*3)throw Error(a.id+' size');map[a.id]={...a,img}}[hero,cast]=await Promise.all([load(sources.hero),load(sources.cast)]);for(const [id,label] of Object.entries(modes)){const b=document.createElement('button');b.dataset.mode=id;b.textContent=label;b.onclick=()=>show(id);document.getElementById('tabs').append(b)}window.__compactIsekai={show,modes:Object.keys(modes),room,wallSequence,actorScale:.85,assets:assets.map(({data,...a})=>a)};show(mode);document.body.dataset.ready='1'})().catch(e=>{document.body.dataset.error=String(e);throw e});</script>`;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){if(!process.argv[2])throw Error('preview output missing');fs.writeFileSync(process.argv[2],compactIsekaiHTML())}
