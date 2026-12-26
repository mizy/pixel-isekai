import { ACTOR_ATLAS as atlas, type Dir } from '../../data';
import type { Point } from '../skeletal/pose';

type FrameTransform = Readonly<{ dx: number; rise: number; rotation: number; w: number }>;

export function placeFrame(frame: FrameTransform, dir: Dir, origin: Point, scale: number) {
  const mirror = dir === 'left';
  const sign = mirror ? -1 : 1;
  const root = { x: origin.x, y: origin.y, mirror, layer: 'ground' } as const;
  const body = {
    x: origin.x + sign * frame.dx * scale,
    y: origin.y - frame.rise * scale,
    rotation: frame.rotation * sign,
    mirror,
    size: frame.w * scale,
    layer: 'body',
  } as const;
  return { root, body } as const;
}

// 图集挂点使用帧内像素。无逐帧手部标注时只提供胸前预设。
export function frameAttachment(
  body: ReturnType<typeof placeFrame>['body'],
  anchor?: Point | null,
  layer: 'near' | 'far' = 'near',
) {
  const valid = anchor && Number.isFinite(anchor.x) && Number.isFinite(anchor.y)
    && anchor.x >= 0 && anchor.x < atlas.cell && anchor.y >= 0 && anchor.y < atlas.cell;
  const point = valid ? anchor : atlas.chest;
  const x = (point.x - atlas.cell / 2) * (body.mirror ? -1 : 1) * body.size / atlas.cell;
  const y = (point.y - atlas.foot) * body.size / atlas.cell;
  const cos = Math.cos(body.rotation), sin = Math.sin(body.rotation);
  return {
    x: body.x + x * cos - y * sin,
    y: body.y + x * sin + y * cos,
    layer, fallback: !valid,
  } as const;
}
