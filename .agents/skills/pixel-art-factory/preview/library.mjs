import { auditCreature } from './creatures.mjs';
import { createAssetLibrary, loadActorRigs, residentCell } from '../../../../src/assets/index.ts';
import { creaturePose, sampleActorRig } from '../../../../src/animation/index.ts';
import { decode, sampler } from '../../../../tools/replay/decoder.mjs';
import { painter } from '../../../../tools/replay/paint.mjs';

async function read(path) {
  const r = await fetch(path, { cache: 'no-store' });
  if (!r.ok) throw Error(path);
  return r.json();
}
async function image(path) {
  const bitmap = new Image();
  bitmap.src = path;
  await bitmap.decode();
  return bitmap;
}
export async function openLibrary(batch) {
  if (!/^[a-z][a-z0-9_-]{0,47}$/.test(batch)) throw Error('Invalid batch');
  const root =
    (new URLSearchParams(location.search).has('collected')
      ? '/art-source/factory/'
      : '/.verify/art-factory/') +
    batch +
    '/';
  const { items } = await read(root + 'library.json');
  const lease = createAssetLibrary().acquire();
  try {
    const assets = await lease.ready;
    const actors = assets.actors;
    const sources = [];
    for (const item of items) {
      const dir = root + item.id + '/';
      if (item.type === 'creature') {
        item.creature = await read(dir + 'creature.json');
        item.skin = { kind: item.kind, rig: item.creature, image: await image(dir + item.file) };
        if (item.kind) item.duel = await read(dir + 'duel.json');
      } else if (item.type === 'rig') {
        const source = await read(dir + 'actor-rig.json');
        if (source.image) source.image = item.id + '/' + source.image;
        sources.push(source);
        item.source = source;
      } else {
        item.image = await image(dir + (item.file ?? 'sheet.png'));
        const { w, h, cols, rows } = item.sheet;
        if (item.image.width !== w * cols || item.image.height !== h * rows)
          throw Error('Wrong atlas ' + item.id);
      }
    }
    const rigs = await loadActorRigs(sources, actors.skins, (path) => image(root + path), actors.clips);
    for (const source of sources)
      if (!rigs.find(source.cell)) throw Error('Missing base skin ' + source.actorId);
    return {
      items,
      assets: { ...assets, actors: { ...actors, rigs } },
      release: () => lease.release(),
      replay: sources.some((s) => s.resident) ? await read(root + 'duel.json') : null,
    };
  } catch (error) {
    lease.release();
    throw error;
  }
}
export function poseOf(dir, id, seconds) {
  return { dir, time: seconds, phase: 0, stride: 0, moving: false, customClip: { id, seconds } };
}
export function audit({ assets, items }) {
  const results = items.filter((i) => i.creature).map(auditCreature);
  for (const item of items.filter((i) => i.source)) {
    const { cell, clips } = item.source;
    let checks = 0,
      maxGrip = 0,
      peakLayers = 0;
    const seen = new Set();
    for (const clip of clips)
      for (const dir of ['down', 'up', 'left', 'right']) {
        const locks = (item.locks ?? []).filter((l) => l.clip === clip.id && l.dir === dir);
        const refs = new Map();
        for (let i = 0; i < clip.frames * 2 - 1; i++) {
          const frame = i / 2,
            pose = poseOf(dir, clip.id, frame / clip.fps);
          const sample = sampleActorRig(assets.actors, cell, pose, { x: 0, y: 0 }, 1);
          const live = sample?.live;
          if (!live?.layers.length || sample.frame.motion?.clip.id !== clip.id)
            throw Error('No live layers ' + [item.id, dir, clip.id, frame]);
          for (const { x, y, rotation, scaleX, scaleY, part } of live.layers) {
            if (
              ![x, y, rotation, scaleX, scaleY].every(Number.isFinite) ||
              !scaleX ||
              !scaleY ||
              part.x < 0 ||
              part.y < 0 ||
              part.x + part.width > live.sheet.width ||
              part.y + part.height > live.sheet.height
            )
              throw Error('Invalid texture transform ' + [item.id, clip.id, frame]);
          }
          if (item.grip) {
            const socket = live.layers.find((v) => v.name === item.grip);
            if (!socket) throw Error('Missing grip ' + item.grip);
            const drift = Math.hypot(live.nearHand.x - socket.x, live.nearHand.y - socket.y);
            if (!(drift <= 0.1)) throw Error('Grip drift ' + drift);
            maxGrip = Math.max(maxGrip, drift);
          }
          for (const lock of locks) {
            if (
              ![lock.start, lock.end].every(Number.isInteger) ||
              lock.start < 0 ||
              lock.start >= lock.end ||
              lock.end >= clip.frames ||
              !(Number.isFinite(lock.px) && lock.px >= 0)
            )
              throw Error('Invalid plant interval');
            if (frame < lock.start || frame > lock.end) continue;
            const point = live.joints[lock.joint];
            if (!point) throw Error('Invalid joint');
            if (frame === lock.start) refs.set(lock, point);
            const ref = refs.get(lock);
            if (!(Math.hypot(ref.x - point.x, ref.y - point.y) <= lock.px))
              throw Error('Foot drift ' + [clip.id, dir, frame]);
            seen.add(lock);
          }
          checks++;
          peakLayers = Math.max(peakLayers, live.layers.length);
        }
      }
    if (seen.size !== (item.locks ?? []).length) throw Error('Unknown lock target');
    results.push({
      id: item.id,
      actions: clips.length,
      checks,
      peakLayers,
      locks: seen.size,
      maxGrip: item.grip ? maxGrip : null,
    });
  }
  for (const item of items.filter((i) => i.type === 'texture')) {
    const { w, h, cols, rows } = item.sheet;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(item.image, x * w, y * h, w, h, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        let i = 3;
        while (i < data.length && !data[i]) i += 4;
        if (i >= data.length) throw Error('Empty source cell ' + [item.id, x, y]);
      }
  }
  return results;
}
// Substitute only the drawing identity of the first fighter, never write to the decoder.
export function replayView(canvas, { assets, replay: data }, skin) {
  const reader = decode(data),
    at = sampler(reader);
  const paint = painter(
    canvas,
    assets,
    data,
    new Map([
      ['A', '#74d9ff'],
      ['B', '#ffa584'],
    ]),
    reader.fork(),
    skin,
  );
  return (item, seconds) => {
    if (!skin && residentCell(assets.actors, { id: item.actor, portrait: 0 }) !== item.cell)
      throw Error('Actor identity shadowed');
    // Selecting frame N converts it to seconds first. Keep exact seeks
    // on N even when (N / hz) * hz is one floating-point step below N.
    const atFrame = Math.min(seconds * data.hz, data.frames.length - 1);
    const tick = Math.abs(atFrame - Math.round(atFrame)) < 1e-7 ? Math.round(atFrame) : atFrame;
    const units = skin
      ? at(tick)
      : at(tick).map((u, i) => (i ? u : { ...u, npc: true, type: 'npc:' + item.actor }));
    // Frame the actual duel during a long kite or a charge. Keep the
    // fixed inspection camera for the original short open-arena pairs.
    const [hero, enemy] = units;
    const king = item.duelCase === 'phases';
    const follow = king || data.map.name?.startsWith('studio-');
    const width = follow ? Math.max(210, Math.abs(hero.x - enemy.x) + 104) : 210;
    const height = follow ? Math.max(116, Math.abs(hero.y - enemy.y) + (king ? 138 : 104)) : 116;
    paint(tick, units, {
      x: follow ? (hero.x + enemy.x) / 2 : 240,
      y: follow ? (hero.y + enemy.y) / 2 - (king ? 39 : 15) : 135,
      scale: Math.min(canvas.clientWidth / width, canvas.clientHeight / height),
      follow: 0,
    });
    // Read the same interpolated actors and time as the painter. A summon
    // can be in the frame without being an instance of the reviewed skin.
    if (skin) {
      const motion = actor => creaturePose(skin.rig, actor, tick / data.hz).clip;
      const double = units.find(actor => actor.echo && actor.hp > 0);
      const body = enemy.hp > 0 ? motion(enemy) : '已退场';
      return double ? body + ' + ' + motion(double) : body;
    }
  };
}
