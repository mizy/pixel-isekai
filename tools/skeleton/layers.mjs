// Bone positions already include parent motion. Translate once, in source-cell pixels.
import { blit, makeBuf } from '../../scripts/pixel-buffer.mjs';
import { checkImage } from '../assets/rgba.mjs';

function local(point, image, label) {
  if (!Number.isInteger(point?.x) || !Number.isInteger(point.y) ||
      point.x < 0 || point.y < 0 || point.x >= image.w || point.y >= image.h)
    throw new Error('Invalid local ' + label);
  return point;
}

function joints(rig) {
  const { root, pelvis, chest, head, near, far, legs, spell, weapon } = rig;
  return {
    root, pelvis, chest, head, spell, weapon,
    nearHand: near.hand, farHand: far.hand,
    nearShoulder: near.shoulder, farShoulder: far.shoulder,
    hip0: legs[0].hip, knee0: legs[0].knee, toe0: legs[0].toe,
    hip1: legs[1].hip, knee1: legs[1].knee, toe1: legs[1].toe,
  };
}

export function bindView(view, images, cell) {
  const layers = new Map();
  for (const layer of view.layers) {
    const { id, source, pivot } = layer;
    if (!id || typeof id !== 'string' || layers.has(id)) throw new Error('Invalid or duplicate layer');
    const image = images.get(source);
    if (!image || ![image.w, image.h].every(v => Number.isInteger(v) && v > 0 && v <= cell))
      throw new Error('Missing or oversized layer ' + id);
    checkImage(image, image.w, image.h);
    local(pivot, image, 'pivot ' + id);
    let visible = false;
    for (let i = 3; i < image.data.length; i += 4) {
      if (image.data[i] === 255) visible = true;
      else if (image.data[i]) throw new Error('Non-binary alpha in ' + id);
    }
    if (!visible) throw new Error('Empty layer ' + id);
    layers.set(id, { ...layer, image });
  }
  for (const name of ['nearHand', 'farHand']) {
    const mark = view.anchors?.[name];
    const layer = layers.get(mark?.layer);
    if (layer?.bone !== name) throw new Error('Missing binding for ' + name);
    local(mark, layer.image, name);
  }
  return layers;
}

export function composeView(layers, anchors, rig, { cell, foot }, order = [...layers.keys()]) {
  if (!Array.isArray(order) || order.length !== layers.size || new Set(order).size !== layers.size)
    throw new Error('Invalid layer order');
  const bones = joints(rig);
  const image = makeBuf(cell, cell);
  const hands = {};
  const placements = [];
  let left = cell, top = cell, right = 0, bottom = 0;
  for (const id of order) {
    const layer = layers.get(id);
    if (!layer || !Object.hasOwn(bones, layer.bone)) throw new Error('Invalid layer or bone ' + id);
    const { image: part, bone, pivot } = layer;
    const x = Math.round(cell / 2 + bones[bone].x) - pivot.x;
    const y = Math.round(foot + bones[bone].y) - pivot.y;
    if (![x, y].every(Number.isInteger) || x < 0 || y < 0 || x + part.w > cell || y + part.h > cell)
      throw new Error('Layer outside cell ' + id);
    blit(image, part, x, y);
    placements.push({ id, bone, x, y });
    if (anchors[bone]?.layer === id) {
      hands[bone] = { x: x + anchors[bone].x, y: y + anchors[bone].y };
    }
    if (bone === 'head') {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + part.w);
      bottom = Math.max(bottom, y + part.h);
    }
  }
  if (!right) throw new Error('Missing protected head');
  const protectedHead = { x: left, y: top, width: right - left, height: bottom - top };
  return { image, anchors: hands, protectedHead, placements };
}
