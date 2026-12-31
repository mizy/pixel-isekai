import test from 'node:test';import assert from 'node:assert/strict';import {resolve} from 'node:path';import fs from 'node:fs';import {createHash} from 'node:crypto';import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');const {createTownThresholdPainter,townThresholdCells,towerForecourtCells,marketCartContact,walkableCartOverlapsActor}=await load('src/world/generation/town-threshold-art.ts');const {NS,T}=await load('src/world/generation/tiles.ts');
test('town entrance wear stays on 15 or fewer legal original stone cells and does not paint runes without the optional mosaic or change road rules',()=>{
 for(const mode of ['full','streets','base']){
  const w=worldLayout(mode),cells=townThresholdCells(w),paint=createTownThresholdPainter(w);assert.ok(cells.length<=15&&cells.length>=10,mode);const coords=new Set(cells.map(c=>`${c.x},${c.z}`));assert.equal(coords.size,cells.length);
  for(const c of cells){assert.ok([T.COBBLE,T.COBBLE_DARK,T.STONE,T.STONE_DARK].includes(c.tile));assert.ok(!w.query.circleBlocked(c.x*16+8,c.z*16+8,6));const operations=[];paint({fillStyle:'',fillRect(...a){operations.push(a)}},c.x,c.z,c.tile);assert.ok(operations.length>1);for(const [x,y,a,b] of operations)assert.ok(a>0&&b>0&&x>=c.x*16&&y>=c.z*16&&x+a<=(c.x+1)*16&&y+b<=(c.z+1)*16);}
  let unexpected=0;const ctx={fillRect(){unexpected++}};for(const [x,z] of [[155,164],[146,180],[175,151],[160,163],[175,165],[144,194]])paint(ctx,x,z,w.getG(x,z));assert.equal(unexpected,0);
  for(const door of w.query.objectInteractables.filter(o=>/^(guild|smithy|tavern|tower)_door$/.test(o.id)))assert.ok(!w.query.circleBlocked(door.x,door.y,5));
 }
});

test('east market cart contact is a flat anchored layer; original actor standpoints remain legal',()=>{
 const world=worldLayout('full'),x=175*16+8,y=166*16+8,j=marketCartContact(x,y,47),ellipses=[];assert.equal(j.y,y);assert.equal(j.ground,true);assert.equal(j.radius,0);j.draw({beginPath(){},fill(){},ellipse(...a){ellipses.push(a)}});assert.equal(ellipses.length,3);for(const [a,b,rx,ry] of ellipses)assert.ok(a-rx>=j.x0&&a+rx<=j.x1&&b-ry>=j.y0&&b+ry<=j.y1);for(const [a,b] of [[174,166],[175,165]])assert.ok(!world.query.circleBlocked(a*16+8,b*16+8,6));
});

test('only the marked walkable cart fades for the actual same-depth and behind standpoints',()=>{const x=175*16+8,y=166*16+8,job={x0:x-23.5,x1:x+23.5,y0:y-47,y1:y+2,occludedAlpha:.26};assert.ok(walkableCartOverlapsActor(job,[{x:x-16,y},{x,y:y-16}]));assert.ok(walkableCartOverlapsActor(job,[{x:x-16,y:y+2}]));assert.equal(walkableCartOverlapsActor(job,[{x:x+40,y}]),false);assert.equal(walkableCartOverlapsActor({...job,occludedAlpha:undefined},[{x,y}]),false)});

test('tower mosaic is one optional continuous floor texture over the original six unblocked rune cells; never touches portal or gameplay rules',()=>{
 const atlas={naturalWidth:144,naturalHeight:96},env={hdScale:3,props:{'tower-forecourt-mosaic-v1':[{img:atlas}]}};
 for(const mode of ['base','streets','full']){
  const world=worldLayout(mode),before=Buffer.from(world.ground),pois=JSON.stringify(world.query.objectInteractables);
  const cells=towerForecourtCells(world);assert.equal(cells.length,6);
  const paint=createTownThresholdPainter({...world,env}),missing=createTownThresholdPainter({...world,env:{hdScale:3,props:{}}}),wrong=createTownThresholdPainter({...world,env:{hdScale:3,props:{'tower-forecourt-mosaic-v1':[{img:{naturalWidth:144,naturalHeight:0}}]}}});
  const calls=[],c={save(){},restore(){},drawImage(...a){calls.push(a)},fillRect(){assert.fail('rune mosaic does not run old wear painter')}};
  for(const {x,z} of cells){
   assert.equal(world.getG(x,z),T.RUNE);assert.equal(world.query.circleBlocked(x*16+8,z*16+8,6),false);
   paint(c,x,z,T.RUNE);assert.deepEqual(calls.pop(),[atlas,(x-145)*48,(z-180)*48,48,48,x*16,z*16,16,16]);
   missing(c,x,z,T.RUNE);wrong(c,x,z,T.RUNE);assert.deepEqual(calls,[]);
  }
  for(const [x,z] of [[144,180],[148,180],[146,179],[146,182]])paint(c,x,z,T.RUNE);
  for(let z=0;z<NS;z++)for(let x=0;x<NS;x++)if(world.getG(x,z)===T.RUNE&&!cells.some(a=>a.x===x&&a.z===z))paint(c,x,z,T.RUNE);
  assert.deepEqual(calls,[]);assert.deepEqual(Buffer.from(world.ground),before);assert.equal(JSON.stringify(world.query.objectInteractables),pois);
 }
 const root='public/assets/ai/env',source=JSON.parse(fs.readFileSync('art-source/tower-forecourt-mosaic-v1/source.json','utf8')),manifest=JSON.parse(fs.readFileSync(root+'/env.json','utf8')),sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
 assert.deepEqual(manifest.props['tower-forecourt-mosaic-v1'][0],{file:'tower-forecourt-mosaic-v1/ground.webp',ox:0,oy:0});
 assert.equal(sha('art-source/tower-forecourt-mosaic-v1/original-atlas.png'),source.originalSha256);assert.equal(sha(root+'/tower-forecourt-mosaic-v1/ground.webp'),source.runtimeSha256);
});
