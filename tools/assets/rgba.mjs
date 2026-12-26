export function checkImage(image, width, height) {
  if (
    image?.w !== width ||
    image?.h !== height ||
    !(image.data instanceof Uint8Array) ||
    image.data.length !== width * height * 4
  )
    throw new RangeError('Invalid RGBA layer');
}

// Exact replacement includes transparent pixels, so an old limb cannot show through.
export function replace(target, source, x, y) {
  for (let row = 0; row < source.h; row++) {
    const start = row * source.w * 4;
    target.data.set(source.data.subarray(start, start + source.w * 4), ((y + row) * target.w + x) * 4);
  }
}
