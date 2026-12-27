import { H, W } from '../../data';

type Point = Readonly<{ x: number; y: number }>;

export type CameraQuery = Readonly<{
  cam: Point;
  player: Point;
  shake: Point;
  width: number;
  height: number;
  portrait: boolean;
  screenH: number;
  screenW?: number;
  renderScale: number;
}>;

// 主世界和地牢使用相同的像素对齐与竖屏限位。
export function sceneCamera({ cam, player, shake, width, height, portrait, screenH, screenW = W, renderScale: k }: CameraQuery) {
  const viewW = portrait ? Math.max(240, Math.min(360, (570 * W) / screenH)) : screenW;
  const viewH = portrait ? (viewW * screenH) / W : screenH;
  const zoom = portrait ? (k * W) / viewW : k;
  const axis = (
    base: number,
    player: number,
    span: number,
    original: number,
    bound: number,
    offset: number,
  ) => {
    if (!portrait && span === original) return Math.round((base + offset) * k) / k;
    // 保留跟随镜头的缓动，靠近边界时根据实际视野重新限位。
    const follow = player - original / 2;
    const focus = follow <= 0 || follow >= bound - original ? player : base + original / 2;
    const edge = bound - span;
    const origin = edge < 0 ? edge / 2 : Math.min(edge, Math.max(0, focus - span / 2 + offset));
    return Math.round(origin * zoom) / zoom;
  };
  const viewX = axis(cam.x, player.x, viewW, W, width, shake.x);
  const viewY = axis(cam.y, player.y, viewH, H, height, shake.y);
  return { viewW, viewH, viewX, viewY, zoom } as const;
}
