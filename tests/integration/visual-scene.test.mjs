import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  animation,
  scenes,
  SHEET,
  FAKE_ASSETS,
  monster,
  snapshotOf,
  queryOf,
  stateOf,
} from './visual-fixtures.mjs';

test('snapshot carries monster telegraph flag for procedural depth sprites', () => {
  const snap = snapshotOf([
    monster(10, 'eraser'),
    monster(20, 'goblin_king', { bossTelegraph: 0.25, dir: 'left' }),
    monster(30, 'goblin_king', { bossTelegraph: 0 }),
  ]);
  const byId = new Map(snap.actors.map((a) => [a.id, a]));
  assert.equal(byId.get('monster:10').telegraph, undefined);
  assert.equal(byId.get('monster:20').telegraph, true);
  assert.equal(byId.get('monster:30').telegraph, undefined);
  assert.equal(Object.isFrozen(byId.get('monster:20')), true);
});

test('world SceneInput converts eraser and goblin_king to reusable depth sprites', () => {
  const { createMonsterFrameCache, sampleMonsterFrame } = animation;
  const { buildWorldSceneInput } = scenes;
  const eraser = monster(10, 'eraser', { x: 150, y: 120, hurtT: 0.2 });
  const boss = monster(20, 'goblin_king', {
    x: 170,
    y: 130,
    dir: 'left',
    attackT: 0.1125,
    bossTelegraph: 0.2,
    phase: 0.5,
  });
  const goblin = monster(30, 'goblin', { x: 140, y: 150, dir: 'down', moving: true, animT: 0.2 });
  const snapshot = snapshotOf([eraser, boss, goblin]);

  const recorded = [];
  const canvases = new Map();
  const resolver = (selection) => {
    recorded.push(selection);
    if (!canvases.has(selection.key)) canvases.set(selection.key, { canvas: selection.key });
    return canvases.get(selection.key);
  };
  const input = buildWorldSceneInput(queryOf(snapshot, { monsterFrame: resolver }), FAKE_ASSETS);
  assert.ok(input);
  assert.equal(input.sceneId, 'world-7');
  assert.equal(input.background, 0x05060d);
  const sprites = new Map(input.sprites.map((s) => [s.id, s]));
  assert.equal(sprites.has('player'), true);
  assert.equal(sprites.has('npc:unused'), false);

  assert.deepEqual(recorded.map((s) => s.kind).sort(), ['eraser', 'goblin_king']);
  const eraserSelection = recorded.find((s) => s.kind === 'eraser');
  assert.equal(eraserSelection.variant, 'flash');
  const eraserSprite = sprites.get('monster:10');
  assert.equal(eraserSprite.texture.source, canvases.get(eraserSelection.key));
  assert.equal(eraserSprite.texture.frame, undefined);
  assert.deepEqual([eraserSprite.width, eraserSprite.height], [44, 32]);
  assert.equal(eraserSprite.anchorX, 30 / 44);
  assert.equal(eraserSprite.anchorY, 28 / 32);
  assert.deepEqual([eraserSprite.x, eraserSprite.y, eraserSprite.sortY], [150, 120, 120]);

  const bossSelection = recorded.find((s) => s.kind === 'goblin_king');
  assert.equal(bossSelection.variant, 'telegraph');
  assert.equal(bossSelection.row, 2);
  assert.equal(bossSelection.column, 9);
  const bossSprite = sprites.get('monster:20');
  assert.equal(bossSprite.texture.source, canvases.get(bossSelection.key));
  assert.deepEqual([bossSprite.width, bossSprite.height], [56, 76]);
  assert.equal(bossSprite.anchorX, 28 / 56);
  assert.equal(bossSprite.anchorY, 66 / 76);

  // Existing atlas sampling for slime/goblin is preserved unchanged.
  const goblinSprite = sprites.get('monster:30');
  assert.equal(goblinSprite.texture.source, SHEET);
  assert.deepEqual(goblinSprite.texture.frame, { x: 24, y: 0, width: 24, height: 32 });
  assert.deepEqual([goblinSprite.anchorX, goblinSprite.anchorY], [0.5, 28 / 32]);

  // Reusable finite frames: same frame bucket never rebuilds, a new bucket builds once.
  let builds = 0;
  const cache = createMonsterFrameCache({
    sprites: FAKE_ASSETS.sprites,
    maxFrames: 16,
    rasterize: (selection) => {
      builds++;
      return { canvas: selection.key };
    },
  });
  const eraserOnly = (time) =>
    buildWorldSceneInput(
      queryOf(snapshotOf([monster(10, 'eraser')], { time }), { monsterFrame: cache.resolve }),
      FAKE_ASSETS,
    );
  const first = eraserOnly(1.0);
  const second = eraserOnly(1.0);
  assert.equal(builds, 1);
  const firstEraser = first.sprites.find((s) => s.id === 'monster:10');
  const secondEraser = second.sprites.find((s) => s.id === 'monster:10');
  assert.equal(firstEraser.texture.source, secondEraser.texture.source);
  const moved = eraserOnly(1.3);
  assert.equal(builds, 2);
  assert.notEqual(
    moved.sprites.find((s) => s.id === 'monster:10').texture.source,
    firstEraser.texture.source,
  );
  eraserOnly(1.3);
  assert.equal(builds, 2);
  assert.equal(sampleMonsterFrame('eraser', stateOf(), 1.3).column, 0);
});

test('dungeon SceneInput streams the same procedural frames and keeps atlas monsters', () => {
  const { buildWorldSceneInput } = scenes;
  const staticCanvas = { vault: true };
  const snapshot = snapshotOf(
    [monster(11, 'eraser', { x: 50, y: 60 }), monster(21, 'goblin_king', { x: 70, y: 80, dir: 'right' })],
    { sceneId: 'dungeon', time: 3.2 },
  );
  const selections = [];
  const input = buildWorldSceneInput(
    queryOf(snapshot, {
      monsterFrame: (selection) => {
        selections.push(selection);
        return { canvas: selection.key };
      },
      dungeon: { data: { staticCanvas, width: 320, height: 320 } },
      visibleTerrainChunks: () => {
        throw Error('dungeon must use the static canvas patch');
      },
    }),
    FAKE_ASSETS,
  );
  assert.ok(input);
  assert.equal(input.sceneId, 'dungeon-7');
  assert.equal(input.background, 0x101025);
  assert.deepEqual(input.ground, [
    { id: 'vault', texture: { source: staticCanvas }, x: 0, y: 0, width: 320, height: 320 },
  ]);
  assert.equal(selections.length, 2);
  const sprites = new Map(input.sprites.map((s) => [s.id, s]));
  assert.equal(
    sprites.get('monster:11').texture.source.canvas,
    selections.find((s) => s.kind === 'eraser').key,
  );
  const kingSel = selections.find((s) => s.kind === 'goblin_king');
  assert.equal(kingSel.row, 3);
  assert.equal(sprites.get('monster:21').texture.source.canvas, kingSel.key);
});

test('unsupported or missing procedural frames keep the Canvas fallback active', () => {
  const { buildWorldSceneInput } = scenes;
  const eraserOnly = monster(10, 'eraser');

  // No resolver on the query: cannot express eraser, so the whole scene stays on Canvas.
  assert.equal(buildWorldSceneInput(queryOf(snapshotOf([eraserOnly])), FAKE_ASSETS), null);
  // Resolver refusing a frame is treated the same way.
  assert.equal(
    buildWorldSceneInput(queryOf(snapshotOf([eraserOnly]), { monsterFrame: () => null }), FAKE_ASSETS),
    null,
  );
  // Unknown monster kind cannot be sampled from an atlas either.
  const unknown = monster(12, 'dragon');
  assert.equal(
    buildWorldSceneInput(
      queryOf(snapshotOf([unknown]), { monsterFrame: () => ({ canvas: 'unused' }) }),
      FAKE_ASSETS,
    ),
    null,
  );
  // Invalid viewport, missing actor atlases and non-play modes are rejected.
  assert.equal(
    buildWorldSceneInput(
      queryOf(snapshotOf([], { viewport: { width: 0, height: 270 } }), { monsterFrame: () => ({}) }),
      FAKE_ASSETS,
    ),
    null,
  );
  assert.equal(
    buildWorldSceneInput(queryOf(snapshotOf([]), { monsterFrame: () => ({}) }), {
      ...FAKE_ASSETS,
      actors: null,
    }),
    null,
  );
  assert.equal(
    buildWorldSceneInput(queryOf(snapshotOf([]), { monsterFrame: () => ({}), mode: 'title' }), FAKE_ASSETS),
    null,
  );
  // Dungeon without a static map is rejected before conversion.
  assert.equal(
    buildWorldSceneInput(
      queryOf(snapshotOf([], { sceneId: 'dungeon' }), { monsterFrame: () => ({}) }),
      FAKE_ASSETS,
    ),
    null,
  );
  // A plain slime/goblin scene still converts without any procedural resolver.
  const plain = buildWorldSceneInput(queryOf(snapshotOf([monster(31, 'slime')])), FAKE_ASSETS);
  assert.ok(plain);
  assert.equal(
    plain.sprites.some((s) => s.id === 'monster:31'),
    true,
  );
});

test('银鬃狼王在 Canvas 与 WebGPU 单独选图，灰狼和裂爪沿用原图，锚点不随跃起漂移', async () => {
  const { assets } = await import('./visual-fixtures.mjs');
  const forest = {naturalWidth:1152,naturalHeight:384};
  const king = {...forest};
  const sprites = {...FAKE_ASSETS.sprites, forest_wolf:forest, wolf_king:king};
  for (const [row,dir] of ['down','up','left','right'].entries()) {
    for (const [column,phase] of [[10,{castT:0.79}],[13,{castT:0.05}],[6,{attackT:0.39}],
      [7,{attackT:0.25}],[8,{attackT:0.15}],[9,{attackT:0.09}],[14,{hurtT:0.2}]]) {
      const pack = [0,1,2].map(i=>monster(i,'forest_wolf',{dir,...phase,elite:i>0,wolfKing:i===2}));
      const snap = snapshotOf(pack);
      const input = scenes.buildWorldSceneInput(queryOf(snap),{...FAKE_ASSETS,sprites});
      for (const m of pack) {
        const expected = m.wolfKing ? king : forest;
        const sprite = input.sprites.find(s=>s.id==='monster:'+m.id);
        assert.equal(sprite.texture.source,expected);
        assert.deepEqual(sprite.texture.frame,{x:72*column,y:96*row,width:72,height:96});
        assert.deepEqual([sprite.width,sprite.height,sprite.anchorX,sprite.anchorY],[24,32,0.5,84/96]);
        const calls=[];
        assets.drawMonsterSprite({drawImage(...args){calls.push(args)},fillRect(){}},sprites,m,{time:0,camX:0,camY:0});
        assert.equal(calls[0][0],expected);
        assert.deepEqual(calls[0].slice(1),[72*column,96*row,72,96,118,112,24,32]);
      }
    }
  }
  assert.equal(assets.monsterSheetKey('goblin',true),'goblin');
});

test('狼王身份变化使外观快照失效，旧快照与缺图回退保持可用', async () => {
  const {playerAt}=await import('./visual-fixtures.mjs');
  const m=monster(7,'forest_wolf');
  const read=scenes.createSnapshotReader();
  const source={sceneId:'world',tick:1,time:0,camera:{x:0,y:0},viewport:{width:480,height:270},
    player:playerAt(),npcs:[],monsters:[m],monsterId:v=>v.id,projectiles:[]};
  const before=read(source);
  m.wolfKing=true;
  const after=read(source);
  assert.equal(before.actors[1].wolfKing,undefined);
  assert.equal(after.actors[1].wolfKing,true);
  assert.equal(read(source).actors[1],after.actors[1]);
  const input=scenes.buildWorldSceneInput(queryOf(after),{...FAKE_ASSETS,sprites:{...FAKE_ASSETS.sprites,forest_wolf:SHEET}});
  assert.equal(input.sprites.find(s=>s.id==='monster:7').texture.source,SHEET);
});
