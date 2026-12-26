// Sprite image primitives used by the environment build pipeline.
//
// Public entry:
//   createImageIO({ loadImage, createCanvas })
//
// Inputs are plain RGBA image objects ({ w, h, data }). Outputs are newly
// allocated image objects, with the exception of savePng, which writes one PNG
// file. Canvas/PNG I/O capabilities are injected by the owning CLI module.
import fs from 'node:fs';

export function createImageIO({ createCanvas, loadImage }) {
  async function readImg(file) {
    const img = await loadImage(file);
    const c = createCanvas(img.width, img.height);
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, img.width, img.height).data;
    return { w: img.width, h: img.height, data: new Uint8ClampedArray(d) };
  }

  function savePng(file, sp, scale = 1) {
    const full = createCanvas(sp.w, sp.h);
    const fctx = full.getContext('2d');
    const image = fctx.createImageData(sp.w, sp.h);
    image.data.set(sp.data);
    fctx.putImageData(image, 0, 0);
    if (scale === 1) {
      fs.writeFileSync(file, full.toBuffer('image/png'));
      return;
    }
    const c = createCanvas(sp.w * scale, sp.h * scale);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(full, 0, 0, sp.w, sp.h, 0, 0, sp.w * scale, sp.h * scale);
    fs.writeFileSync(file, c.toBuffer('image/png'));
  }

  function cropImg(img, x0, y0, cw, ch) {
    const out = new Uint8ClampedArray(cw * ch * 4);
    for (let y = 0; y < ch; y++) {
      const si = ((y0 + y) * img.w + x0) * 4;
      out.set(img.data.subarray(si, si + cw * 4), y * cw * 4);
    }
    return { w: cw, h: ch, data: out };
  }

  function sliceCells(img, cols, rows, insetFrac = 0) {
    const cw = img.w / cols, ch = img.h / rows;
    const cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ix = Math.round(cw * insetFrac), iy = Math.round(ch * insetFrac);
        const x0 = Math.ceil(c * cw + ix), y0 = Math.ceil(r * ch + iy);
        const x1 = Math.floor((c + 1) * cw - ix), y1 = Math.floor((r + 1) * ch - iy);
        cells.push(cropImg(img, x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)));
      }
    }
    return cells;
  }

  function bboxOf(img) {
    let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1, count = 0;
    for (let y = 0; y < img.h; y++) {
      for (let x = 0; x < img.w; x++) {
        if (img.data[(y * img.w + x) * 4 + 3] < 128) continue;
        count++;
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (!count) return { x0: 0, y0: 0, x1: -1, y1: -1, w: 0, h: 0, count: 0 };
    return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, count };
  }

  function trimAlpha(img) {
    const b = bboxOf(img);
    if (!b.count) return img;
    return cropImg(img, b.x0, b.y0, b.w, b.h);
  }

  /** 面积均值缩放；alpha 模式 threshold（覆盖不足则透明）/ opaque（忽略透明） */
  function resizeArea(img, dw, dh, alphaMode = 'threshold', coverage = 0.34) {
    const out = new Uint8ClampedArray(dw * dh * 4);
    const sxScale = img.w / dw, syScale = img.h / dh;
    for (let ty = 0; ty < dh; ty++) {
      const sy0 = ty * syScale, sy1 = (ty + 1) * syScale;
      const iy0 = Math.floor(sy0), iy1 = Math.max(iy0 + 1, Math.ceil(sy1));
      for (let tx = 0; tx < dw; tx++) {
        const sx0 = tx * sxScale, sx1 = (tx + 1) * sxScale;
        const ix0 = Math.floor(sx0), ix1 = Math.max(ix0 + 1, Math.ceil(sx1));
        let sr = 0, sg = 0, sb = 0, sa = 0, n = 0, total = 0;
        for (let sy = iy0; sy < iy1 && sy < img.h; sy++) {
          for (let sx = ix0; sx < ix1 && sx < img.w; sx++) {
            const i = (sy * img.w + sx) * 4;
            total++;
            if (alphaMode === 'opaque') {
              sr += img.data[i]; sg += img.data[i + 1]; sb += img.data[i + 2]; n++;
            } else if (img.data[i + 3] >= 128) {
              sr += img.data[i]; sg += img.data[i + 1]; sb += img.data[i + 2]; sa += img.data[i + 3]; n++;
            }
          }
        }
        const di = (ty * dw + tx) * 4;
        if (alphaMode === 'opaque') {
          if (n > 0) {
            out[di] = Math.round(sr / n); out[di + 1] = Math.round(sg / n); out[di + 2] = Math.round(sb / n); out[di + 3] = 255;
          }
        } else if (n > 0 && n / Math.max(1, total) >= coverage) {
          out[di] = Math.round(sr / n); out[di + 1] = Math.round(sg / n); out[di + 2] = Math.round(sb / n);
          out[di + 3] = sa / n >= 128 ? 255 : 0;
        }
      }
    }
    return { w: dw, h: dh, data: out };
  }

  function nearestResize(img, dw, dh) {
    const out = new Uint8ClampedArray(dw * dh * 4);
    for (let y = 0; y < dh; y++) {
      const sy = Math.min(img.h - 1, Math.floor((y * img.h) / dh));
      for (let x = 0; x < dw; x++) {
        const sx = Math.min(img.w - 1, Math.floor((x * img.w) / dw));
        const si = (sy * img.w + sx) * 4, di = (y * dw + x) * 4;
        out[di] = img.data[si]; out[di + 1] = img.data[si + 1]; out[di + 2] = img.data[si + 2]; out[di + 3] = img.data[si + 3];
      }
    }
    return { w: dw, h: dh, data: out };
  }

  return { readImg, savePng, cropImg, sliceCells, bboxOf, trimAlpha, resizeArea, nearestResize };
}
