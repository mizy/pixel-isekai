// 输入为世界像素。矩形和图案只在烘焙时写入同一张画布。
export type Paint = (x: number, y: number, w: number, h: number, color: string) => void;

export function stamp(p: Paint, x: number, y: number, palette: readonly string[], rows: string[]) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length;) {
      let end = i + 1;
      while (row[end] === row[i]) end++;
      if (row[i] !== '.') p(x + i, y + j, end - i, 1, palette[Number(row[i])]);
      i = end;
    }
  });
}

export function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// 用逐行色带保持像素轮廓，避免抗锯齿。
export function pool(p: Paint, x: number, y: number, rx: number, ry: number, tint: string) {
  for (let j = -ry; j <= ry; j++) {
    const r = Math.round(rx * Math.sqrt(1 - (j / ry) ** 2));
    p(x - r, y + j, 2 * r + 1, 1, tint);
  }
}

function flagstone(p: Paint, x: number, y: number, w: number, h: number) {
  const n = hash(x, y),bossEdge=x>=384&&(x<416||x>462);
  const face = ['#343951', '#30364f', '#353951', '#393c56', '#33354e'][Math.floor(n * 5)];
  p(x, y, w, h, '#202339');
  p(x, y, w - 1, h - 1, '#282c45');
  p(x, y, w - 2, h - 2, face);
  p(x + 1, y, w - 3, 1, '#474d69');
  p(x, y + 1, 1, h - 4, '#3f4561');
  p(x, y, 1, 1, '#242840');
  p(x + w - 3, y + h - 3, 1, 1, '#282c45');
  if (w < 12 || h < 9) return;
  if (n < 0.09) {
    stamp(p, x + 2, y, bossEdge?['#2c3048','#41465b']:['#24273e','#50536b'], [
      '..00....', '...01...', '...001..', '.00..01.', '0....01.', '......0.', '.......0',
    ]);
  } else if (n > 0.78) {
    p(x + 2, y + 2, Math.floor(w / 3), 1, bossEdge?'#848ab00c':'#848ab021');
    p(x + 2, y + 3, 3, 1, bossEdge?'#848ab00c':'#848ab021');
    p(x + w - 7, y + h - 5, 3, 1, '#17182c44');
  }
}

// 按连续可通行区间铺石，错缝不随碰撞格重新起算。
function pave(p: Paint, left: number, right: number, y: number) {
  for (let x = left; x < right;) {
    let w = x === left && y % 32 === 0 ? 14 : 22 + Math.floor(hash(y, x) * 10);
    if (right - x - w < 10) w = right - x;
    flagstone(p, x, y, w, 16);
    x += w;
  }
}

function wall(p: Paint, x: number, y: number, front: boolean, back: boolean, west: boolean, east: boolean) {
  p(x, y, 16, 16, '#101225');
  if (front) {
    // 两层错缝砌块，下缘石脚和上挑檐。
    for (const [dx, dy, w] of [[0, 5, 8], [8, 5, 8], [0, 10, 16]]) {
      p(x + dx, y + dy, w - 1, 4, '#343653');
      p(x + dx, y + dy, w - 1, 1, '#484b6b');
      p(x + dx, y + dy + 3, w - 1, 1, '#262742');
    }
    p(x, y + 5, 16, 2, '#0a091d85');
    p(x, y + 14, 15, 1, '#545576');
  }
  const h = front ? 4 : 15;
  p(x, y, 15, h, hash(x, y) > 0.5 ? '#292c49' : '#22263f');
  p(x + 1, y, 13, 1, back ? '#8486ab' : '#414766');
  p(x, y + h - 1, 15, 1, front ? '#777b9a' : '#191b33');
  if (west || east) {
    const side = west ? x : x + 11;
    p(side, y, 5, h, '#404463');
    p(side + 1, y, 3, 1, '#717794');
    p(west ? x : x + 15, y + 1, 1, h - 1, '#5e6686');
    p(west ? side + 5 : side - 1, y, 1, h, '#171930');
  }
  if (back) {
    p(x, y + 2, 15, 2, '#4b506f');
    p(x, y + 5, 16, 11, '#07081970');
  }
}

export function masonry(p: Paint, cols: number, rows: number, open: (x: number, z: number) => boolean) {
  p(0, 0, cols * 16, rows * 16, '#080919');
  for (let z = 0; z < rows; z++) {
    let start = 0;
    for (let i = 0; i < cols; i++) {
      const x = i * 16;
      const y = z * 16;
      if (open(i, z)) {
        if (!open(i - 1, z)) start = x;
        if (!open(i + 1, z)) pave(p, start, x + 16, y);
        continue;
      }
      const front = open(i, z + 1);
      const back = open(i, z - 1);
      const west = open(i - 1, z);
      const east = open(i + 1, z);
      if (front || back || west || east || open(i - 1, z - 1) || open(i + 1, z - 1)
        || open(i - 1, z + 1) || open(i + 1, z + 1)) {
        wall(p, x, y, front, back, west, east);
      }
    }
  }
  for (let z = 0; z < rows; z++) {
    for (let i = 0; i < cols; i++) {
      if (!open(i, z)) continue;
      const x = i * 16;
      const y = z * 16;
      for (const [d, shade] of [[10, '#09092024'], [5, '#08091c40'], [2, '#06061a80']] as const) {
        if (!open(i, z - 1)) p(x, y, 16, d, shade);
        if (!open(i - 1, z)) p(x, y, d, 16, shade);
        if (!open(i + 1, z)) p(x + 16 - d, y, d, 16, shade);
        if (!open(i, z + 1)) p(x, y + 16 - d, 16, d, shade);
      }
    }
  }
}
