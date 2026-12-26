import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

export async function actorPacks(cli, dir) {
  // A second actor deliberately shares every action ID, including the new signal.
  const ops = [
    { op: 'character', cell: 1, name: '晨星守卫', weapon: 'iron_sword' },
    { op: 'target', actorId: 'dawn-guard', cell: 17 },
    { op: 'addClip', id: 'beacon', name: '举剑应答', base: 'guard', frames: 10, fps: 10, loop: true },
    { op: 'setKey', clip: 'beacon', frame: 0, bone: 'near-glove', angle: 0 },
    { op: 'setKey', clip: 'beacon', frame: 5, bone: 'near-glove', angle: 35 },
  ];
  await writeFile(dir + '/guard-ops.json', JSON.stringify(ops));
  cli('apply', dir + '/base.json', dir + '/guard-ops.json', dir + '/guard.json');
  const sources = [],
    images = {};
  for (const name of ['courier', 'guard']) {
    const folder = dir + '/' + name + '-pack';
    cli('pack', dir + '/' + name + '.json', folder);
    const clips = JSON.parse(await readFile(folder + '/game-clips.json', 'utf8'));
    for (const source of clips) {
      assert.ok(!Object.hasOwn(images, source.image));
      images[source.image] = (await readFile(folder + '/' + source.image)).toString('base64');
    }
    sources.push(...clips);
  }
  return { sources, images };
}

// Exercise public world NPC resolution with two real packs, matching portrait
// numbers, one shared action name and different movement phases.
export async function loadResidents({ sources, images }) {
  const { loadActorClips, residentCell } = await import('/src/assets/index.ts');
  const { sampleActorRig } = await import('/src/animation/index.ts');
  const { buildWorldSceneInput } = await import('/src/scenes/index.ts');
  const { WebGpuRendererHost } = await import('/src/graphics/index.ts');
  const loaded = new Map();
  const clips = await loadActorClips(sources, async (filename) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + images[filename];
    await image.decode();
    loaded.set(filename, image);
    return image;
  });
  const sheets = { clips };
  const npcs = ['lantern-courier', 'dawn-guard'].map((id) => ({ id, portrait: 8 }));
  const cells = npcs.map((n) => residentCell(sheets, n));
  const actors = npcs.map(({ id }, i) => ({
    kind: 'npc',
    id: 'npc:' + id,
    type: 'guard',
    facing: i ? 'left' : 'right',
    x: 35 + 50 * i,
    y: 52,
    animation: { moving: i === 0, animT: 0.5, attackT: 0, castT: 0, hurtT: 0, flashT: 0, phase: 0 },
  }));
  const snapshot = {
    sceneId: 'world',
    tick: 0,
    time: 0.3,
    camera: { x: 0, y: 0 },
    viewport: { width: 120, height: 72 },
    actors,
    projectiles: [],
  };
  const scene = buildWorldSceneInput(
    {
      mode: 'play',
      sceneGeneration: () => 1,
      sceneSnapshot: () => snapshot,
      heroPose: () => ({}),
      heroCell: () => 0,
      world: { npcSpawns: npcs, visibleTerrainChunks: () => [], visibleDecorations: () => [] },
      dungeon: null,
    },
    { actors: sheets },
  );
  if (scene?.sprites.length !== 2) throw Error('World failed to assemble both residents');
  function expected(i, key) {
    const row = sources.find((s) => s.actorId === npcs[i].id && s.clipId === key);
    return loaded.get(row.image);
  }
  for (const [i, sprite] of scene.sprites.entries()) {
    if (sprite.texture.source !== expected(i, i ? 'idle' : 'walk') || sprite.mirrorX !== (i === 1))
      throw Error('NPC cell mismatch');
    const pose = {
      dir: 'right',
      moving: false,
      stride: 0,
      time: 0,
      phase: 0,
      customClip: { id: 'beacon', seconds: 0.45 },
    };
    const named = sampleActorRig(sheets, cells[i], pose, actors[i], 1);
    if (named.frame.sheet !== expected(i, 'beacon') || named.attachment('nearHand').fallback)
      throw Error('Cross-actor clip leakage');
  }
  if (scene.sprites[0].texture.frame.x !== 6 * 96) throw Error('Walk phase mismatch');
  if (residentCell(sheets, { id: 'untouched', portrait: 8 }) !== 2) throw Error('Unexpected portrait change');
  const stage = document.createElement('div');
  const canvas = document.createElement('canvas');
  stage.id = 'actors-qa';
  stage.append(canvas);
  document.body.append(stage);
  stage.style.cssText = 'position:fixed;inset:0 auto auto 0;background:#141623;z-index:900';
  const host = WebGpuRendererHost({
    container: stage,
    fallbackCanvas: canvas,
    width: 480,
    height: 288,
    sceneProvider: () => scene,
  });
  try {
    const { actualBackend } = await host.start();
    if (actualBackend !== 'webgpu') throw Error('Resident scene did not reach WebGPU');
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const gpu = stage.querySelector('[data-renderer=webgpu]');
    const copy = document.createElement('canvas');
    copy.width = 480;
    copy.height = 288;
    const ctx = copy.getContext('2d');
    host.render(scene);
    ctx.drawImage(gpu, 0, 0);
    const pixels = ctx.getImageData(0, 0, 480, 288).data;
    const count = [0, 0];
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i] > 65 || pixels[i + 1] > 65 || pixels[i + 2] > 65) count[Number((i / 4) % 480 >= 240)]++;
    if (count.some((n) => n < 200)) throw Error('Empty WebGPU actor ' + count);
    return { png: copy.toDataURL().split(',')[1], cells, activeClips: loaded.size, count, actualBackend };
  } finally {
    host.destroy();
    stage.remove();
  }
}
