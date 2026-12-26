import { loadActorClips, loadActorRigs } from '../../../src/assets/index.ts';
import { ACTOR_ATLAS } from '../../../src/data/index.ts';
import { drawActor } from '../../../src/animation/index.ts';
import { rigFiles } from './rig-files.mjs';
import { canvas } from './render.mjs';
import { alphaBounds, origin } from './framing.mjs';

import { gameTarget } from './project.mjs';
const image = 'game-atlas.png';
const descriptor = 'game-clip.json';
const size = 96;
const directions = ['down', 'right', 'up'];

// Exclusive right/bottom edges, including partially transparent pixels.
function bounds(layer) {
  const { width, height } = layer;
  const { data } = layer.getContext('2d').getImageData(0, 0, width, height);
  return alphaBounds(data, width, height);
}

async function collect(renderer, project, clip) {
  const samples = [];
  for (const [row, dir] of directions.entries()) {
    for (let index = 0; index < clip.frames; index++) {
      const sample = await renderer.sample(project, clip.id, index, dir);
      const { head, nearHand, farHand } = sample.joints;
      const cast = sample.joints.cast ?? {
        x: nearHand.x + (dir === 'right' ? 4 : 0),
        y: nearHand.y - 3,
      };
      samples.push({
        row,
        dir,
        index,
        masterScale: sample.scale ?? 1,
        layer: sample.canvas,
        visible: bounds(sample.canvas),
        mask: sample.protectedHead && bounds(sample.protectedHead),
        points: { head, nearHand, farHand, cast },
      });
    }
  }
  return samples;
}

// Keep the studio origin (64,103) aligned with (48,94) where possible.
// Reserve extra space below the feet for poses that cross the baseline.
function fit(samples) {
  let radius = 1,
    top = 102,
    bottom = 103;
  function include(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new RangeError('Invalid attachment');
    radius = Math.max(radius, Math.abs(x - 64));
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  for (const { visible, mask, points } of samples) {
    for (const box of [visible, mask]) {
      if (!box) continue;
      include(box.left, box.top);
      include(box.right, box.bottom);
    }
    for (const { x, y } of Object.values(points)) include(x, y);
  }
  const scale = Math.min(1, 48 / radius, 94 / (103 - top), size / (bottom - top));
  const dx = 48 - 64 * scale;
  const dy = Math.min(94 - 103 * scale, size - bottom * scale);
  const pixel = (n) => Math.max(0, Math.min(95, Math.round(n)));
  const project = ({ x, y }) => ({ x: pixel(dx + x * scale), y: pixel(dy + y * scale) });
  function rectangle(box) {
    const x = pixel(Math.floor(dx + box.left * scale));
    const y = pixel(Math.floor(dy + box.top * scale));
    const width = Math.min(size, Math.ceil(dx + box.right * scale)) - x;
    const height = Math.min(size, Math.ceil(dy + box.bottom * scale)) - y;
    return { x, y, width, height };
  }
  return { scale, dx, dy, project, rectangle };
}

function bake(ctx, sample, layout, clip, actorId) {
  const { row, dir, index, layer, visible, mask, points } = sample;
  const x = index * size,
    y = row * size;
  const { scale, dx, dy, project } = layout;
  if (visible) {
    const { left, top, right, bottom } = visible;
    const w = right - left,
      h = bottom - top;
    ctx.drawImage(layer, left, top, w, h, x + dx + left * scale, y + dy + top * scale, w * scale, h * scale);
  }
  const head = project(points.head);
  // Round boundaries instead of accumulating a fractional millisecond error.
  const ms = (i) => Math.round((i * 1000) / clip.fps);
  return {
    actorId,
    action: 'custom:' + clip.id,
    frameId: [actorId, dir, 'custom:' + clip.id, index].join('/'),
    dir,
    view: ['front', 'side', 'back'][row],
    index,
    loop: clip.loop,
    durationMs: ms(index + 1) - ms(index),
    x,
    y,
    width: size,
    height: size,
    foot: { x: 48, y: 94 },
    head,
    protectedHead: mask ? layout.rectangle(mask) : { ...head, width: 1, height: 1 },
    nearHand: project(points.nearHand),
    farHand: project(points.farHand),
    cast: project(points.cast),
  };
}

function encode(source) {
  const bytes = new TextEncoder().encode(JSON.stringify(source));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 16384)
    binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(binary);
}

async function bakeAction(renderer, snapshot, clipId, filename) {
  const { actorId, cell } = gameTarget(snapshot);
  const clip = snapshot.clips.find((c) => c.id === clipId);
  if (!clip) throw new RangeError('Unknown clip ' + clipId);
  const samples = await collect(renderer, snapshot, clip);
  const layout = fit(samples);
  const sheet = canvas(size * clip.frames, size * directions.length);
  const ctx = sheet.getContext('2d');
  const manifest = samples.map((sample) => bake(ctx, sample, layout, clip, actorId));
  const masterScale = samples[0].masterScale;
  if (samples.some((s) => s.masterScale !== masterScale)) throw Error('Inconsistent studio scale');
  const source = {
    actorId,
    cell,
    image: filename,
    action: 'custom:' + clipId,
    clipId,
    name: clip.name,
    base: clip.base,
    fps: clip.fps,
    frames: clip.frames,
    loop: clip.loop,
    scale: layout.scale,
    masterScale,
    framing: {
      scale: masterScale * layout.scale,
      baseline: Math.min(94, layout.dy + origin.y * layout.scale),
    },
    manifest,
  };
  const url = sheet.toDataURL('image/png');
  const prefix = 'data:image/png;base64,';
  if (!url.startsWith(prefix)) throw new Error('Game atlas PNG export failed');
  return { png: { name: filename, base64: url.slice(prefix.length) }, source };
}

export async function gameFiles(renderer, project, clipId) {
  const { png, source } = await bakeAction(renderer, structuredClone(project), clipId, image);
  return [png, { name: descriptor, base64: encode(source) }];
}

// Numbered image names avoid collisions on case-insensitive filesystems.
// Read images through the returned manifest, keeping user IDs out of paths.
export async function gamePack(renderer, project, beforeClip) {
  const snapshot = structuredClone(project);
  const { cell } = gameTarget(snapshot);
  const sources = [],
    files = [];
  for (const [index, clip] of snapshot.clips.entries()) {
    await beforeClip?.(clip, index);
    const { png, source } = await bakeAction(
      renderer,
      snapshot,
      clip.id,
      'actor-' + cell + '-' + index + '.png',
    );
    if (snapshot.target && cell >= ACTOR_ATLAS.castCells && clip.id === 'idle' && clip.base === 'idle')
      source.resident = true;
    files.push(png);
    sources.push(source);
  }
  files.push({ name: 'game-clips.json', base64: encode(sources) }, ...(await rigFiles(renderer, snapshot)), {
    name: 'project.json',
    base64: encode(snapshot),
  });
  return { files };
}

export async function openPlayback(files) {
  function file(name) {
    const data = files.find((f) => f.name === name)?.base64;
    if (!data) throw new Error('Missing ' + name);
    return data;
  }
  const bytes = Uint8Array.from(atob(file(descriptor)), (c) => c.charCodeAt(0));
  const source = JSON.parse(new TextDecoder().decode(bytes));
  const { frames, manifest } = source;
  const { actorId, cell } = gameTarget({ target: { actorId: source.actorId, cell: source.cell } });
  if (
    source.action !== 'custom:' + source.clipId ||
    (source.masterScale !== undefined &&
      !(Number.isFinite(source.masterScale) && source.masterScale > 0 && source.masterScale <= 1)) ||
    source.image !== image ||
    !Number.isInteger(frames) ||
    frames < 2 ||
    frames > 64 ||
    !Array.isArray(manifest) ||
    manifest.length !== frames * directions.length ||
    manifest.some(
      (m, i) =>
        m.action !== 'custom:' + source.clipId ||
        m.index !== i % frames ||
        m.dir !== directions[Math.floor(i / frames)],
    )
  )
    throw new Error('Invalid studio clip');
  const atlas = new Image();
  atlas.src = 'data:image/png;base64,' + file(image);
  await atlas.decode();
  const clips = await loadActorClips([source], async () => atlas);
  if (!clips.find(cell, 'custom:' + source.clipId)) throw new Error('Missing custom clip');
  const times = [];
  let elapsed = 0;
  for (const { durationMs } of manifest.slice(0, frames)) {
    times.push((elapsed + durationMs / 2) / 1000);
    elapsed += durationMs;
  }
  return player({ clips }, source, (frame) => times[frame]);
}

// Reopen the serialized rig, with no frame atlas available to hide a missing binding.
export async function openRigPlayback(renderer, project, clipId) {
  const clip = project.clips.find((c) => c.id === clipId);
  if (!clip) throw Error('Unknown clip ' + clipId);
  const files = await rigFiles(renderer, project);
  const body = files.find((f) => f.name === 'actor-rig.json');
  const bytes = Uint8Array.from(atob(body.base64), (c) => c.charCodeAt(0));
  const source = JSON.parse(new TextDecoder().decode(bytes));
  const rigs = await loadActorRigs([source], renderer.skins, async (name) => {
    const file = files.find((f) => f.name === name);
    if (!file) return null;
    const image = new Image();
    image.src = 'data:image/png;base64,' + file.base64;
    await image.decode();
    return image;
  });
  if (!rigs.find(source.cell)?.motion(clipId)) throw Error('Missing studio rig');
  const { scale: masterScale } = await renderer.sample(project, clipId, 0);
  return player(
    { rigs },
    { ...source, clipId, frames: clip.frames, masterScale },
    (frame) => frame / clip.fps,
  );
}

function player(binding, source, seconds) {
  const sheets = Object.freeze(binding);
  const { actorId, cell, frames } = source;
  const zoom = (size / (cell < 2 ? ACTOR_ATLAS.heroWidth : ACTOR_ATLAS.npcWidth)) * (source.masterScale ?? 1);
  function pose(frame, dir) {
    if (
      !Number.isFinite(frame) ||
      (!sheets.rigs && !Number.isInteger(frame)) ||
      frame < 0 ||
      frame >= frames ||
      !(dir === 'left' || directions.includes(dir))
    )
      throw new RangeError('Invalid frame or direction');
    return {
      time: 0,
      customClip: { id: source.clipId, seconds: seconds(frame) },
      dir,
      moving: false,
      phase: 0,
      stride: 0,
    };
  }
  function draw(frame, dir, result = canvas()) {
    const sample = pose(frame, dir);
    const ctx = result.getContext('2d');
    ctx.clearRect(0, 0, result.width, result.height);
    ctx.save();
    ctx.translate(origin.x, origin.y);
    ctx.scale(zoom, zoom);
    drawActor(ctx, cell, 0, 0, { ...sample, sheets }, 1);
    ctx.restore();
    return result;
  }
  return Object.freeze({ sheets, actorId, cell, pose, draw, zoom });
}

export async function loadPreview(files) {
  return (await openPlayback(files)).draw;
}
