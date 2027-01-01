import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createCanvas,loadImage,DOMMatrix,DOMPoint,Path2D} from '@napi-rs/canvas';import {runnerImport} from 'vite';import assert from 'node:assert/strict';
const root=path.dirname(fileURLToPath(import.meta.url)),m=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module;
Object.assign(globalThis,{DOMMatrix,DOMPoint,Path2D});globalThis.document={createElement:()=>createCanvas(1,1)};
const raw=JSON.parse(fs.readFileSync('public/assets/ai/env/env.json')),sprite=async ref=>ref?{...ref,img:await loadImage('public/assets/ai/env/'+ref.file)}:null;
const env={hdScale:raw.hdScale,title:null,buildings:Object.fromEntries(await Promise.all(Object.entries(raw.buildings).map(async ([id,r])=>[id,await sprite(r)]))),houses:await Promise.all(raw.houses.map(sprite)),stalls:await Promise.all(raw.stalls.map(sprite)),props:Object.fromEntries(await Promise.all(Object.entries(raw.props).map(async ([id,refs])=>[id,await Promise.all(refs.map(sprite))]))),lamp:await sprite(raw.lamp),portal:await sprite(raw.portal)};
const {createWorld}=await m('src/world/generation/region.ts'),{PLACES}=await m('src/data/index.ts');
const tileset=await loadImage('public/assets/ai/env/tileset.png'),art={decor:await loadImage('public/assets/web/dawn-decor.webp'),lanes:await loadImage('public/assets/web/lanes.webp'),guild:await loadImage('public/assets/web/guild.webp'),paving:await loadImage('public/assets/web/paving.webp')};
const refined=process.env.ARCH_REFINED==='1';if(refined)env.buildings.dungeon={...env.buildings.dungeon,img:await loadImage(path.join(root,'source/dungeon-arch-refined.png'))};const world=createWorld(tileset,env,art,'full');
const view={ruins:{x:64*16,y:56*16,w:32*16,h:22*16},gate:{x:311*16,y:148*16,w:16*16,h:15*16}};
function drawRegion(v,time=0){
 const cv=createCanvas(v.w*2,v.h*2),ctx=cv.getContext('2d');ctx.scale(2,2);ctx.imageSmoothingEnabled=false;
 const sun=Math.cos(12*Math.PI/12+Math.PI/2);world.drawStatic(ctx,v.x,v.y,v.w,v.h);world.drawMotion(ctx,v.x,v.y,time,false,v.w,v.h);
 const layers=world.scenery(ctx,v.x,v.y,sun,[],v.w,v.h,time);[...layers].sort((a,b)=>a.y-b.y).forEach(l=>l.draw());
 return {cv,layers:layers.length};
}
for(const [k,v] of Object.entries(view)){if(refined&&k!=='gate')continue;const {cv,layers}=drawRegion(v);fs.writeFileSync(path.join(root,'native-world-'+k+(refined?'-refined':'')+'.png'),cv.toBuffer('image/png'));v.layers=layers;}
const report={world: view,dungeonGate:world.buildings.find(x=>x.kind==='dungeon'),stele: PLACES.stele,ruinGuardian:world.monsterSpawns.filter(m=>m.fieldBoss==='stone_guardian'&&m.tx<100),dustCandidates:[],scope:'Original terrain and scenery compose static environment at 2x; noon existing shadow, original environmental ground movement time 0; no actor or dungeon gameplay'};
const candidates=[[66,69],[70,69],[77,72],[89,71],[91,72]];
for(const [tx,tz]of candidates){const x=tx*16+8,y=tz*16+8;if(world.circleBlocked(x,y,5))continue;if(report.ruinGuardian.some(g=>Math.hypot(x-(g.tx*16+8),y-(g.tz*16+8))<72))continue;report.dustCandidates.push({tx,tz,x,y});}
assert(report.dustCandidates.length>=2);if(!refined)fs.writeFileSync(path.join(root,'world-regions.json'),JSON.stringify(report,null,2)+'\n');console.log('world regions',view,'dust',report.dustCandidates);
world.disposeTerrain();
