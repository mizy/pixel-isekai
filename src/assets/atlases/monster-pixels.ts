// Draw in logical pixels relative to the feet. Mirror spans about the anchor,
// including their width, so both paths land on the same integer pixel edges.
export type Ink = (color: string, x: number, y: number, w?: number, h?: number) => void;

export function pixels(ctx: CanvasRenderingContext2D, x: number, y: number, mirror: boolean): Ink {
  return (color, left, top, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(x + (mirror ? -left - w : left), y + top, w, h);
  };
}

// Compile hand-pixelled parts into horizontal spans once, outside the render loop.
export function tile(palette: Readonly<Record<string, string>>, rows: readonly string[]) {
  const runs: [string, number, number, number][] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const start = x;
      const key = row[x++];
      while (row[x] === key) x++;
      if (key !== '.') runs.push([palette[key], start, y, x - start]);
    }
  });
  return (ink: Ink, x: number, y: number, flip = false) => {
    for (const [color, left, top, width] of runs) {
      ink(color, x + (flip ? rows[top].length - left - width : left), y + top, width);
    }
  };
}
