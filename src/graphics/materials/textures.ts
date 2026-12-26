import type { Texture } from 'pixi.js';
import type { PixiModule } from '../webgpu/pixi';
import type { SceneTextureRef, SceneTextureSource } from '../webgpu/scene';

// Convert once per atlas, explicitly, before Pixi performs a hidden conversion on upload.
function prepareSource(source: SceneTextureSource): SceneTextureSource {
  if (typeof HTMLImageElement === 'undefined' || !(source instanceof HTMLImageElement)) return source;
  const canvas = document.createElement('canvas');
  canvas.width = source.naturalWidth || source.width;
  canvas.height = source.naturalHeight || source.height;
  const context = canvas.getContext('2d');
  if (!context) return source;
  context.drawImage(source, 0, 0);
  return canvas;
}

export function nearest<T extends Texture>(texture: T): T {
  texture.source.style.scaleMode = 'nearest';
  return texture;
}

/** Pixi batch bind groups can outlive the texture. Keep the source and sampler intact. */
export function retireTexture(texture: Texture): void {
  texture.source.unload();
  texture.destroy(false);
}

/** One cache per renderer, shared by terrain, depth sprites and overlays. */
export function createTextureCache() {
  const bases = new Map<SceneTextureSource, Texture>();
  const frames = new Map<SceneTextureSource, Map<string, Texture>>();

  // A generated chunk or monster canvas can be replaced without changing the allocation
  // size. Reserve all visible sources before drawing so an earlier sprite cannot steal a
  // texture that a later sprite needs. Atlas views never participate in this pool.
  const visible = new Set<SceneTextureSource>();
  let drawing = false;
  function beginFrame(...layers: ReadonlyArray<readonly { texture: SceneTextureRef }[]>) {
    visible.clear();
    for (const layer of layers) for (const item of layer) visible.add(item.texture.source);
    drawing = true;
  }
  function endFrame() {
    visible.clear();
    drawing = false;
  }
  function reuse(ref: SceneTextureRef) {
    const next = ref.source;
    if (
      !drawing ||
      ref.frame ||
      typeof HTMLCanvasElement === 'undefined' ||
      !(next instanceof HTMLCanvasElement)
    )
      return;
    for (const [prior, texture] of bases) {
      if (
        !(prior instanceof HTMLCanvasElement) ||
        prior.width !== next.width ||
        prior.height !== next.height ||
        visible.has(prior) ||
        frames.has(prior)
      )
        continue;
      bases.delete(prior);
      texture.source.resource = next;
      texture.source.update();
      return texture;
    }
  }

  function resolveTexture(pixi: PixiModule, ref: SceneTextureRef): Texture {
    let base = bases.get(ref.source);
    if (!base) {
      base = reuse(ref) ?? nearest(pixi.Texture.from(prepareSource(ref.source), true));
      bases.set(ref.source, base);
    }
    const frame = ref.frame;
    if (!frame) return base;
    let byFrame = frames.get(ref.source);
    if (!byFrame) {
      byFrame = new Map();
      frames.set(ref.source, byFrame);
    }
    const key = `${frame.x},${frame.y},${frame.width},${frame.height}`;
    let framed = byFrame.get(key);
    if (!framed) {
      framed = new pixi.Texture({
        source: base.source,
        frame: new pixi.Rectangle(frame.x, frame.y, frame.width, frame.height),
      });
      byFrame.set(key, framed);
    }
    return framed;
  }

  function trim(active: ReadonlySet<Texture['source']>): void {
    if (bases.size <= 256) return;
    for (const [source, texture] of bases) {
      if (active.has(texture.source) || frames.has(source)) continue;
      retireTexture(texture);
      bases.delete(source);
      if (bases.size <= 192) break;
    }
  }

  function disposeTextures(): void {
    for (const texture of bases.values()) {
      try {
        retireTexture(texture);
      } catch {
        // Continue cleanup after device loss.
      }
    }
    bases.clear();
    // Each view borrows its base's source, already unloaded once above.
    for (const byFrame of frames.values()) {
      for (const texture of byFrame.values()) {
        try {
          texture.destroy(false);
        } catch {
          // Continue cleanup after device loss.
        }
      }
    }
    frames.clear();
  }

  return {
    beginFrame,
    endFrame,
    resolveTexture,
    trim,
    disposeTextures,
    get cachedBaseTextures() {
      return bases.size;
    },
    get cachedFramedTextures() {
      let total = 0;
      for (const byFrame of frames.values()) total += byFrame.size;
      return total;
    },
  };
}
