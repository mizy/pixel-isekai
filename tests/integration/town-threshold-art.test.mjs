import test from 'node:test';import assert from 'node:assert/strict';import {resolve} from 'node:path';import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');const {createTownThresholdPainter,townThresholdCells,marketCartContact,walkableCartOverlapsActor}=await load('src/world/generation/town-threshold-art.ts');const {T}=await load('src/world/generation/tiles.ts');
test('town entrance wear stays on 15 or fewer legal original stone cells and never touches rune or road rules',()=>{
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
