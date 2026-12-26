import { loadAssets } from '../../../src/assets/index.ts';
import { solveRigMotion, RIG_REFERENCE_SIZE as size } from '../../../src/animation/index.ts';
import { frameScale, measurePieces, projectPoint } from './framing.mjs';

export const degrees = Math.PI / 180;

export function canvas(w = 128, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').imageSmoothingEnabled = false;
  return c;
}

function pieceFor(node, rig, source, dir) {
  const { definition: d, layer } = node;
  if (d.hidden || (!source && !layer?.part)) return;
  const scaleX = layer?.scaleX ?? ((dir === 'left' ? -1 : 1) * size) / 96;
  const scaleY = layer?.scaleY ?? size / 96;
  if (!source) return { node, scaleX, scaleY, image: rig.sheet, ...layer.part };
  const strip = source.width === 192 && source.height === 64;
  return {
    node,
    scaleX,
    scaleY,
    image: source,
    x: strip ? (dir === 'up' ? 128 : dir === 'down' ? 0 : 64) : 0,
    y: 0,
    width: strip ? 64 : source.width,
    height: source.height,
    pivotX: d.pivotX,
    pivotY: d.pivotY,
  };
}

function paint(c, piece, scale) {
  const { node, image, x, y, width, height, scaleX, scaleY, pivotX, pivotY } = piece;
  const ctx = c.getContext('2d');
  const pt = projectPoint(node, scale);
  ctx.save();
  ctx.translate(pt.x, pt.y);
  ctx.rotate(node.rotation);
  ctx.scale(scaleX * scale, scaleY * scale);
  ctx.drawImage(image, x, y, width, height, -pivotX, -pivotY, width, height);
  ctx.restore();
}

function compose(skin, project, clip, frame, dir, images) {
  const { rig, solved, order: layers, joints } = solveRigMotion(skin, project, clip, frame, dir);
  const pieces = [];
  for (const id of layers) {
    const node = solved.get(id);
    if (!node) throw Error('骨骼未绑定 ' + id);
    const piece = pieceFor(node, rig, images.get(id), dir);
    if (piece) pieces.push(piece);
  }
  return { rig, solved, pieces, joints };
}

export async function createRenderer() {
  const { actors } = await loadAssets();
  const loaded = new Map();
  async function imageFor(url) {
    if (!/^data:image\/(png|webp);base64,/.test(url)) throw Error('仅加载内嵌 PNG 或 WebP');
    if (!loaded.has(url)) {
      const image = new Image();
      image.src = url;
      loaded.set(
        url,
        image.decode().then(() => {
          if (image.width > 2048 || image.height > 2048) throw Error('部件超过 2048 像素');
          return image;
        }),
      );
    }
    return loaded.get(url);
  }
  // Project commands return immutable revisions. Sharing the pending preparation
  // keeps timeline thumbnails, masks and stage playback on exactly the same fit.
  const measure = measurePieces();
  let active;
  async function prepare(project, clip, skin) {
    const bound = project.bones.filter((b) => b.image);
    const images = new Map(await Promise.all(bound.map(async (b) => [b.id, await imageFor(b.image)])));
    const urls = new Set(bound.map((b) => b.image));
    for (const key of loaded.keys()) if (!urls.has(key)) loaded.delete(key);
    const get = (frame, dir) => compose(skin, project, clip, frame, dir, images);
    function* views() {
      for (const dir of ['down', 'right', 'up']) {
        for (let i = 0; i < clip.frames; i++) yield get(i, dir);
      }
    }
    return { get, scale: frameScale(views(), measure) };
  }

  async function sample(project, clipId, frame, dir = project.dir) {
    const clip = project.clips.find((c) => c.id === clipId);
    if (!clip || !Number.isInteger(frame) || frame < 0 || frame >= clip.frames)
      throw Error('无效的动作或帧号');
    const skin = actors?.skins?.[project.cell];
    if (!skin) throw Error('缺少皮肤 ' + project.cell);
    if (
      active?.project !== project ||
      active.clip !== clip ||
      active.skin !== skin ||
      active.weapon !== project.weapon
    ) {
      active = { project, clip, skin, weapon: project.weapon, promise: prepare(project, clip, skin) };
    }
    const { get, scale } = await active.promise;
    const { rig, solved, pieces, joints } = get(frame, dir);
    const result = canvas(),
      protectedHead = canvas(),
      editable = canvas();
    for (const piece of pieces) {
      const id = piece.node.id;
      paint(result, piece, scale);
      if (id === 'head') paint(protectedHead, piece, scale);
      if (id === 'coat' || /-(glove|sleeve)$/.test(id)) paint(editable, piece, scale);
    }
    const bones = [...solved.values()].map((b) => ({
      id: b.id,
      ...projectPoint(b, scale),
      angle: b.angle,
      parentAngle: b.parentAngle,
    }));
    const points = Object.fromEntries(Object.entries(joints).map(([k, p]) => [k, projectPoint(p, scale)]));
    return { canvas: result, protectedHead, editable, joints: points, bones, rig, scale };
  }
  return { sample, imageFor, skins: actors?.skins };
}
