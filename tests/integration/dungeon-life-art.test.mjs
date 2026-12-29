import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {createDungeonQuery,createDungeon}=await load('src/world/index.ts');
const {dungeonLifePlacements,paintDungeonLife}=await load('src/world/dungeons/dungeon-life-art.ts');
const q=createDungeonQuery(),open=(x,z)=>x>=0&&x<32&&z>=0&&z<20&&!q.isSolidAt(x*16+8,z*16+8);
const src='art-source/dungeon-life-v1',dest='public/assets/ai/env';
const m=JSON.parse(fs.readFileSync(src+'/baked/manifest.json','utf8')),manifest=JSON.parse(fs.readFileSync(dest+'/env.json','utf8'));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const env={hdScale:3,props:{}};
for(const a of m.assets)env.props['dungeon-life-'+a.id]=[{img:{naturalWidth:a.logicalWidth*3,naturalHeight:a.logicalHeight*3,id:a.id},ox:a.ox,oy:a.oy}];
test('nine original dungeon material sources match runtime, each sprite fits one actual tile',()=>{
 assert.equal(m.assets.length,9);assert.equal(sha(src+'/original-atlas.png'),m.originalSha256);
 for(const a of m.assets){const k='dungeon-life-'+a.id,r=manifest.props[k][0];assert.deepEqual(r,{file:'dungeon-life/'+a.id+'.webp',ox:a.ox,oy:a.oy});assert.equal(sha(src+'/baked/'+a.id+'.png'),a.sourceSha256);assert.equal(sha(dest+'/'+r.file),a.runtimeSha256);assert.equal(a.alphaExact,true);assert.ok(a.logicalWidth<=16&&a.logicalHeight<=16);}
 assert.ok(m.assets.reduce((n,a)=>n+a.bytes,0)<20000);
});
test('new decorative cells keep original wall solidity, open floor, stair and center path unchanged',()=>{
 const plan=dungeonLifePlacements(open);assert.equal(plan.length,21);assert.equal(new Set(plan.map(p=>p.x+':'+p.z)).size,21);
 assert.equal(new Set(plan.map(p=>p.id)).size,9);
 for(const p of plan){assert.equal(open(p.x,p.z),!p.wall);if(p.wall)assert.ok([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>open(p.x+dx,p.z+dz)));
   else {assert.ok(!q.circleBlocked(p.x*16+8,p.z*16+8,5));assert.notEqual(p.z,10);}
 }
 for(const k of [q.spawn,q.exit,q.bossSpawn])assert.ok(!plan.some(p=>p.x===Math.floor(k.x/16)&&p.z===Math.floor(k.y/16)));
 assert.deepEqual(dungeonLifePlacements(()=>false),[]);
});
function bake(assets){
 const original=globalThis.document,calls=[];
 const canvas={getContext(){return {fillRect(){},save(){},restore(){},translate(){},rotate(){},drawImage(...a){calls.push(a)}}}};
 globalThis.document={createElement(){return canvas}};
 try{const dungeon=createDungeon(assets);return {dungeon,calls};}finally{if(original===undefined)delete globalThis.document;else globalThis.document=original;}
}
test('actual static pre-bake composes 21 photos only with authored assets; original geometry, light and spawns identical',()=>{
 const old=bake(null),next=bake(env);assert.equal(old.calls.length,0);assert.equal(next.calls.length,21);
 const ids=new Set(next.calls.map(a=>a[0].id));assert.equal(ids.size,9);
 for(const k of ['spawn','exit','bossSpawn','rooms','monsterSpawns','lamps'])assert.deepEqual(old.dungeon[k],next.dungeon[k]);
 for(let y=8;y<320;y+=8)for(let x=8;x<512;x+=8)assert.equal(old.dungeon.circleBlocked(x,y,5),next.dungeon.circleBlocked(x,y,5));
 const dummy={save(){},restore(){},translate(){},rotate(){},drawImage(){throw Error('no assets') }};
 assert.equal(paintDungeonLife(dummy,open,null),0);
});
