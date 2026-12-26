import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

// Only the candidate PNG is served locally. The production asset library must
// resolve its URL and bind the same atlas it would in a released game.
export async function reviewInstalledRigs(page, dir) {
  const specs = [];
  for (const name of ['courier', 'guard']) {
    const base = dir + '/' + name + '-pack/';
    const spec = JSON.parse(await readFile(base + 'actor-rig.json', 'utf8'));
    specs.push(spec);
  }
  const { images, ...report } = await page.evaluate(installedRigs, specs);
  assert.equal(images.length, 40);
  assert.ok(report.poses > 20);
  assert.ok(report.maxGripError < 1e-6);
  await Promise.all(
    images.map((image, i) => writeFile(dir + '/live-' + i + '.png', Buffer.from(image, 'base64'))),
  );
  return report;
}

async function installedRigs(sources) {
  const { createAssetLibrary, residentCell } = await import('/src/assets/index.ts');
  const { createResidents } = await import('/src/characters/index.ts');
  const { createCpuArena } = await import('/src/memory/index.ts');
  const { buildWorldSceneInput, createSceneSnapshot, WORLD_ACTOR_SCALE } =
    await import('/src/scenes/index.ts');
  const { sampleActorRig } = await import('/src/animation/index.ts');
  const { WebGpuRendererHost } = await import('/src/graphics/index.ts');
  const library = createAssetLibrary();
  const lease = library.acquire(sources);
  const owner = createResidents(createCpuArena(4096), 2);
  const stage = document.createElement('div');
  const fallbackCanvas = document.createElement('canvas');
  stage.append(fallbackCanvas);
  document.body.append(stage);
  let host;
  const ensure = (ok, label) => {
    if (!ok) throw Error('Live rig: ' + label);
  };
  try {
    const { actors } = await lease.ready;
    const spawns = sources.map(({ actorId }, i) => ({
      id: actorId,
      name: actorId,
      sprite: 'guard',
      portrait: 8,
      tx: 2 + 3 * i,
      tz: 3,
      range: 0,
      speed: 0,
      wander: false,
    }));
    const npcs = owner.reset(spawns, { behavior: () => 0, effects: () => 0 });
    const cells = npcs.map((n) => residentCell(actors, n));
    ensure(cells.join(',') === '16,17', 'roster identity');
    ensure(
      !actors.clips.find(16, 'custom:beacon') && !actors.clips.find(17, 'custom:beacon'),
      'unexpected baked clip',
    );
    const cancel = npcs.map((n) => owner.playMotion(n, 'beacon'));
    const player = { ...npcs[0], x: 64, y: 56 };
    const nav = { routes: {}, sample: () => 0, blocked: () => false, move: () => {} };
    function step(dt) {
      for (const n of npcs) ensure(owner.advance(n, player, dt, 12, nav), 'motion clock');
    }
    function world(tick) {
      const snap = createSceneSnapshot({
        sceneId: 'world',
        tick,
        time: tick / 20,
        camera: { x: 0, y: 12 },
        viewport: { width: 128, height: 60 },
        player,
        npcs,
        monsters: [],
        projectiles: [],
      });
      return buildWorldSceneInput(
        {
          mode: 'play',
          sceneGeneration: () => 1,
          sceneSnapshot: () => ({ ...snap, actors: snap.actors.slice(1) }),
          heroPose: () => ({}),
          heroCell: () => 0,
          world: { npcSpawns: spawns, visibleTerrainChunks: () => [], visibleDecorations: () => [] },
        },
        { actors },
      );
    }
    step(0);
    let scene = world(0);
    const width = 768,
      height = 360;
    host = WebGpuRendererHost({
      container: stage,
      fallbackCanvas,
      width,
      height,
      sceneProvider: () => scene,
    });
    const { actualBackend } = await host.start();
    ensure(actualBackend === 'webgpu', 'missing GPU');
    const gpu = stage.querySelector('[data-renderer=webgpu]');
    const copy = document.createElement('canvas');
    copy.width = width;
    copy.height = height;
    const ctx = copy.getContext('2d');
    const images = [],
      poses = new Set(),
      sheets = new Set();
    let maxGripError = 0;
    const layer = (i, name) => scene.sprites.find((s) => s.id === 'npc:' + npcs[i].id + ':body:' + name);
    const signature = (i, name) => {
      const bone = layer(i, name);
      return [bone.x, bone.y, bone.rotation].join(',');
    };
    for (let i = 0; i < 40; i++) {
      if (i) step(1 / 20);
      scene = world(i);
      const lamp = layer(0, 'lamp'),
        sword = layer(1, 'near-blade');
      ensure(lamp && sword && !layer(1, 'lamp') && !layer(0, 'near-blade'), 'shared gesture leaked');
      ensure(lamp.texture.source !== sword.texture.source, 'wrong shared sheet');
      for (const s of scene.sprites) sheets.add(s.texture.source);
      const n = npcs[0];
      const rig = sampleActorRig(
        actors,
        cells[0],
        {
          dir: n.dir,
          moving: n.moving,
          time: i / 20,
          stride: n.animT,
          phase: n.phase,
          customClip: n.customClip,
        },
        n,
        WORLD_ACTOR_SCALE,
      );
      ensure(rig.live && rig.live.layers.length > 12, 'baked substitution');
      const hand = rig.attachment('nearHand');
      maxGripError = Math.max(maxGripError, Math.hypot(lamp.x - hand.x, lamp.y - hand.y));
      poses.add(signature(0, 'lamp'));
      host.render(scene);
      ctx.drawImage(gpu, 0, 0);
      images.push(copy.toDataURL().split(',')[1]);
      if (i === 10) {
        const pixels = ctx.getImageData(0, 0, width, height).data;
        const count = [0, 0];
        for (let k = 0; k < pixels.length; k += 4)
          if (Math.max(pixels[k], pixels[k + 1], pixels[k + 2]) > 80)
            count[Number((k / 4) % width >= width / 2)]++;
        ensure(
          count.every((n) => n > 1000),
          'empty GPU actor ' + count,
        );
      }
    }
    ensure(sheets.size === 2, 'per-frame texture churn');
    const lastLamp = signature(0, 'lamp'),
      lastBlade = signature(1, 'near-blade');
    ensure(cancel[0]() && !cancel[0](), 'cancel courier');
    scene = world(39);
    ensure(
      signature(0, 'lamp') !== lastLamp && signature(1, 'near-blade') === lastBlade,
      'cancel affected neighbour',
    );
    ensure(cancel[1](), 'cancel guard');
    scene = world(39);
    ensure(signature(1, 'near-blade') !== lastBlade, 'guard did not return to idle');
    const regular = library.acquire();
    const ordinary = await regular.ready.finally(regular.release);
    ensure(residentCell(ordinary.actors, npcs[0]) === 2, 'rig persisted into ordinary scene');
    return {
      images,
      actualBackend,
      cells,
      poses: poses.size,
      sheets: sheets.size,
      maxGripError,
      cancelled: 2,
    };
  } finally {
    host?.destroy();
    stage.remove();
    owner.dispose();
    lease.release();
  }
}
