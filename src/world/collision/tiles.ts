import { solidQuery } from '../navigation/passability';

// 两个区域都沿用四角和四边中点采样，移动时先解 X，再按更新后的 X 解 Y。
export function tileCollision(solid: Uint8Array, width: number, height: number) {
  return movementCollision(solidQuery(solid, width, height));
}

export function movementCollision(isSolidAt: (x:number,y:number)=>boolean) {
  const circleBlocked = (cx: number, cy: number, r: number): boolean =>
    isSolidAt(cx - r, cy - r) ||
    isSolidAt(cx + r, cy - r) ||
    isSolidAt(cx - r, cy + r) ||
    isSolidAt(cx + r, cy + r) ||
    isSolidAt(cx, cy + r) ||
    isSolidAt(cx, cy - r) ||
    isSolidAt(cx - r, cy) ||
    isSolidAt(cx + r, cy);
  const moveWithCollision = (e: { x: number; y: number }, dx: number, dy: number, r: number): void => {
    if (dx !== 0 && !circleBlocked(e.x + dx, e.y, r)) e.x += dx;
    if (dy !== 0 && !circleBlocked(e.x, e.y + dy, r)) e.y += dy;
  };
  return { isSolidAt, circleBlocked, moveWithCollision };
}
