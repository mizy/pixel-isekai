import type { Cut } from '../materials/actor-atlas';
import type { PixiModule } from '../webgpu/pixi';
import type { PartPose, WorldSprite } from '../webgpu/scene';

// CPU equivalent for unsupported cuts and the reference renderer.
export function resolvePose(item: WorldSprite): WorldSprite {
  if (!item.tween) return item;
  const {from, to} = item.tween;
  const mix = (field: keyof PartPose) => from[field] + (to[field] - from[field]) * (item.ratio ?? 0);
  const width = mix('width');
  return {...item, tween: undefined, x: item.x + mix('x'), y: item.y + mix('y'),
    width: Math.abs(width), mirrorX: width < 0, height: mix('height'), rotation: mix('rotation'),
    anchorX: mix('anchorX'), anchorY: mix('anchorY'), alpha: mix('alpha')};
}

const stride = 20;
export function poseTable(pixi: PixiModule) {
  let data = new Float32Array(stride * 256);
  const buffer = new pixi.Buffer({data,usage:pixi.BufferUsage.STORAGE | pixi.BufferUsage.COPY_DST});
  const shared = new Map<NonNullable<WorldSprite['tween']>,number>();
  let cursor = 0;
  function write(p: PartPose) {
    data[cursor++] = p.x;
    data[cursor++] = p.y;
    data[cursor++] = p.width;
    data[cursor++] = p.height;
    data[cursor++] = p.anchorX;
    data[cursor++] = p.anchorY;
    data[cursor++] = p.rotation;
    data[cursor++] = p.alpha;
  }
  function index(item: WorldSprite, cut: Cut) {
    const tween = item.tween;
    if (tween) {
      const cached = shared.get(tween);
      if (cached !== undefined) return cached;
    }
    if (cursor === data.length) {
      const next = new Float32Array(data.length * 2);
      next.set(data);
      data = next;
    }
    const start = cursor / stride;
    const f = item.texture.frame!;
    if (tween) {
      write(tween.from);
      write(tween.to);
      shared.set(tween,start);
    } else {
      data[cursor++] = 0;
      data[cursor++] = 0;
      data[cursor++] = (item.width ?? f.width) * (item.mirrorX ? -1 : 1);
      data[cursor++] = item.height ?? f.height;
      data[cursor++] = item.anchorX ?? .5;
      data[cursor++] = item.anchorY ?? 1;
      data[cursor++] = item.rotation ?? 0;
      data[cursor++] = item.alpha ?? 1;
      data.copyWithin(cursor, cursor-8, cursor);
      cursor += 8;
    }
    data[cursor++] = f.x + cut.dx;
    data[cursor++] = f.y + cut.dy;
    data[cursor++] = f.width;
    data[cursor++] = f.height;
    return start;
  }
  return {
    index, buffer,
    begin() { cursor = 0; shared.clear(); },
    upload() { if (cursor) buffer.setDataWithSize(data, cursor, true); },
    get bytes() { return cursor * 4; },
  };
}
