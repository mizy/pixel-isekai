import type { Filter, Sprite, UniformGroup } from 'pixi.js';
import { SHOCKWAVE_WGSL, shockwaveRadiusFactor } from '../shaders/shockwave';
import type { PixiModule } from '../webgpu/pixi';
import type { ShockwaveHandle, ShockwaveRequest } from '../webgpu/scene';

interface ShockwaveFilterSlot {
  readonly filter: Filter;
  readonly uniforms: UniformGroup;
}

interface ActiveShockwave {
  readonly handleId: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly thickness: number;
  readonly strength: number;
  readonly duration: number;
  readonly slot: ShockwaveFilterSlot;
  startTime: number | null;
  stopped: boolean;
}

/** Camera transform needed to place world-space shockwaves in scene pixels. */
export interface ShockwaveCamera {
  readonly scaleX: number;
  readonly scaleY: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

const SHOCKWAVE_POOL_LIMIT = 8;

/**
 * Owns the renderer's shockwave effect lifecycle.
 *
 * Input: shockwave requests, per-frame camera/time, and the PixiJS module.
 * Output: stop handles and filter assignment to the renderer-owned post sprite.
 * Side effects: allocates/recycles Pixi filters and updates GPU uniforms.
 * State ownership: active waves, filter pool, id counter and frame counter.
 * Allowed dependencies: ./shockwave, ./types, ./pixiModule and PixiJS 8.
 */
export type ShockwaveLifecycle = ReturnType<typeof ShockwaveLifecycle>;
export function ShockwaveLifecycle() {
  const self = {
    activeWaves: [] as ActiveShockwave[],
    pool: [] as ShockwaveFilterSlot[],
    nextWaveId: 1,
    renderedFrames: 0,
    get activeCount(): number {
      return this.activeWaves.length;
    },
    get frames(): number {
      return this.renderedFrames;
    },
    trigger(request: ShockwaveRequest, pixi: PixiModule): ShockwaveHandle {
      const slot = this.acquireSlot(pixi);
      const wave: ActiveShockwave = {
        handleId: this.nextWaveId++,
        x: request.x,
        y: request.y,
        radius: Math.max(1, request.radius ?? 48),
        thickness: Math.max(1, request.thickness ?? 18),
        strength: Math.min(1, Math.max(0, request.strength ?? 0.85)),
        duration: Math.max(0.01, request.duration ?? 0.38),
        slot,
        startTime: null,
        stopped: false,
      };
      this.activeWaves.push(wave);
      return {
        stop: () => {
          if (wave.stopped) return;
          wave.stopped = true;
          this.remove(wave);
        },
      };
    },
    clear(postSprite: Sprite | null): void {
      for (const wave of [...this.activeWaves]) this.remove(wave);
      if (postSprite) postSprite.filters = null;
    },
    update(time: number, camera: ShockwaveCamera, postSprite: Sprite | null): void {
      for (const wave of [...this.activeWaves]) {
        if (wave.stopped) {
          this.remove(wave);
          continue;
        }
        if (wave.startTime === null || time < wave.startTime) {
          wave.startTime = time;
        }
        const elapsed = time - wave.startTime;
        const progress = Math.min(1, Math.max(0, elapsed / wave.duration));
        if (progress >= 1) {
          this.remove(wave);
          continue;
        }

        const centerX = wave.x * camera.scaleX + camera.offsetX;
        const centerY = wave.y * camera.scaleY + camera.offsetY;
        const targetRadius = wave.radius * camera.scaleY * shockwaveRadiusFactor(progress);
        const thickness = wave.thickness * camera.scaleY * (1 - 0.35 * progress);
        const uniforms = wave.slot.uniforms.uniforms as {
          uCenterPx: Float32Array;
          uRadiusPx: number;
          uThicknessPx: number;
          uStrength: number;
          uProgress: number;
        };
        uniforms.uCenterPx[0] = centerX;
        uniforms.uCenterPx[1] = centerY;
        uniforms.uRadiusPx = targetRadius;
        uniforms.uThicknessPx = Math.max(1, thickness);
        uniforms.uStrength = wave.strength;
        uniforms.uProgress = progress;
        wave.slot.uniforms.update();
        wave.slot.filter.enabled = true;
      }

      if (!postSprite) return;
      const filters: Filter[] = [];
      for (const wave of this.activeWaves) filters.push(wave.slot.filter);
      postSprite.filters = filters.length > 0 ? filters : null;
      if (filters.length > 0) this.renderedFrames++;
    },
    destroy(postSprite: Sprite | null): void {
      if (postSprite) postSprite.filters = null;
      this.activeWaves.length = 0;
      for (const slot of this.pool) {
        slot.filter.enabled = false;
        slot.filter.destroy();
      }
      this.pool.length = 0;
    },
    acquireSlot(pixi: PixiModule): ShockwaveFilterSlot {
      const pooled = this.pool.pop();
      if (pooled) {
        pooled.filter.enabled = true;
        return pooled;
      }
      const uniforms = new pixi.UniformGroup({
        uCenterPx: { value: new Float32Array([0, 0]), type: 'vec2<f32>' },
        uRadiusPx: { value: 0, type: 'f32' },
        uThicknessPx: { value: 0, type: 'f32' },
        uStrength: { value: 1, type: 'f32' },
        uProgress: { value: 0, type: 'f32' },
      });
      const filter = pixi.Filter.from({
        gpu: {
          name: 'pixel-shockwave-filter',
          vertex: { source: SHOCKWAVE_WGSL, entryPoint: 'mainVertex' },
          fragment: { source: SHOCKWAVE_WGSL, entryPoint: 'mainFragment' },
        },
        resources: { shockwaveUniforms: uniforms },
      });
      return { filter, uniforms };
    },
    remove(wave: ActiveShockwave): void {
      const index = this.activeWaves.indexOf(wave);
      if (index >= 0) this.activeWaves.splice(index, 1);
      wave.slot.filter.enabled = false;
      if (this.pool.length < SHOCKWAVE_POOL_LIMIT) {
        this.pool.push(wave.slot);
      } else {
        wave.slot.filter.destroy();
      }
    },
  };

  return self;
}
