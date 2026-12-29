import type { Container, Sprite, Texture } from 'pixi.js';
import type { VisibleFrame } from '../extraction/frame';
import { applyColor } from '../lighting/colors';
import { createTextureCache } from '../materials/textures';
import { drawPatch } from '../terrain/patch';
import type { PixiModule } from '../webgpu/pixi';
import type { ScreenSprite, WorldGroundPatch, WorldSprite } from '../webgpu/scene';

export type SceneSpriteLayer = ReturnType<typeof SceneSpriteLayer>;
export function SceneSpriteLayer(
  groundLayer: Container | null,
  depthLayer: Container | null,
  overlayLayer: Container | null,
) {
  const ground = new Map<string, Sprite>();
  const depth = new Map<string, Sprite>();
  const overlay = new Map<string, Sprite>();
  const pools = [ground, depth, overlay];
  const textures = createTextureCache();

  function acquire(
    pixi: PixiModule,
    pool: Map<string, Sprite>,
    layer: Container,
    item: Pick<WorldSprite, 'id' | 'texture'>,
  ): Sprite {
    const texture = textures.resolveTexture(pixi, item.texture);
    let sprite = pool.get(item.id);
    if (!sprite) {
      sprite = new pixi.Sprite(texture);
      layer.addChild(sprite);
      pool.set(item.id, sprite);
    } else {
      sprite.texture = texture;
    }
    return sprite;
  }

  function updateGroundPatch(pixi: PixiModule, patch: WorldGroundPatch): void {
    if (groundLayer) drawPatch(acquire(pixi, ground, groundLayer, patch), patch);
  }

  function place(sprite: Sprite, item: ScreenSprite, anchorX: number, anchorY: number): void {
    sprite.anchor.set(item.anchorX ?? anchorX, item.anchorY ?? anchorY);
    sprite.position.set(item.x, item.y);
    sprite.width = item.width ?? sprite.texture.frame.width;
    sprite.height = item.height ?? sprite.texture.frame.height;
    sprite.rotation = item.rotation ?? 0;
    applyColor(sprite, item);
    sprite.visible = true;
  }

  function updateWorldSprite(pixi: PixiModule, item: WorldSprite): Sprite {
    if (!depthLayer) throw new Error('depth layer not initialised');
    const sprite = acquire(pixi, depth, depthLayer, item);
    place(sprite, item, 0.5, 1);
    if (item.stretch) {
      sprite.width *= item.stretch.width;
      sprite.height *= item.stretch.height;
    }
    sprite.blendMode = item.additive ? "add" : "normal";
    sprite.scale.x = Math.abs(sprite.scale.x) * (item.mirrorX ? -1 : 1);
    return sprite;
  }

  function updateOverlaySprite(pixi: PixiModule, item: ScreenSprite): void {
    if (overlayLayer) place(acquire(pixi, overlay, overlayLayer, item), item, 0, 0);
  }

  function hideAll(): void {
    for (const pool of pools) {
      for (const sprite of pool.values()) sprite.visible = false;
    }
  }

  function trim(): void {
    for (const pool of pools) {
      if (pool.size <= 256) continue;
      for (const [key, sprite] of pool) {
        if (sprite.visible) continue;
        sprite.destroy({ texture: false, textureSource: false });
        pool.delete(key);
      }
    }
    if (textures.cachedBaseTextures <= 256) return;
    const active = new Set<Texture['source']>();
    for (const pool of pools) {
      for (const sprite of pool.values()) if (sprite.visible) active.add(sprite.texture.source);
    }
    textures.trim(active);
  }

  function clear(): void {
    for (const pool of pools) {
      for (const sprite of pool.values()) {
        sprite.parent?.removeChild(sprite);
        sprite.destroy({ texture: false, textureSource: false });
      }
      pool.clear();
    }
  }

  function draw(pixi: PixiModule, frame: VisibleFrame): void {
    hideAll();
    textures.beginFrame(frame.ground, frame.sprites, frame.overlay);
    try {
      for (const patch of frame.ground) updateGroundPatch(pixi, patch);
      let index = 0;
      for (const item of frame.sprites) updateWorldSprite(pixi, item).zIndex = index++;
      depthLayer?.sortChildren();
      for (const item of frame.overlay) updateOverlaySprite(pixi, item);
      trim();
    } finally {
      textures.endFrame();
    }
  }

  return {
    draw,
    clear,
    trim,
    hideAll,
    updateGroundPatch,
    updateWorldSprite,
    updateOverlaySprite,
    resolveTexture: textures.resolveTexture,
    disposeTextures: textures.disposeTextures,
    get cachedBaseTextures() {
      return textures.cachedBaseTextures;
    },
    get cachedFramedTextures() {
      return textures.cachedFramedTextures;
    },
  };
}
