export type Point = Readonly<{ x: number; y: number }>;
// First contact on the closed segment. Starting inside is a hit at t=0.
export function contactTime(start: Point, end: Point, center: Point, radius: number) {
  const x = start.x - center.x,
    y = start.y - center.y;
  const dx = end.x - start.x,
    dy = end.y - start.y;
  const c = x * x + y * y - radius * radius;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy,
    b = x * dx + y * dy;
  const disc = b * b - a * c;
  if (a === 0 || b >= 0 || disc < 0) return Infinity;
  const t = c / (-b + Math.sqrt(disc));
  return t <= 1 ? t : Infinity;
}
