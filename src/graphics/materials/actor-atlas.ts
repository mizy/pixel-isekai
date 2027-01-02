import type { Texture } from 'pixi.js';
import type { PixiModule } from '../webgpu/pixi';
import type { SceneTextureRef, SceneTextureSource } from '../webgpu/scene';
import { nearest, retireTexture } from './textures';

export const atlasSize = 2048;
export const maxPages = 8;
type Shelf = { x: number; y: number; height: number };
type Page = { shelves: Shelf[]; nextY: number };
export type Cut = { page: number; dx: number; dy: number };

// Repeated UVs and fractional slices inside the same pixel rectangle share a single copy.
export function cutIndex(size: number, limit: number) {
  const pages: Page[] = [];
  let sources = new WeakMap<SceneTextureSource, Map<number, Cut>>();
  let count = 0;
  function place(w: number, h: number) {
    let best: Shelf | undefined;
    let page = -1;
    for (let i = 0; i < pages.length; i++) {
      for (const shelf of pages[i].shelves) {
        if (shelf.x + w <= size && shelf.height >= h && (!best || best.height > shelf.height)) {
          best = shelf;
          page = i;
        }
      }
    }
    if (!best || best.height > h * 1.5) {
      let index = pages.findIndex(p => p.nextY + h <= size);
      if (index < 0 && pages.length < limit) index = pages.push({ shelves: [], nextY: 0 }) - 1;
      if (index >= 0) {
        const p = pages[index];
        page = index;
        best = { x: 0, y: p.nextY, height: h };
        p.shelves.push(best);
        p.nextY += h;
      }
    }
    if (!best) return;
    const x = best.x;
    best.x += w;
    return { page, x, y: best.y };
  }
  function get(ref: SceneTextureRef, copy: (cut: Cut, source: SceneTextureSource, x: number, y: number,
    w: number, h: number) => void) {
    const f = ref.frame;
    if (!f || !(f.width > 0 && f.height > 0)) return;
    const x = Math.floor(f.x), y = Math.floor(f.y);
    const w = Math.ceil(f.x + f.width) - x, h = Math.ceil(f.y + f.height) - y;
    const src = ref.source;
    if (!(x >= 0 && y >= 0 && x < 8192 && y < 8192 && w <= size && h <= size &&
      x + w <= src.width && y + h <= src.height)) return;
    const key = ((x * 8192 + y) * 4096 + w) * 4096 + h;
    let cache = sources.get(src);
    if (!cache) sources.set(src, cache = new Map());
    const existing = cache.get(key);
    if (existing) return existing;
    const cell = place(w, h);
    if (!cell) return;
    const cut = { page: cell.page, dx: cell.x - x, dy: cell.y - y };
    copy(cut, src, x, y, w, h);
    cache.set(key, cut);
    count++;
    return cut;
  }
  return {
    get, get count() { return count; },
    clear() { pages.length = count = 0; sources = new WeakMap(); },
  };
}

export function actorAtlas(pixi: PixiModule) {
  const index = cutIndex(atlasSize, maxPages);
  let refs = new WeakMap<SceneTextureRef, Cut>();
  const pages: { context: CanvasRenderingContext2D; texture: Texture; dirty: boolean }[] = [];
  function copy(cut: Cut, src: SceneTextureSource, x: number, y: number, w: number, h: number) {
    if (!pages[cut.page]) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = atlasSize;
      const context = canvas.getContext('2d');
      if (!context) throw Error('Unable to allocate actor atlas');
      pages.push({ context, texture: nearest(pixi.Texture.from(canvas, true)), dirty: false });
    }
    const page = pages[cut.page];
    page.context.drawImage(src, x, y, w, h, x + cut.dx, y + cut.dy, w, h);
    page.dirty = true;
  }
  return {
    get(ref: SceneTextureRef) {
      const known = refs.get(ref);
      if (known) return known;
      const cut = index.get(ref, copy);
      if (cut) refs.set(ref, cut);
      return cut;
    },
    get count() { return index.count; },
    get pageCount() { return pages.length; },
    source: (i: number) => pages[i]?.texture.source ?? pixi.Texture.EMPTY.source,
    upload() {
      for (const page of pages) if (page.dirty) {
        page.texture.source.update();
        page.dirty = false;
      }
    },
    clear() {
      index.clear();
      refs = new WeakMap();
      for (const page of pages) retireTexture(page.texture);
      pages.length = 0;
    },
  };
}
