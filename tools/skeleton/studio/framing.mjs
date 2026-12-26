// Keep one scale across every instant and view. Measure the source pieces before
// painting so a clipped pixel cannot disappear before the 96px bake sees it.
export const origin = Object.freeze({ x: 64, y: 103 });
export const masterSize = 128;

// Transparent padding is significant for pivots but must not shrink the actor.
export function alphaBounds(data, width, height) {
  let left = width,
    top = height,
    right = 0,
    bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[(y * width + x) * 4 + 3]) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
    }
  }
  return right ? { left, top, right, bottom } : null;
}

export function measurePieces() {
  const cache = new WeakMap();
  const scratch = document.createElement('canvas');
  const ctx = scratch.getContext('2d', { willReadFrequently: true });
  return ({ image, x, y, width, height }) => {
    if (!cache.has(image)) cache.set(image, new Map());
    const rects = cache.get(image);
    const key = [x, y, width, height].join(',');
    if (!rects.has(key)) {
      scratch.width = width;
      scratch.height = height;
      ctx.drawImage(image, x, y, width, height, 0, 0, width, height);
      rects.set(key, alphaBounds(ctx.getImageData(0, 0, width, height).data, width, height));
    }
    return rects.get(key);
  };
}

export function frameScale(frames, measure) {
  let scale = 1;
  function include({ x, y }) {
    const dx = Math.abs(x - origin.x),
      dy = y - origin.y;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) throw Error('无效的骨骼位置');
    if (dx > 0) scale = Math.min(scale, (origin.x - 1) / dx);
    if (dy < 0) scale = Math.min(scale, (origin.y - 1) / -dy);
    if (dy > 0) scale = Math.min(scale, (masterSize - 1 - origin.y) / dy);
  }
  for (const frame of frames) {
    for (const node of frame.solved.values()) include(node);
    for (const joint of Object.values(frame.joints)) include(joint);
    for (const piece of frame.pieces) {
      const rect = measure(piece);
      if (!rect) continue;
      const { node, pivotX, pivotY, scaleX, scaleY } = piece;
      const c = Math.cos(node.rotation),
        s = Math.sin(node.rotation);
      for (const u of [rect.left, rect.right]) {
        for (const v of [rect.top, rect.bottom]) {
          const dx = (u - pivotX) * scaleX,
            dy = (v - pivotY) * scaleY;
          include({ x: node.x + c * dx - s * dy, y: node.y + s * dx + c * dy });
        }
      }
    }
  }
  return scale;
}

export function projectPoint({ x, y }, scale) {
  if (scale === 1) return { x, y };
  return { x: origin.x + (x - origin.x) * scale, y: origin.y + (y - origin.y) * scale };
}
