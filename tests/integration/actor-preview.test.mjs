import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { createCanvas, Image, loadImage } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { load } from '../../tools/workbench/frames.mjs';

const {
  module: { wardrobeSources },
} = await runnerImport(resolve('tools/workbench/live/wardrobe-sources.js'), { configFile: false });
const {
  module: { appendActor },
} = await runnerImport(resolve('src/scenes/overworld/actor-layers.ts'), { configFile: false });
const { ACTOR_ATLAS } = await load('data');
const { loadAssembly, bindHero, bindResidentLibrary, withRecipe } = await load('assets');
const { sampleActorRig, drawActorSkin, createResidentPoses, paintActorPortrait } = await load('animation');
const viaGame = (path) => loadImage('public/assets/' + path);
const read = (path) => JSON.parse(readFileSync('public/assets/' + path));
const assembly = await loadAssembly(viaGame, read);
const hero = await viaGame('web/dawn-hero.webp');
const production = await viaGame('actors/production.webp');
const directions = ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'];
const sceneScale = ACTOR_ATLAS.worldScale;
const expression = { mood: 'speak', clock: 0.9, elapsed: 0.9, text: '' };
const pose = { dir: 'down', time: 0, phase: 0, stride: 0, moving: false };
const canvas = () => createCanvas(168, 180).getContext('2d');
const origin = { x: 0, y: 0 };
const pixels = (c) => Buffer.from(c.getImageData(0, 0, 168, 180).data);
const render = (paint) => {
  const ctx = canvas();
  ctx.translate(84, 158);
  paint(ctx);
  return pixels(ctx);
};
function context(t) {
  const previous = { document: globalThis.document, window: globalThis.window, Image: globalThis.Image };
  t.after(() => {
    for (const [key, v] of Object.entries(previous))
      if (v === undefined) delete globalThis[key];
      else globalThis[key] = v;
  });
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  globalThis.window = {
    studioFiles: new Proxy(
      {},
      {
        get(_, path) {
          const data = readFileSync('public' + path);
          return path.endsWith('.json') ? JSON.parse(data) : data;
        },
      },
    ),
  };
  globalThis.Image = Image;
  const skin = bindHero(hero),
    skins = bindResidentLibrary(skin);
  skins[0] = skins[1] = skin;
  return { skins, hero, skill: hero, production, assembly };
}

test('工厂真实预览与独立加载的正式配方逐像素一致，检查八向待机、走跑、换脸和表情', async (t) => {
  const sheets = context(t);
  let count = 0;
  for (const [key, row] of Object.entries(assembly.cells)) {
    const cell = +key;
    const preview = await wardrobeSources({ actor: row.id });
    const size = ((cell ? ACTOR_ATLAS.npcWidth : ACTOR_ATLAS.heroWidth) * sceneScale * 3) / 1130;
    const zoom = (size * 1130) / ((cell ? ACTOR_ATLAS.npcWidth : ACTOR_ATLAS.heroWidth) * sceneScale);
    for (const [j, d] of directions.entries()) {
      for (const action of ['idle', 'walk', 'run', 'blink', 'swap']) {
        const swap = action === 'swap',
          blink = action === 'blink';
        const slots = swap
          ? { ...row.slots, face: row.slots.face === 'luna' ? 'dot-rosa-face' : 'luna' }
          : row.slots;
        const phase = blink ? 0.9 / 3.65 : 0.37;
        const studio = render((c) =>
          preview.draw(
            c,
            blink || swap ? 'run' : action,
            phase,
            d,
            size,
            'look',
            slots,
            false,
            row.body,
            blink ? 'blink' : 'neutral',
          ),
        );
        const game = swap ? { ...sheets, assembly: withRecipe(assembly, cell, { ...row, slots }) } : sheets;
        const p = {
          ...pose,
          aimAngle: ((2 - j) * Math.PI) / 4,
          moving: action !== 'idle',
          sprint: action === 'run' || blink || swap,
          stride: phase,
          time: phase * 1.6,
          expression: blink ? expression : undefined,
        };
        const rig = sampleActorRig(game, cell, p, origin, sceneScale);
        const expected = render((c) => {
          c.scale(zoom, zoom);
          drawActorSkin(c, rig);
        });
        assert(
          expected.some((value) => value),
          row.id,
        );
        assert(studio.equals(expected), row.id + '/' + action + '/' + d);
        count++;
      }
    }
  }
  assert.equal(count, Object.keys(assembly.cells).length * 40);
});

test('表情与游戏头层绑定，正侧可眨眼，后向不画五官，头发帽子与挂点不动', (t) => {
  const sheets = context(t),
    poses = createResidentPoses(sceneScale);
  for (const [key, row] of Object.entries(assembly.cells))
    for (const [j, dir] of directions.entries()) {
      const cell = +key,
        p = { ...pose, aimAngle: ((2 - j) * Math.PI) / 4, moving: true, stride: 0.4, sprint: true };
      const normal = sampleActorRig(sheets, cell, p, origin, sceneScale);
      const active = sampleActorRig(sheets, cell, { ...p, expression }, origin, sceneScale);
      const visible = ['down', 'se', 'sw', 'right', 'left'].includes(dir);
      assert.equal(!!active.expression, visible);
      assert.deepEqual(active.live.layers, normal.live.layers);
      const paint = (sample) =>
        render((c) => {
          c.scale(3.5, 3.5);
          drawActorSkin(c, sample);
        });
      assert.equal(!paint(active).equals(paint(normal)), visible, row.id + '/' + dir);
      const layers = [];
      appendActor({ ...origin, id: row.id, animation: {} }, sheets, cell, { ...p, expression }, layers, poses);
      const face = layers.find((l) => l.id === row.id + ':body:head');
      assert.equal(!face.texture.frame, visible, row.id + '/' + dir);
      const head = normal.live.layers.find((l) => l.name === 'head');
      assert.equal(face.x, head.x);
      assert.equal(face.y, head.y);
      assert.equal(face.mirrorX, head.scaleX < 0);
    }
  assert.equal(poses(sheets, 2, { ...pose, expression }), undefined);
});

test('头像和全身采用相同表情时钟，替换头部后跟随新脸', (t) => {
  const sheets = context(t);
  const portrait = (lib, clock) => {
    const c = canvas();
    assert(paintActorPortrait(c, { ...sheets, assembly: lib }, 2, 'speak', '', 0, clock, 0, 0, 168));
    return pixels(c);
  };
  const row = assembly.cells[2];
  const swap = withRecipe(assembly, 2, { ...row, slots: { ...row.slots, face: 'luna' } });
  assert(!portrait(assembly, 0.9).equals(portrait(swap, 0.9)));
  assert(!portrait(swap, 0.9).equals(portrait(swap, 0)));
});

test('对话同名头像按说话人绑定，标点、时钟和台词结束保持同步', async () => {
  const { speakerPose, dialogueFace } = await load('animation');
  const line = { speaker: '旅人', actorId: 'luna', portrait: 0, text: '你来了？' };
  const state = { lines: [line], index: 0, charT: 0.12 };
  const cue = speakerPose(state, 0.9);
  assert.equal(cue.cell, dialogueFace(line).actor);
  assert.equal(assembly.cells[cue.cell].id, 'luna');
  assert.deepEqual(cue.expression, { mood: 'think', text: line.text, elapsed: 0.12, clock: 0.9 });
  assert.equal(speakerPose({ ...state, index: 1 }, 1), undefined);
  assert.equal(speakerPose(null, 1), undefined);
  assert.equal(dialogueFace({ ...line, speaker: '窗台上的小满', actorId: undefined }).actor, undefined);
  assert.equal(dialogueFace({ ...line, actorId: 'player', text: '小心！' }).expression, 'surprise');
});

test('剧情转头按头层实际朝向绑定，保留手臂、道具和所有帧变换', async (t) => {
  const sheets = context(t);
  const { assembleStory } = await load('animation');
  const image = await viaGame('chapter-one/story-props.png');
  const turns = new Set();
  for (const [project, action] of [
    ['D01-mira', 'ledger_turn'],
    ['D.A2-common-town_child', 'look_back'],
  ]) {
    const { actor, cuts, poses, joints } = read('chapter-one/' + project + '.json');
    for (const [i, view] of ['right', 'se', 'down', 'sw', 'left', 'nw', 'up', 'ne'].entries()) {
      for (const frame of poses[view][action].frames) {
        const turn = frame.map(([key]) => joints[view][key]?.[0]).find((n) => n?.startsWith('head'));
        if (!turn) continue;
        turns.add(turn);
        const take = { actor, cuts, image, view, joints: joints[view], frame };
        const before = assembleStory(sheets, take);
        const after = assembleStory(sheets, take, expression);
        assert.deepEqual(after.frame, before.frame);
        assert.deepEqual(after.cuts, before.cuts);
        assert.deepEqual(after.sources, before.sources);
        const angle = (i + { head: 0, headTurn1: 1, headTurn2: 2 }[turn]) % 8;
        assert.equal(!!after.faces, angle <= 4, view + '/' + turn);
      }
    }
  }
  assert.equal(turns.size, 3);
});

test('正式图集不可缺失，全部居民招呼沿用地图图层、肩部和胸部挂点', async (t) => {
  const { loadActorAppearance, loadActorRigs, townRigs } = await load('assets');
  await assert.rejects(
    loadActorAppearance((path) => path === 'actors/production.webp' ? null : viaGame(path), read),
    /production.webp/,
  );
  const sheets = context(t);
  sheets.rigs = await loadActorRigs(townRigs, sheets.skins, viaGame);
  const shape = (l) => [l.name, l.source === production, l.part.x, l.part.y, l.part.width, l.part.height];
  for (const { cell, actorId } of townRigs) {
    for (let i = 0; i < 8; i++) {
      const look = { ...pose, dir: ['down', 'right', 'right', 'right', 'up', 'left', 'left', 'left'][i],
        aimAngle: ((2 - i) * Math.PI) / 4 };
      const at = (p) => sampleActorRig(sheets, cell, p, origin, sceneScale);
      const rest = at(look);
      const label = actorId + '/' + i;
      for (const seconds of [0, 5 / 15, 11 / 15]) {
        const wave = at({ ...look, customClip: { id: 'greet', seconds } });
        const idle = at({ ...look, time: (seconds * 15 / 11) * 2 * Math.PI / 3 });
        assert.deepEqual(wave.live.layers.map(shape), idle.live.layers.map(shape), label);
        for (const name of ['head', 'nearArm', 'farArm', 'nearThigh', 'farThigh', 'pelvis']) {
          const joint = (rig) => rig.live.layers.find((l) => l.name === name);
          const a = joint(wave), b = joint(idle);
          if (b) assert(Math.hypot(a.x - b.x, a.y - b.y) < 1e-5, label + '/' + name);
        }
        for (const name of ['chestLeft', 'chestRight']) {
          const a = wave.attachment(name), b = idle.attachment(name);
          if (!b.fallback) assert(!a.fallback && Math.hypot(a.x - b.x, a.y - b.y) < 1e-5, label);
        }
        if (seconds === 5 / 15)
          assert(wave.live.layers.some((l, k) => l.name.endsWith('Arm') &&
            Math.abs(l.rotation - rest.live.layers[k].rotation) > 0.3), label);
      }
    }
  }
});
