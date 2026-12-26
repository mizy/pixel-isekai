type Point = Readonly<{x: number; y: number}>;

// Use ground coordinates for terrain, independently of sprite height.
export function clearStrike(a: Point, b: Point, solid: (x:number,y:number)=>boolean) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const steps = Math.ceil(Math.hypot(dx,dy) / 2);
  for (let i = 1; i < steps; i++) {
    if (solid(a.x + dx*i/steps, a.y + dy*i/steps)) return false;
  }
  return true;
}
