// 右向火球。双叉尾焰贴着热核，冷色边光只落在迎风面。
const flame = [
  '................',
  '................',
  '.....a..........',
  '..r...o.rrr.....',
  '...ro.royyorc...',
  '....roaywyyaoc..',
  '.r.roaywwwwyac..',
  '..roayywwwwwoc..',
  'roaaywwwwwwyac..',
  '..rroayywwwyoc..',
  '....roaayyyaoc..',
  '..ro..roaaorc...',
  '.r...a.rrrr.....',
  '................',
  '................',
  '................',
] as const;

const palette: Readonly<Record<string, string>> = Object.freeze({
  r: '#ba3841',
  o: '#ff6e35',
  a: '#ff9a4a',
  y: '#ffdb64',
  w: '#fff6d8',
  c: '#7fe7ff',
});

/** 静态火球贴图：只在资源加载时绘制一次，origin-clean 且不做逐帧上传。 */
export function createFireballTexture(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = false;
  flame.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '.') continue;
      ctx.fillStyle = palette[row[x]];
      ctx.fillRect(x, y, 1, 1);
    }
  });
  return canvas;
}
