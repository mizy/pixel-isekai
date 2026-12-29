export function layerHarness() {
  const stats = { from: 0, texturesDestroyed: 0, spritesDestroyed: 0 };
  class FakeRectangle {
    constructor(x, y, width, height) {
      Object.assign(this, { x, y, width, height });
    }
  }
  class FakeTexture {
    constructor(opts = {}) {
      this.source = opts.source;
      this.frame = opts.frame ?? {
        x: 0,
        y: 0,
        width: opts.source?.width ?? 16,
        height: opts.source?.height ?? 16,
      };
      this.destroyed = false;
    }
    destroy() {
      this.destroyed = true;
      stats.texturesDestroyed++;
    }
    static from(source) {
      stats.from++;
      return new FakeTexture({ source });
    }
  }
  class FakeSprite {
    constructor(texture) {
      this.texture = texture;
      this.visible = false;
      this.destroyed = false;
      this.parent = null;
      const self = this;
      this.anchor = {
        set(x, y) {
          self.anchorX = x;
          self.anchorY = y;
        },
      };
      this.position = {
        set(x, y) {
          self.x = x;
          self.y = y;
        },
      };
      this.scale = { x: 1, y: 1 };
      this.zIndex = 0;
    }
    destroy() {
      this.destroyed = true;
      stats.spritesDestroyed++;
    }
  }
  const container = () => ({
    children: [],
    addChild(child) {
      child.parent = this;
      this.children.push(child);
    },
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) this.children.splice(i, 1);
      if (child.parent === this) child.parent = null;
    },
  });
  const sourceOf = (name, width = 16, height = 16) => ({
    name,
    width,
    height,
    style: {},
    unloaded: 0,
    unload() {
      this.unloaded++;
    },
  });
  return {
    pixi: { Texture: FakeTexture, Sprite: FakeSprite, Rectangle: FakeRectangle },
    stats,
    container,
    sourceOf,
  };
}

export function item(id, source, over = {}) {
  return {
    id,
    texture: { source },
    x: 10,
    y: 20,
    width: 24,
    height: 32,
    anchorX: 0.5,
    anchorY: 0.5,
    ...over,
  };
}
