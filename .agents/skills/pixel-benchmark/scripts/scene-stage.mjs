// Loaded only in an isolated Chrome benchmark context.
import { createWorldDetails } from '/src/scenes/index.ts';
import { nightFactorAt } from '/src/world/index.ts';

export async function prepareStage({ images, count }, snapshot, sheets) {
  const { width, height } = snapshot.viewport;
  const textures = await Promise.all(
    images.map(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext('2d').drawImage(img, 0, 0);
      return canvas;
    }),
  );
  const columns = Math.ceil(Math.sqrt((count * width) / height)),
    rows = Math.ceil(count / columns),
    size = Math.min(width / columns, height / rows, 96);
  const props = Array.from({ length: count }, (_, i) => {
    const x = (((i % columns) + 0.5) * width) / columns - size / 2,
      y = ((Math.floor(i / columns) + 0.5) * height) / rows - size / 2;
    return {
      id: 'bench:' + i,
      x,
      y,
      width: size,
      height: size,
      sortY: y + (size * 58) / 64,
      alpha: 1,
      source: textures[i % textures.length],
    };
  });
  const view = {
    player: snapshot.actors[0],
    hours: 10,
    day: 1,
    assets: { actors: sheets },
    lowDetail: false,
    nightFactor: () => nightFactorAt(view.hours),
    drawn: () => false,
    world: { visitMotion() {} },
    poiFound: {},
    flags: {},
    interactables: [],
    monsters: [],
    pickups: [],
    arcFx: [],
  };
  const query = { details: createWorldDetails(view), lowDetail: false, nightFactor: view.nightFactor };
  const world = {
    visibleDecorations: () => props,
    lamps: [{ kind: 'lamp', x: width / 2, y: height / 2, r: 130, color: [255, 204, 128], intensity: 1 }],
  };

  const uploads = new Map(),
    original = GPUQueue.prototype.copyExternalImageToTexture;
  GPUQueue.prototype.copyExternalImageToTexture = function (input, ...args) {
    if (textures.includes(input.source)) uploads.set(input.source, (uploads.get(input.source) ?? 0) + 1);
    return original.call(this, input, ...args);
  };
  async function verify(build, host, device, stage) {
    const frames = [];
    for (const hours of [10, 15, 22, 10]) {
      view.hours = hours;
      const scene = build(),
        items = scene.sprites.filter((s) => s.id.startsWith('bench:'));
      const rain = scene.sprites.filter((s) => s.id.startsWith('rain:')).length,
        night = scene.lighting?.night ?? 0;
      if (
        items.length !== count ||
        new Set(items.map((s) => s.texture.source)).size !== textures.length ||
        (hours === 15) !== !!rain ||
        night !== nightFactorAt(hours)
      )
        throw Error('scene state mismatch ' + hours);
      host.render(scene);
      const out = document.createElement('canvas');
      out.width = width;
      out.height = height;
      out.getContext('2d').drawImage(stage.querySelector('canvas'), 0, 0);
      frames.push({ hours, rain, night, items: items.length, png: out.toDataURL() });
      await device.queue.onSubmittedWorkDone();
    }
    if (new Set(frames.map((f) => f.png)).size !== 3 || frames[0].png !== frames.at(-1).png)
      throw Error('weather pixel replay mismatch');
    const bytes = textures.reduce((n, c) => n + c.width * c.height * 4, 0);
    return { frames, bytes, unique: textures.length };
  }
  return {
    query,
    world,
    verify,
    drawnCount(scene, probe) {
      // The legacy sprite pool keys individual character layers by id. Compact rigs
      // additionally submit each resident part as a separate instance.
      const ids = new Set();
      let parts = 0, props = 0;
      for (const sprite of scene.sprites) {
        if (sprite.id.startsWith('bench:')) props++;
        if (ids.has(sprite.id)) {
          if (!sprite.id.startsWith('npc:') || sprite.resident) throw Error('Duplicate scene id ' + sprite.id);
          (probe.duplicateActorLayers ??= {})[sprite.id] = true;
        }
        ids.add(sprite.id);
        parts += sprite.resident?.parts.length ?? 0;
      }
      if (props !== count) throw Error('Missing decoration');
      return ids.size + parts;
    },
    uploads: () => textures.map((c) => uploads.get(c) ?? 0),
    dispose() {
      GPUQueue.prototype.copyExternalImageToTexture = original;
    },
  };
}
