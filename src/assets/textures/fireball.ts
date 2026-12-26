/** 静态火球贴图：只在资源加载时绘制一次，origin-clean 且不做逐帧上传。 */
export function createFireballTexture(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = false;
  const px = (x: number, y: number, w: number, h: number, color: string): void => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  // 光晕 + 朝右尾焰
  px(3, 4, 10, 8, 'rgba(127,231,255,0.22)');
  px(4, 5, 8, 6, 'rgba(255,141,40,0.32)');
  px(1, 7, 3, 2, '#ff6e35');
  px(2, 6, 3, 4, 'rgba(255,219,100,0.65)');
  px(4, 5, 3, 6, 'rgba(255,110,53,0.75)');
  // 核心（中心约在 8,8）
  px(6, 5, 6, 6, '#ff9a4a');
  px(7, 6, 4, 4, '#ffd27a');
  px(8, 7, 2, 2, '#fff6d8');
  px(10, 7, 1, 2, '#ffdb64');
  px(5, 6, 1, 4, '#ffb066');
  return canvas;
}
