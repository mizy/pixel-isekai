import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const root=path.dirname(fileURLToPath(import.meta.url)),m=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module;
const plain=()=>createCanvas(1,1);globalThis.document={createElement:plain};
const raw=JSON.parse(fs.readFileSync('public/assets/ai/env/env.json')),env={hdScale:raw.hdScale,props:{},buildings:{}};
for(const [id,list]of Object.entries(raw.props))if(id.startsWith('dungeon-life-'))env.props[id]=await Promise.all(list.map(async s=>({...s,img:await loadImage('public/assets/ai/env/'+s.file)})));
const {createDungeon}=await m('src/world/dungeons/layout.ts'),{createQuests,dungeonSeal}=await m('src/quests/progress.ts'),{ST}=await m('src/data/index.ts'),{stepBoss}=await m('src/combat/encounters/dungeon.ts'),{paintCreature}=await m('src/animation/skeletal/creature.ts');
const dg=createDungeon(env),anchors=dg.lamps.filter(l=>l.kind==='torch').map(l=>({x:Math.round(l.x),y:Math.round(l.y+8),lamp:l}));assert.equal(anchors.length,11);
const count=Array(11).fill(0),bright=new Set(['#ff6125','#ffad32','#fff090','#fffce0']);
function filteredCanvas(){
 const cv=plain(),original=cv.getContext.bind(cv);
 cv.getContext=(kind,...args)=>{
   const ctx=original(kind,...args);if(kind!=='2d')return ctx;
   return new Proxy(ctx,{get(o,k){if(k==='fillRect')return (x,y,w,h)=>{const col=String(o.fillStyle).toLowerCase();const i=anchors.findIndex(a=>x>=a.x-7&&x+w<=a.x+8&&y>=a.y-15&&y+h<=a.y-1&&h===1);if(i>=0&&bright.has(col)){count[i]++;return;}return o.fillRect(x,y,w,h)};const v=Reflect.get(o,k,o);return typeof v==='function'?v.bind(o):v;},set(o,k,v){Reflect.set(o,k,v,o);return true;}});
 };
 return cv;
}
globalThis.document={createElement:filteredCanvas};const clean=createDungeon(env);globalThis.document={createElement:plain};assert(count.every(x=>x>0),count);
const c0=dg.staticCanvas.getContext('2d').getImageData(0,0,512,320).data,c1=clean.staticCanvas.getContext('2d').getImageData(0,0,512,320).data;
let diff=0,outside=0;for(let y=0;y<320;y++)for(let x=0;x<512;x++){const k=(y*512+x)*4;if([0,1,2,3].some(j=>c0[k+j]!==c1[k+j])){diff++;if(!anchors.some(a=>x>=a.x-7&&x<a.x+8&&y>=a.y-15&&y<a.y-1))outside++;}}assert.equal(outside,0);assert(diff>0);
const old=dg.staticCanvas.toBuffer('image/png'),base=clean.staticCanvas.toBuffer('image/png');fs.writeFileSync(path.join(root,'native-dungeon-original.png'),old);fs.writeFileSync(path.join(root,'native-dungeon-fireless.png'),base);
const fixture=(stage,flag)=>{const q=createQuests();q.restore({...q.read(),stage});const start=q.read().stage;const ready=dungeonSeal(start,flag),accepted=q.paintSeal(flag),after=q.read().stage,repeat=q.paintSeal(flag);return {start,flag,ready,accepted,after,repeat}};
const seals=[fixture(ST.DUNGEON_DOOR,true),fixture(ST.ANCHORS,false),fixture(ST.ANCHORS,true),fixture(ST.DUNGEON,true)];assert.deepEqual(seals.map(x=>[x.ready,x.accepted,x.after,x.repeat]),[[null,false,4,false],['study',false,6,false],['paint',true,8,false],['open',false,8,false]]);
const dummy={...dg.bossSpawn,speed:44,attackCd:0,dmg:16,hp:260,maxHp:260,bossActive:false,bossPhase:1,bossActT:1};
const roomX=dg.rooms[2].x,near={x:roomX+24,y:dg.bossSpawn.y},far={x:roomX+8,y:dg.bossSpawn.y};
const activation=[stepBoss(dummy,far,roomX,1/60,false),stepBoss(dummy,near,roomX,1/60,true),stepBoss(dummy,near,roomX,1/60,false),stepBoss({...dummy,bossActive:true},near,roomX,1/60,false)];assert.equal(activation[0],null);assert.equal(activation[1],null);assert.equal(activation[2].activate,true);assert.equal(activation[3].activate,false);
const atlas=JSON.parse(fs.readFileSync('src/assets/atlases/creatures.json')).goblin_king,im=await loadImage('public/assets/monsters/rigs/'+atlas.file);assert.equal(createHash('sha256').update(fs.readFileSync('public/assets/monsters/rigs/'+atlas.file)).digest('hex'),atlas.hash);
const boss=createCanvas(160,160),bc=boss.getContext('2d');paintCreature(bc,{kind:'goblin_king',rig:atlas.rig,image:im},{dir:'left',clip:'idle',frame:0},80,124,2);fs.writeFileSync(path.join(root,'native-king-idle.png'),boss.toBuffer('image/png'));
const report={anchors,count,originalFirePixelsChanged:diff,nonFirePixelsChanged:outside,seals,activation,spawn:dg.spawn,bossSpawn:dg.bossSpawn,exit:dg.exit,rooms:dg.rooms,source:'Native createDungeon original flame colors removed only at anchored stamp cells. Original torch glow, base, static assets, geometry unchanged. PaintSeal and boss threshold use original pure/owner receipts only, not live integration.'};fs.writeFileSync(path.join(root,'dungeon-native-report.json'),JSON.stringify(report,null,2)+'\n');console.log('11 anchored fires',count,diff,outside,'seals',seals.map(x=>x.accepted),'activation',activation[2].activate);
