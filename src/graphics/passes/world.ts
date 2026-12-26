import type { Application, Container, RenderTexture, Sprite, WebGPURenderer } from 'pixi.js';
import type { VisibleFrame } from '../extraction/frame';
import { projectLights, type ProjectedLights } from '../lighting/project';
import { createLighting } from '../postprocessing/lighting';
import { sceneBackground } from '../lighting/colors';
import { nearest, retireTexture } from '../materials/textures';
import { compileGraph, type RenderPass } from '../graph/compile';
import type { FireflyFrame } from '../particles/fireflies';
import { createTargetPool } from '../targets/pool';
import type { PixiModule } from '../webgpu/pixi';
import type { SceneInput } from '../webgpu/scene';

interface Particles {
  active?(at: number): boolean;
  render(scene: SceneInput, targets?: readonly GPUTexture[]): void;
  readonly drawFireflies: (frame: FireflyFrame) => boolean;
}

export interface OverlayDraw {
  (frame: FireflyFrame): boolean;
  readonly hasLighting?: (time: number) => boolean;
}

interface Frame {
  readonly lights?: ProjectedLights;
  readonly scene: SceneInput;
  readonly particles: Particles | null;
  submittedBattle: boolean;
  readonly drawBattle?: (scene: SceneInput) => boolean;
}

interface Night {
  readonly frame: FireflyFrame;
  readonly draw: Particles['drawFireflies'];
  submitted: boolean;
}

const DEFAULT_BACKGROUND = sceneBackground('world');

export function createWorldPasses(
  pixi: PixiModule, app: Application, world: Container, post: Sprite,
  width: number, height: number,
) {
  const format = pixi.TextureSource.defaultOptions.format ?? 'bgra8unorm';
  const pool = createTargetPool<RenderTexture>(
    (spec) => {
      const target = pixi.RenderTexture.create({
        width: spec.width, height: spec.height, format,
        resolution: 1, antialias: false, dynamic: true,
      });
      if (spec.usage === 'render-sampled') return nearest(target);
      target.source.style.scaleMode = 'linear';
      return target;
    },
    retireTexture,
  );

  const sparks: RenderPass<Frame, RenderTexture> = {
    name: 'sparks', reads: ['composite'], writes: 'sparkScreen',
    draw: ({ particles, scene }) => particles?.render(scene),
  };
  const battle: RenderPass<Frame, RenderTexture> = {
    name: 'battle particles', reads: ['sparkScreen'], writes: 'worldScreen',
    draw(frame) {
      frame.submittedBattle = frame.drawBattle?.(frame.scene) ?? false;
    },
  };
  const direct = compileGraph<Frame, RenderTexture>([
    sparks, battle,
    {
      name: 'world + overlay', reads: [], writes: 'composite',
      draw({ scene }) {
        post.visible = false;
        if (world.parent !== app.stage) app.stage.addChildAt(world, 0);
        app.renderer.render({
          container: app.stage, clear: true, clearColor: scene.background ?? DEFAULT_BACKGROUND,
        });
      },
    },
  ], 'worldScreen');

  let lighting: ReturnType<typeof createLighting> | undefined;
  function effects() { return lighting ??= createLighting(pixi, app); }

  function filteredPlan(lit: boolean, bloom: boolean) {
    const target = (scale: number) => ({
      width: Math.ceil(width / scale), height: Math.ceil(height / scale), format, usage: 'light-linear',
    });
    const attachment = (target: RenderTexture) =>
      (app.renderer as WebGPURenderer).texture.getGpuSource(target.source);
    const blurPass = (
      input: string, writes: string, operation: 'reduce' | 'horizontal' | 'vertical',
    ): RenderPass<Frame, RenderTexture> => ({
      name: operation, reads: operation === 'reduce' ? ['lit sparks', input] : [input], writes, temporary: target(4),
      draw(_, texture) { effects().bloom[operation].draw(texture(input), texture(writes)); },
    });
    return compileGraph<Frame, RenderTexture>([
      battle,
      ...(lit ? [] : [sparks]),
      {
        // Ordered attachment loads only. Neither texture is bound for sampling in this pass.
        name: 'sparks', reads: lit ? ['color', 'field'] : ['color'], writes: 'lit sparks',
        draw({ particles, scene }, texture) {
          if (!lit || !particles) return;
          const targets = particles.active?.(scene.time)
            ? [attachment(texture('color')), attachment(texture('field'))] : undefined;
          particles.render(scene, targets);
        },
      },
      {
        name: 'light map', reads: [], writes: 'field', temporary: target(2),
        draw({ lights }, texture) { effects().map(lights!, texture('field')); },
      },
      blurPass('field', 'emission', 'reduce'),
      blurPass('emission', 'horizontal', 'horizontal'),
      blurPass('horizontal', 'glow', 'vertical'),
      {
        name: 'light + shockwaves + bloom + overlay', writes: lit ? 'sparkScreen' : 'composite',
        reads: bloom ? ['lit sparks', 'color', 'field', 'glow'] :
          lit ? ['lit sparks', 'color', 'field'] : ['lit sparks', 'color'],
        draw(_, texture) {
          post.texture = texture('color');
          post.visible = true;
          try {
            if (lit) effects().present(post, texture('field'), bloom ? texture('glow') : undefined);
            else app.render();
          } finally {
            post.texture = pixi.Texture.EMPTY;
          }
        },
      },
      {
        name: 'world', reads: [], writes: 'color',
        temporary: { width, height, format, usage: 'render-sampled' },
        draw({ scene }, texture) {
          if (world.parent === app.stage) app.stage.removeChild(world);
          app.renderer.render({
            container: world, target: texture('color'), clear: true,
            clearColor: scene.background ?? DEFAULT_BACKGROUND,
          });
        },
      },
    ], 'worldScreen');
  }

  // HUD supplies its transform after the synchronous world submission. Import
  // that screen version without replaying the passes that produced it.
  const night = compileGraph<Night, RenderTexture>([{
    name: 'fireflies', reads: ['worldScreen'], writes: 'nightScreen',
    draw(request) { request.submitted = request.draw(request.frame); },
  }], 'nightScreen', ['worldScreen']);

  function plans() {
    return {
      wave: filteredPlan(false, false),
      lit: filteredPlan(true, false),
      bloom: filteredPlan(true, true),
    };
  }
  let filtered = plans();
  let drawFireflies: OverlayDraw | undefined;
  let disposed = false;
  let generation = 0;
  function invalidate() {
    generation++;
    drawFireflies = undefined;
  }
  return {
    render(scene: VisibleFrame, particles: Particles | null, waves: boolean, drawBattle?: Frame['drawBattle']) {
      if (disposed) return false;
      invalidate();
      const emission = scene.refraction !== false && particles?.active?.(scene.time);
      const lights = (scene.lighting || emission) ? projectLights(scene, width, height) : undefined;
      const lit = !!lights && (!!lights.visible.length || !!emission);
      const plan = lit ? (lights.bloom || emission ? filtered.bloom : filtered.lit) : waves ? filtered.wave : direct;
      const request = { scene, particles, lights, drawBattle, submittedBattle: false };
      plan.run(request, pool);
      if (!particles && !lit) return request.submittedBattle;
      const current = generation;
      const time = scene.time;
      const draw = particles?.drawFireflies ?? (() => false);
      const submit = (frame: FireflyFrame) => {
        if (current !== generation) return false;
        const request = { frame, draw, submitted: false };
        night.run(request, pool);
        return request.submitted;
      };
      drawFireflies = lit ? Object.assign(submit, {
        hasLighting: (at: number) => current === generation && at === time,
      }) : submit;
      return request.submittedBattle;
    },
    get hasTarget() { return pool.size > 0; },
    get drawFireflies() { return drawFireflies; },
    resize(nextWidth: number, nextHeight: number) {
      if (disposed) return;
      invalidate();
      pool.reset();
      width = nextWidth;
      height = nextHeight;
      filtered = plans();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      invalidate();
      lighting?.destroy();
      lighting = undefined;
      pool.dispose();
    },
  };
}
