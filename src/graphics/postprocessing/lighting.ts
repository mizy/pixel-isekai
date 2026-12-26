import type { Application, RenderTexture, Sprite } from 'pixi.js';
import type { ProjectedLights } from '../lighting/project';
import { blur, composite, downsample, lightMap } from '../shaders/lighting';
import type { PixiModule } from '../webgpu/pixi';

function program(name: string, source: string) {
  return {
    name: 'pixel-' + name,
    vertex: { source, entryPoint: 'vert' },
    fragment: { source, entryPoint: 'frag' },
  };
}

function lightBatch(pixi: PixiModule) {
  const geometry = new pixi.MeshGeometry({});
  for (const name of ['aLight', 'aGrid', 'aMask']) geometry.addAttribute(name, {
    buffer: new pixi.Buffer({
      data: new Float32Array(16), usage: pixi.BufferUsage.VERTEX | pixi.BufferUsage.COPY_DST,
    }),
    format: 'float32x4', stride: 16, offset: 0,
  });
  const colors = geometry.getBuffer('aLight');
  const grids = geometry.getBuffer('aGrid'), masks = geometry.getBuffer('aMask');
  const zero = [0, 0, 0, 0];
  const shader = pixi.Shader.from({ gpu: program('world-light-map', lightMap), resources: {} });
  const mesh = new pixi.Mesh({ geometry, shader });
  mesh.blendMode = 'add';
  const layer = new pixi.Container();
  layer.addChild(mesh);
  let capacity = 0;
  function update({ visible }: ProjectedLights) {
    if (visible.length > capacity) {
      capacity = Math.max(visible.length, capacity * 2);
      geometry.positions = new Float32Array(capacity * 8);
      geometry.uvs = new Float32Array(capacity * 8);
      geometry.indices = new Uint32Array(capacity * 6);
      for (const buffer of [colors, grids, masks]) buffer.data = new Float32Array(capacity * 16);
      for (let i = 0; i < capacity; i++) {
        const first = 4 * i;
        geometry.uvs.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8);
        geometry.indices.set([first, first+1, first+2, first, first+2, first+3], i * 6);
      }
      geometry.getBuffer('aUV').update();
      geometry.indexBuffer.update();
    }
    geometry.indexCount = visible.length * 6;
    let changed = false;
    visible.forEach(({ x, y, rx, ry, gain, color, emission, occlusion }, i) => {
      geometry.positions.set([x-rx, y-ry, x+rx, y-ry, x+rx, y+ry, x-rx, y+ry], i * 8);
      const rgba = [((color >> 16) & 255) * gain, ((color >> 8) & 255) * gain,
        (color & 255) * gain, Number(emission)];
      const grid = occlusion?.grid ?? zero, mask = occlusion?.mask ?? zero;
      const base = i * 16;
      for (let j = 0; j < 4; j++) {
        if (grids.data[base + j] !== Math.fround(grid[j]) || masks.data[base + j] !== mask[j]) changed = true;
      }
      for (let j = base; j < base + 16; j += 4) {
        colors.data.set(rgba, j);
        if (changed) { grids.data.set(grid, j); masks.data.set(mask, j); }
      }
    });
    geometry.getBuffer('aPosition').update();
    colors.update();
    if (changed) { grids.update(); masks.update(); }
    return layer;
  }
  return {
    update,
    destroy() {
      layer.destroy({ children: true });
      geometry.destroy(true);
      shader.destroy();
    },
  };
}

function bloomPasses(pixi: PixiModule, app: Application) {
  const empty = pixi.Texture.EMPTY.source;
  const geometry = new pixi.MeshGeometry({});
  function quad(name: string, source: string) {
    const shader = pixi.Shader.from({
      gpu: program(name, source), resources: { field: empty, linearSampler: empty.style },
    });
    const mesh = new pixi.Mesh({ geometry, shader });
    const layer = new pixi.Container();
    layer.addChild(mesh);
    return {
      draw(input: RenderTexture, target: RenderTexture) {
        shader.resources.field = input.source;
        shader.resources.linearSampler = input.source.style;
        try {
          app.renderer.render({ container: layer, target, clear: true, clearColor: [0, 0, 0, 0] });
        } finally {
          shader.resources.field = empty;
          shader.resources.linearSampler = empty.style;
        }
      },
      destroy() { layer.destroy({ children: true }); shader.destroy(); },
    };
  }
  const reduce = quad('emission-downsample', downsample);
  const horizontal = quad('bloom-horizontal', blur('x'));
  const vertical = quad('bloom-vertical', blur('y'));
  const mix = pixi.Filter.from({
    gpu: program('bloom-composite', composite(true)),
    resources: { field: empty, linearSampler: empty.style },
  });
  return {
    reduce, horizontal, vertical, mix,
    destroy() {
      reduce.destroy();
      horizontal.destroy();
      vertical.destroy();
      geometry.destroy(true);
      mix.destroy();
    },
  };
}

export function createLighting(pixi: PixiModule, app: Application) {
  const empty = pixi.Texture.EMPTY.source;
  const batch = lightBatch(pixi);
  const ambient = new pixi.UniformGroup({
    shade: { value: new Float32Array([12 / 255, 19 / 255, 65 / 255, 0]), type: 'vec4<f32>' },
  });
  const lit = pixi.Filter.from({
    gpu: program('world-light-composite', composite(false)),
    resources: { field: empty, linearSampler: empty.style, ambient },
  });
  let bloom: ReturnType<typeof bloomPasses> | undefined;
  return {
    get bloom() { return bloom ??= bloomPasses(pixi, app); },
    map(lights: ProjectedLights, target: RenderTexture) {
      ambient.uniforms.shade[3] = lights.night * 0.42;
      ambient.update();
      app.renderer.render({
        container: batch.update(lights), target, clear: true, clearColor: [0, 0, 0, 0],
      });
    },
    present(post: Sprite, field: RenderTexture, glow?: RenderTexture) {
      const waves = post.filters ? [...post.filters] : [];
      const mix = glow && bloom?.mix;
      lit.resources.field = field.source;
      lit.resources.linearSampler = field.source.style;
      if (mix && glow) {
        mix.resources.field = glow.source;
        mix.resources.linearSampler = glow.source.style;
      }
      try {
        post.filters = mix ? [lit, ...waves, mix] : [lit, ...waves];
        app.render();
      } finally {
        post.filters = waves.length ? waves : null;
        lit.resources.field = empty;
        lit.resources.linearSampler = empty.style;
        if (mix) {
          mix.resources.field = empty;
          mix.resources.linearSampler = empty.style;
        }
      }
    },
    destroy() {
      batch.destroy();
      lit.destroy();
      ambient.buffer?.destroy();
      bloom?.destroy();
    },
  };
}
