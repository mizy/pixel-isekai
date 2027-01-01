// Small-house art rehearsal for short wall-integrated floor links. Standalone
// preview of the same unified library, not a room, route or floor-state system.
import {residentReference} from './ai-art/bake-residents.mjs';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root='art-source/interior-isekai-v1/baked';const encode=(file,mime='image/png')=>'data:'+mime+';base64,'+fs.readFileSync(file).toString('base64');
export function compactIsekaiHTML(dir=root,repo='.',startMode='ground'){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'interior-art.json'),'utf8'));
 const ids=['short_stair_portal_up','short_stair_portal_down','short_stair_frame_up','short_stair_frame_down','wall_north_panel','wall_north_run','wall_west_end','wall_east_end','wall_west_run','wall_east_run','wall_foreground_cutaway','column','wall_window','floor_honey_wood','floor_pale_wood','floor_cream_tile','floor_gray_stone','floor_smithy_worn_stone','hearth','flower_planter','round_table','chair_front','double_bed','writing_desk','chest_drawer','bookcase','wall_lantern','bar_counter','bench'];
 const assets=m.assets.filter(a=>ids.includes(a.id)||a.family==='moon-deer-tavern'||a.family==='morningstar-guild'||a.family==='morningstar-smithy').map(a=>({...a,data:encode(path.join(dir,a.file))}));
 const layout=JSON.parse(fs.readFileSync(path.join(repo,'src/world/interiors/moon-deer-layout.json'),'utf8'));
 const guildLayout=JSON.parse(fs.readFileSync(path.join(repo,'art-source/interior-isekai-v1/layouts/morningstar-guild.json'),'utf8'));
 const smithyLayout=JSON.parse(fs.readFileSync(path.join(repo,'art-source/interior-isekai-v1/layouts/morningstar-smithy.json'),'utf8'));
 const atlas={hero:encode(path.join(repo,'public/assets/web/dawn-hero.webp'),'image/webp'),cast:residentReference()};
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>像素尽头 · 共用室内美术与醉月鹿酒馆</title>
<style>*{box-sizing:border-box}body{margin:0;background:#14212d;color:#f2e4cf;font:14px -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif}.wrap{max-width:1000px;margin:auto;padding:12px}h1{font-size:21px;margin:0 0 5px}p{color:#b6c8cf;margin:6px 0;line-height:1.6}nav{display:flex;flex-wrap:wrap;gap:7px;margin:10px 0}button{font:inherit;border:1px solid #537779;background:#203747;color:#f8e7ce;border-radius:9px;min-height:44px;padding:0 13px;cursor:pointer}button[aria-pressed=true]{background:#367879;border-color:#c0e3cf}.frame{background:#101727;border:1px solid #58797d;border-radius:8px;overflow:hidden}canvas{display:block;width:100%;height:auto;aspect-ratio:16/9;margin:auto}.full .wrap{max-width:none;padding:0}.full h1,.full p,.full nav{display:none}.full .frame{height:100vh;display:grid;place-items:center;border:0;border-radius:0}.full canvas{width:min(100vw,calc(100vh*16/9));max-height:100vh}</style>
<div class="wrap"><h1>异世界室内 · 共用建筑与醉月鹿酒馆</h1><p>短梯口、共用墙体与分房专用材质。同一素材库独立美术组合示范，非实际游戏房间。</p><nav id="tabs"></nav><div class="frame"><canvas id="scene" width="1440" height="810"></canvas></div><p>原角色尺度 45/42×0.85；两层独立显示，同一入口落点。角色姿态和 HUD 仅为示意，不实现互动、碰撞或楼层切换。</p></div>
<script>
const assets=${JSON.stringify(assets)},sources=${JSON.stringify(atlas)},moonDeerLayout=${JSON.stringify(layout)},morningstarLayout=${JSON.stringify(guildLayout)},smithyLayout=${JSON.stringify(smithyLayout)},map={},C=document.getElementById('scene'),c=C.getContext('2d');const params=new URLSearchParams(location.search);if(params.get('full')==='1')document.body.classList.add('full');
const modes={ground:'1F · 短梯上行',guest:'2F · 短梯下行',threshold:'入口遮挡',shell:'建筑拼接',components:'11 个建筑模块',tavern:'醉月鹿 · 入门',service:'醉月鹿 · 领取浓汤',tavernAssets:'12 个酒馆专用件',tavernHud:'酒馆 · HUD 遮挡示意',guild:'晨星公会 · 入门',guildDesk:'公会 · 米拉登记',guildQuest:'公会 · 委托告示',guildAssets:'12 个公会专用件',guildHud:'公会 · HUD 示意',smithy:'铁匠铺 · 入门',smithyGeln:'铁匠铺 · 格伦',smithyForge:'铁匠铺 · 炉前',smithyAssets:'12 个铁匠铺专用件',smithyHud:'铁匠铺 · HUD 示意'};
const load=async src=>{const i=new Image;i.src=src;await i.decode();return i};const B=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
function ellipse(x,y,rx,ry,col){c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill()}
function put(id,x,y,scale=1){const a=map[id];c.drawImage(a.img,x-a.anchor.x*scale,y-a.anchor.y*scale,a.logicalWidth*scale,a.logicalHeight*scale)}
function tile(id,x,y,w,h){const a=map[id];c.save();c.beginPath();c.rect(x,y,w,h);c.clip();for(let j=y;j<y+h;j+=a.logicalHeight)for(let i=x;i<x+w;i+=a.logicalWidth)c.drawImage(a.img,i,j,a.logicalWidth,a.logicalHeight);c.restore()}
function rug(x,y,w,h,co){B(x+1,y+2,w,h,'#704c3a66');B(x,y,w,h,co);B(x+2,y+2,w-4,h-4,'#ddbc77');B(x+5,y+5,w-10,h-10,co);for(let xx=x+14;xx<x+w-8;xx+=17){B(xx,y+h/2-1,7,3,'#e5c47e');B(xx+2,y+h/2-3,3,7,'#e5c47e')}}
const room={x:48,y:96,w:384,h:144,portal:{x:176,y:96,width:64,clearWidth:28,stand:[176,112]},door:{x:240,y:240,width:48},floorLinks:[{from:1,to:2,anchor:[176,96],approach:[176,112]}]};
const wallSequence=[['wall_north_panel',64],['wall_north_run',32],['portal',64],['wall_north_run',32],['wall_window',64],['wall_north_run',32],['wall_north_run',32],['wall_north_panel',64]];
function build(floor,foreground=true,space=room,seq=wallSequence){const {x:west,y:north,w,h,door}=space,east=west+w,south=north+h;tile(space.material||(floor===1?'floor_honey_wood':'floor_pale_wood'),west,north,w,h);
 let x=west;for(const [id,w] of seq){let use=id==='portal'?floor===1?'short_stair_portal_up':'short_stair_portal_down':id;if(use==='wall_window'){const a=map[use];c.drawImage(a.img,6,6,a.artWidth*3,a.artHeight*3,x,north-64,64,64)}else put(use,x+w/2,north);x+=w;}
 // Joining y-runs at exact 16px pitch, ends placed as their own architecture.
 for(let y=north;y<=south-16;y+=16){put('wall_west_run',west+1,y+16);put('wall_east_run',east-1,y+16)}
 put('wall_west_end',west+1,north+23);put('wall_east_end',east-1,north+23);put('column',west+1,south-3,.64);put('column',east-1,south-3,.64);
 if(foreground)front(space);
 B(west+7,north,w-14,3,'#532d252f');
}
function front(space){const {x:west,y:north,w,h,door}=space,east=west+w,south=north+h;for(const [l,r] of [[west,door.x-door.width/2],[door.x+door.width/2,east]]){c.save();c.beginPath();c.rect(l,south-25,r-l,35);c.clip();for(let x=l;x<r;x+=64)put('wall_foreground_cutaway',x+32,south+7);c.restore()}B(door.x-door.width/2,south,door.width,7,'#dbc29b');B(door.x-door.width/2,south,door.width,2,'#edd8b3');}
let hero,cast;
function person(x,y,dir,who='hero',cell=0){const w=(who==='hero'?45:42)*.85;const idx=who==='hero'?(dir==='up'?4:0):cell;ellipse(x,y,6.5,2.1,'#5a372944');c.drawImage(who==='hero'?hero:cast,idx%4*96,Math.floor(idx/4)*96,96,96,x-w/2,y-w*94/96,w,w)}
function prop(id,x,y,scale=1){const a=map[id];ellipse(x,y-1,a.artWidth*.36*scale,4,'#44292d4d');put(id,x,y,scale)}
function furniture(floor){if(floor===1){rug(72,153,113,55,'#6b729e');prop('hearth',365,125);prop('round_table',125,181);prop('chair_front',94,185);prop('chair_front',155,185);prop('writing_desk',337,192);prop('chair_front',337,209);prop('flower_planter',398,209)}else{rug(275,156,115,55,'#44797c');prop('double_bed',101,166);prop('chest_drawer',145,151);prop('bookcase',334,136);prop('writing_desk',332,182);prop('chair_front',332,203);prop('flower_planter',399,208)}}
// Proposed interior geometry is independent of the existing exterior. The
// existing exterior reference and story IDs remain explicit, not new game data.
const [offX,offY]=moonDeerLayout.previewOffset,shift=([x,y])=>[x+offX,y+offY],shiftRect=([x,y,w,h])=>[x+offX,y+offY,w,h];
const [tx,ty,tw,th]=shiftRect(moonDeerLayout.floor),[doorX,doorY]=shift(moonDeerLayout.door.at);
const tavern={x:tx,y:ty,w:tw,h:th,door:{x:doorX,y:doorY,width:moonDeerLayout.door.width},entry:shift(moonDeerLayout.entry),service:shift(moonDeerLayout.service),rosa:shift(moonDeerLayout.actors.rosa),pip:shift(moonDeerLayout.actors.pip),exterior:moonDeerLayout.exterior};
const tavernWalls=moonDeerLayout.walls;
const tavernFurniture=moonDeerLayout.props.map(p=>({id:p.id,x:p.at[0]+offX,y:p.at[1]+offY,...(p.top?{top:p.top.map(a=>[a.id,...shift(a.at)])}:{})}));
function drawTavern(mode){build(1,false,tavern,tavernWalls);tile(moonDeerLayout.kitchen.material,...shiftRect(moonDeerLayout.kitchen.rect));for(const g of moonDeerLayout.rugs)rug(...shiftRect(g.rect),g.color);for(const d of moonDeerLayout.wallHangs)put(d.id,...shift(d.at),d.scale);
 const pos=mode==='service'||mode==='tavernHud'?tavern.service:tavern.entry;const entries=[...tavernFurniture,{actor:'cast',cell:6,x:tavern.rosa[0],y:tavern.rosa[1],dir:'down'},{actor:'cast',cell:13,x:tavern.pip[0],y:tavern.pip[1],dir:'down'},{actor:'hero',x:pos[0],y:pos[1],dir:'up'}];
 entries.sort((u,v)=>u.y-v.y);for(const e of entries){if(e.actor)person(e.x,e.y,e.dir,e.actor,e.cell);else{prop(e.id,e.x,e.y,e.scale||1);for(const [id,x,y] of e.top||[])put(id,x,y)}}
 front(tavern);
 // Warm inn light mixes with blue fabric and keeps the soup counter readable.
 c.globalCompositeOperation='screen';for(const [x,y,rad,col] of moonDeerLayout.lights.map(l=>[...shift(l.at),l.radius,l.color])){let g=c.createRadialGradient(x,y,0,x,y,rad);g.addColorStop(0,col);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(x-rad,y-rad,rad*2,rad*2)}c.globalCompositeOperation='source-over';
 B(0,252,480,18,'#172637');c.font='bold 9px sans-serif';c.fillStyle='#e2d7b8';c.fillText('MOON DEER INN · '+(mode==='service'||mode==='tavernHud'?'SOUP COUNTER':'ENTRY')+'   /   ART ONLY',112,263);
}
function drawTavernAssets(){const list=assets.filter(a=>a.family==='moon-deer-tavern');for(let n=0;n<list.length;n++){const a=list[n],x=60+n%4*120,y=74+Math.floor(n/4)*87;B(x-52,y-68,104,78,'#233a47');put(a.id,x,y-4,Math.min(1.2,58/a.artHeight));c.font='8px sans-serif';c.fillStyle='#d1c2a5';c.textAlign='center';c.fillText(['MOON DEER','CAULDRON','SOUP','SERVING TRAY','ALE MUGS','BARRELS','INGREDIENTS','PREP TABLE','BREAD','PANTRY SHELF','FIREWOOD','TRAVEL PACK'][n],x,y+7);}c.textAlign='left';}
const [gx,gy,gw,gh]=morningstarLayout.floor,[gdx,gdy]=morningstarLayout.door.at;
const guild={x:gx,y:gy,w:gw,h:gh,door:{x:gdx,y:gdy,width:morningstarLayout.door.width},entry:morningstarLayout.entry,service:morningstarLayout.service,quest:morningstarLayout.quest, mira:morningstarLayout.mira,exterior:morningstarLayout.exterior};
const guildFurniture=morningstarLayout.props.map(p=>({id:p.id,x:p.at[0],y:p.at[1],...(p.top?{top:p.top.map(a=>[a.id,...a.at])}:{})}));
function drawGuild(mode){build(1,false,guild,morningstarLayout.walls);for(const g of morningstarLayout.rugs)rug(...g.rect,g.color);for(const d of morningstarLayout.wallHangs)put(d.id,...d.at,d.scale);
 const p=mode==='guildQuest'?guild.quest:mode==='guildDesk'||mode==='guildHud'?guild.service:guild.entry;
 const entries=[...guildFurniture,{actor:'cast',cell:2,x:guild.mira[0],y:guild.mira[1],dir:'down'},{actor:'hero',x:p[0],y:p[1],dir:'up'}];entries.sort((u,v)=>u.y-v.y);for(const e of entries){if(e.actor)person(e.x,e.y,e.dir,e.actor,e.cell);else{prop(e.id,e.x,e.y,e.scale||1);for(const [id,x,y] of e.top||[])put(id,x,y)}}front(guild);
 c.globalCompositeOperation='screen';for(const [x,y,rad,col] of [[76,146,46,'rgba(98,177,237,.14)'],[408,178,46,'rgba(94,177,237,.14)'],[230,119,38,'rgba(244,174,93,.10)']]){let g=c.createRadialGradient(x,y,0,x,y,rad);g.addColorStop(0,col);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(x-rad,y-rad,rad*2,rad*2)}c.globalCompositeOperation='source-over';
 B(0,252,480,18,'#172637');c.font='bold 9px sans-serif';c.fillStyle='#e2d7b8';c.fillText('MORNINGSTAR GUILD · '+(mode==='guildQuest'?'QUEST BOARD':mode==='guildDesk'||mode==='guildHud'?'REGISTRATION':'ENTRY')+'   /   ART ONLY',48,263);
}
function drawGuildAssets(){const list=assets.filter(a=>a.family==='morningstar-guild');for(let n=0;n<list.length;n++){const a=list[n],x=60+n%4*120,y=74+Math.floor(n/4)*87;B(x-52,y-68,104,78,'#233a47');put(a.id,x,y-4,Math.min(1.2,58/a.artHeight));c.font='8px sans-serif';c.fillStyle='#d1c2a5';c.textAlign='center';c.fillText(['GUILD CREST','QUEST BOARD','RECEPTION','ARCHIVE','STRATEGY TABLE','LEDGER','DISPATCH','BANNER','TRAINING','CHEST','LANTERN','MAP BASKET'][n],x,y+7);}c.textAlign='left';}
const [sx,sy,sw,sh]=smithyLayout.floor,[sdx,sdy]=smithyLayout.door.at;
const smithy={x:sx,y:sy,w:sw,h:sh,material:smithyLayout.floorMaterial,door:{x:sdx,y:sdy,width:smithyLayout.door.width},entry:smithyLayout.entry,service:smithyLayout.service,forge:smithyLayout.forge,geln:smithyLayout.geln,exterior:smithyLayout.exterior};
const smithyFurniture=smithyLayout.props.map(p=>({id:p.id,x:p.at[0],y:p.at[1],scale:p.scale??1,...(p.top?{top:p.top.map(a=>[a.id,...a.at])}:{})}));
function drawSmithy(mode){build(1,false,smithy,smithyLayout.walls);for(const d of smithyLayout.wallHangs)put(d.id,...d.at,d.scale);
 const pos=mode==='smithyForge'?smithy.forge:mode==='smithyGeln'||mode==='smithyHud'?smithy.service:smithy.entry;
 const entries=[...smithyFurniture,{actor:'cast',cell:4,x:smithy.geln[0],y:smithy.geln[1],dir:'down'},{actor:'hero',x:pos[0],y:pos[1],dir:'up'}];entries.sort((u,v)=>u.y-v.y);for(const e of entries){if(e.actor)person(e.x,e.y,e.dir,e.actor,e.cell);else{prop(e.id,e.x,e.y,e.scale||1);for(const [id,x,y] of e.top||[])put(id,x,y)}}front(smithy);
 c.globalCompositeOperation='screen';for(const [x,y,rad,col] of [[151,119,65,'rgba(248,123,44,.32)'],[369,143,34,'rgba(244,171,91,.20)']]){let g=c.createRadialGradient(x,y,0,x,y,rad);g.addColorStop(0,col);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(x-rad,y-rad,rad*2,rad*2)}c.globalCompositeOperation='source-over';
 B(0,252,480,18,'#172637');c.font='bold 9px sans-serif';c.fillStyle='#e2d7b8';c.fillText('MORNINGSTAR SMITHY · '+(mode==='smithyForge'?'HEARTH':mode==='smithyGeln'||mode==='smithyHud'?'GELN':'ENTRY')+'   /   ART ONLY',80,263);
}
function drawSmithyAssets(){const list=assets.filter(a=>a.family==='morningstar-smithy');for(let n=0;n<list.length;n++){const a=list[n],x=60+n%4*120,y=74+Math.floor(n/4)*87;B(x-52,y-68,104,78,'#233a47');put(a.id,x,y-4,Math.min(1.2,58/a.artHeight));c.font='8px sans-serif';c.fillStyle='#d1c2a5';c.textAlign='center';c.fillText(['ANVIL SIGN','HEARTH','ANVIL','BELLOWS','WATER BARREL','WORKBENCH','TOOLS','INGOTS','CHARCOAL','ORE','LANTERN','TRAY'][n],x,y+7);}c.textAlign='left';}
const hudRects=[];
function drawHud(){// zero-safe-area preview only, source CSS clamp dimensions.
 const r=C.getBoundingClientRect(),vw=innerWidth,vh=innerHeight,v=Math.min(vw,vh),scale=r.width/480,clamp=(a,b,d)=>Math.max(a,Math.min(b,d)),joy=vh<=340?84:clamp(92,.22*v,128),attack=clamp(60,.175*v,76),action=clamp(44,.125*v,54),near=attack+30,far=near+action+10;
 const specs=[['PAD',14,vh-12-joy,joy,joy],['J',vw-14-attack,vh-12-attack,attack,attack],['F',vw-near-action,vh-15-action,action,action],['Q',vw-near+10-action,vh-28-2*action,action,action],['E',vw-far-action,vh-12-1.55*action,action,action]];
 hudRects.length=0;for(const [id,x,y,w,h] of specs){const d=[(x-r.x)/scale,(y-r.y)/scale,w/scale,h/scale];hudRects.push({id,x,y,w,h,logical:d});ellipse(d[0]+d[2]/2,d[1]+d[3]/2,d[2]/2,d[3]/2,'#263d5a70');c.strokeStyle='#e8d7ae88';c.lineWidth=1;c.beginPath();c.ellipse(d[0]+d[2]/2,d[1]+d[3]/2,d[2]/2,d[3]/2,0,0,Math.PI*2);c.stroke();c.font='9px sans-serif';c.fillStyle='#f4ddb7';c.textAlign='center';c.fillText(id,d[0]+d[2]/2,d[1]+d[3]/2+3)}c.textAlign='left';
}
function compactPaint(mode){c.setTransform(3,0,0,3,0,0);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';B(0,0,480,270,'#111b2b');
 if(mode==='smithyAssets'){drawSmithyAssets();return}if(['smithy','smithyGeln','smithyForge','smithyHud'].includes(mode)){drawSmithy(mode);if(mode==='smithyHud')drawHud();return}if(mode==='guildAssets'){drawGuildAssets();return}if(['guild','guildDesk','guildQuest','guildHud'].includes(mode)){drawGuild(mode);if(mode==='guildHud')drawHud();return}if(mode==='tavernAssets'){drawTavernAssets();return}if(['tavern','service','tavernHud'].includes(mode)){drawTavern(mode);if(mode==='tavernHud')drawHud();return}
 if(mode==='components'){const list=['short_stair_portal_up','short_stair_portal_down','wall_north_panel','wall_north_run','wall_west_end','wall_east_end','wall_foreground_cutaway','wall_west_run','wall_east_run','short_stair_frame_up','short_stair_frame_down'];for(let n=0;n<list.length;n++){const a=map[list[n]],x=60+(n%4)*120,y=74+Math.floor(n/4)*87;B(x-52,y-68,104,78,'#1d3443');put(a.id,x,y-4,Math.min(.9,59/a.artHeight));c.font='8px sans-serif';c.fillStyle='#d1c2a5';c.textAlign='center';c.fillText(['UP','DOWN','FULL NORTH','REPEAT NORTH','WEST END','EAST END','FOREGROUND','REPEAT WEST','REPEAT EAST','UP FRAME','DOWN FRAME'][n],x,y+7);}c.textAlign='left';return;}
 const floor=mode==='guest'?2:1; build(floor,mode!=='shell');if(mode!=='shell'){furniture(floor);put('wall_lantern',267,107,.82);put('wall_lantern',399,107,.82);if(mode==='threshold'){
   // Actual reusable foreground frame: the portal base is on the wall,
   // the static actor is drawn next, then the independently cut-out frame.
   person(176,102,'up');put('short_stair_frame_up',176,96);
  }else person(176,125,'up');person(floor===1?352:116,floor===1?139:181,'down','cast',6)}
 B(0,252,480,18,'#172637');c.font='bold 9px sans-serif';c.fillStyle='#e2d7b8';c.fillText((floor===1?'1F · SHORT WALL STAIR UP':'2F · SHORT WALL STAIR DOWN')+'   /   NO RUNTIME',48,263);
}
let mode=params.get('view') in modes?params.get('view'):'${startMode}';function show(id){if(!(id in modes))throw Error(id);mode=id;compactPaint(id);for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b.dataset.mode===id));document.body.dataset.mode=id}
(async()=>{for(const a of assets){const img=await load(a.data);if(img.width!==a.logicalWidth*3||img.height!==a.logicalHeight*3)throw Error(a.id+' size');map[a.id]={...a,img}}[hero,cast]=await Promise.all([load(sources.hero),load(sources.cast)]);for(const [id,label] of Object.entries(modes)){const b=document.createElement('button');b.dataset.mode=id;b.textContent=label;b.onclick=()=>show(id);document.getElementById('tabs').append(b)}window.__compactIsekai={show,modes:Object.keys(modes),room,wallSequence,tavern,tavernWalls,tavernFurniture,guild,guildFurniture,guildWalls:morningstarLayout.walls,smithy,smithyFurniture,smithyWalls:smithyLayout.walls,hudRects,actorScale:.85,assets:assets.map(({data,...a})=>a)};show(mode);document.body.dataset.ready='1'})().catch(e=>{document.body.dataset.error=String(e);throw e});</script>`;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){if(!process.argv[2])throw Error('preview output missing');fs.writeFileSync(process.argv[2],compactIsekaiHTML(root,'.',process.argv[3]||'ground'))}
