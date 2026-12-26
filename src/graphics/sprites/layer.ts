import type { Container, Sprite, Texture } from 'pixi.js';
import type { PixiModule } from '../webgpu/pixi';
import type { SceneTextureRef, ScreenSprite, WorldGroundPatch, WorldSprite } from '../webgpu/scene';

interface PooledSprite {
  readonly sprite: Sprite;
}

export interface WorldView {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const CULL_MARGIN = 160;

/**
 * Owns the renderer's pooled scene sprites and texture cache.
 *
 * Input: scene layer containers, per-frame sprite snapshots and a world view.
 * Output: updated Pixi sprites and cache counts for diagnostics.
 * Side effects: creates/destroys sprites and textures, mutates layer children.
 * State ownership: ground/sprite/overlay pools, base/framed texture caches.
 * Allowed dependencies: ./types, ./pixiModule and PixiJS 8.
 */
export type SceneSpriteLayer = ReturnType<typeof SceneSpriteLayer>;
export function SceneSpriteLayer(
  groundLayer: Container | null,
  depthLayer: Container | null,
  overlayLayer: Container | null,
) {
  const self = {
    groundLayer,
    depthLayer,
    overlayLayer,
    groundPool: new Map<string, PooledSprite>(),
    spritePool: new Map<string, PooledSprite>(),
    overlayPool: new Map<string, PooledSprite>(),
    baseTextures: new Map<SceneTextureRef['source'], Texture>(),
    framedTextures: new Map<SceneTextureRef['source'], Map<string, Texture>>(),
    get cachedBaseTextures(): number {
      return this.baseTextures.size;
    },
    get cachedFramedTextures(): number {
      let total = 0;
      for (const frames of this.framedTextures.values()) total += frames.size;
      return total;
    },
    hideAll(): void {
      for (const pooled of this.groundPool.values()) pooled.sprite.visible = false;
      for (const pooled of this.spritePool.values()) pooled.sprite.visible = false;
      for (const pooled of this.overlayPool.values()) pooled.sprite.visible = false;
    },
    updateGroundPatch(pixi: PixiModule, patch: WorldGroundPatch): void {
      if (!this.groundLayer) return;
      let pooled = this.groundPool.get(patch.id);
      let sprite: Sprite;
      if (!pooled) {
        const texture = this.resolveTexture(pixi, patch.texture);
        sprite = new pixi.Sprite(texture);
        sprite.anchor.set(0, 0);
        this.groundLayer.addChild(sprite);
        pooled = { sprite };
        this.groundPool.set(patch.id, pooled);
      } else {
        sprite = pooled.sprite;
      }
      sprite.texture = this.resolveTexture(pixi, patch.texture);
      sprite.position.set(patch.x, patch.y);
      sprite.width = patch.width;
      sprite.height = patch.height;
      sprite.alpha = patch.alpha ?? 1;
      sprite.tint = patch.tint ?? 0xffffff;
      sprite.visible = true;
    },
    updateWorldSprite(pixi: PixiModule, item: WorldSprite): Sprite {
      let pooled = this.spritePool.get(item.id);
      let sprite: Sprite;
      if (!pooled) {
        if (!this.depthLayer) throw new Error('depth layer not initialised');
        sprite = new pixi.Sprite(this.resolveTexture(pixi, item.texture));
        this.depthLayer.addChild(sprite);
        pooled = { sprite };
        this.spritePool.set(item.id, pooled);
      } else {
        sprite = pooled.sprite;
      }
      const texture = this.resolveTexture(pixi, item.texture);
      sprite.texture = texture;
      sprite.anchor.set(item.anchorX ?? 0.5, item.anchorY ?? 1);
      sprite.position.set(item.x, item.y);
      sprite.width = item.width ?? texture.frame.width;
      sprite.height = item.height ?? texture.frame.height;
      sprite.scale.x = Math.abs(sprite.scale.x) * (item.mirrorX ? -1 : 1);
      sprite.rotation = item.rotation ?? 0;
      sprite.alpha = item.alpha ?? 1;
      sprite.tint = item.tint ?? 0xffffff;
      sprite.visible = true;
      return sprite;
    },
    updateOverlaySprite(pixi: PixiModule, item: ScreenSprite): void {
      if (!this.overlayLayer) return;
      let pooled = this.overlayPool.get(item.id);
      let sprite: Sprite;
      if (!pooled) {
        sprite = new pixi.Sprite(this.resolveTexture(pixi, item.texture));
        this.overlayLayer.addChild(sprite);
        pooled = { sprite };
        this.overlayPool.set(item.id, pooled);
      } else {
        sprite = pooled.sprite;
      }
      const texture = this.resolveTexture(pixi, item.texture);
      sprite.texture = texture;
      sprite.anchor.set(item.anchorX ?? 0, item.anchorY ?? 0);
      sprite.position.set(item.x, item.y);
      sprite.width = item.width ?? texture.frame.width;
      sprite.height = item.height ?? texture.frame.height;
      sprite.rotation = item.rotation ?? 0;
      sprite.alpha = item.alpha ?? 1;
      sprite.tint = item.tint ?? 0xffffff;
      sprite.visible = true;
    },
    patchIntersectsView(patch: WorldGroundPatch, view: WorldView): boolean {
      return (
        patch.x + patch.width >= view.left - CULL_MARGIN &&
        patch.x <= view.right + CULL_MARGIN &&
        patch.y + patch.height >= view.top - CULL_MARGIN &&
        patch.y <= view.bottom + CULL_MARGIN
      );
    },
    spriteIntersectsView(sprite: WorldSprite, view: WorldView): boolean {
      return (
        sprite.x + (sprite.width ?? 0) * (1 - (sprite.anchorX ?? 0.5)) >= view.left - CULL_MARGIN &&
        sprite.x - (sprite.width ?? 0) * (sprite.anchorX ?? 0.5) <= view.right + CULL_MARGIN &&
        sprite.y + (sprite.height ?? 0) * (1 - (sprite.anchorY ?? 1)) >= view.top - CULL_MARGIN &&
        sprite.y - (sprite.height ?? 0) * (sprite.anchorY ?? 1) <= view.bottom + CULL_MARGIN
      );
    },
    trim(): void {
      for (const pool of [this.groundPool, this.spritePool, this.overlayPool]) {
        if (pool.size <= 256) continue;
        for (const [key, { sprite }] of pool) {
          if (sprite.visible) continue;
          sprite.destroy({ texture: false, textureSource: false });
          pool.delete(key);
        }
      }
      if (this.baseTextures.size <= 256) return;
      const active = new Set<Texture['source']>();
      for (const pool of [this.groundPool, this.spritePool, this.overlayPool]) {
        for (const { sprite } of pool.values()) if (sprite.visible) active.add(sprite.texture.source);
      }
      for (const [source, texture] of this.baseTextures) {
        if (active.has(texture.source) || this.framedTextures.has(source)) continue;
        texture.source.unload();
        texture.destroy(false);
        this.baseTextures.delete(source);
        if (this.baseTextures.size <= 192) break;
      }
    },
    clear(): void {
      const destroy = (pool: Map<string, PooledSprite>): void => {
        for (const { sprite } of pool.values()) {
          sprite.parent?.removeChild(sprite);
          sprite.destroy({ texture: false, textureSource: false });
        }
        pool.clear();
      };
      destroy(this.groundPool);
      destroy(this.spritePool);
      destroy(this.overlayPool);
    },
    disposeTextures(): void {
      for (const frames of this.framedTextures.values()) {
        for (const texture of frames.values()) {
          try {
            texture.destroy(false);
          } catch {
            // Best-effort cleanup.
          }
        }
      }
      this.framedTextures.clear();
      for (const texture of this.baseTextures.values()) {
        try {
          texture.source.unload();
          texture.destroy(false);
        } catch {
          // Best-effort cleanup.
        }
      }
      this.baseTextures.clear();
    },
    resolveTexture(pixi: PixiModule, ref: SceneTextureRef): Texture {
      let base = this.baseTextures.get(ref.source);
      if (!base) {
        base = pixi.Texture.from(ref.source, true);
        base.source.style.scaleMode = 'nearest';
        this.baseTextures.set(ref.source, base);
      }
      const frame = ref.frame;
      if (!frame) return base;

      let byFrame = this.framedTextures.get(ref.source);
      if (!byFrame) {
        byFrame = new Map();
        this.framedTextures.set(ref.source, byFrame);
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
    },
  };

  return self;
}
