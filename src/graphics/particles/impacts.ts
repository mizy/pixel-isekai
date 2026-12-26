import { createGpuArena } from '../../memory';
import type { SceneInput } from '../webgpu/scene';
import { createParticleDraw, type ParticleFactory } from './draw';
import { createFireflyDraw, fireflyShader, type FireflyFrame } from './fireflies';

export type SparkFactory = ParticleFactory;

const shader = `
struct Output {@builtin(position) position:vec4f, @location(0) color:vec3f}
@vertex fn vert(@builtin(vertex_index) vertex:u32,@builtin(instance_index) i:u32,
                @location(0) particle:vec4f)->Output {
  let corner=vec2f(f32(vertex&1u),f32(vertex>>1u))*2.-1.;
  return Output(vec4f(particle.xy+corner*particle.zw,0.,1.),
                mix(vec3f(1.,.39,.08),vec3f(1.,.94,.45),fract(f32(i)*.37)));
}
@fragment fn frag(input:Output)->@location(0) vec4f{return vec4f(input.color,1.);}
`;

export async function createImpacts(
  device: GPUDevice,
  context: GPUCanvasContext,
  factory: SparkFactory,
  fireflyFactory?: ParticleFactory,
) {
  const slots = 32;
  const alignment = device.limits.minStorageBufferOffsetAlignment;
  const bytes = slots * 64 * 16;
  const arena = createGpuArena(
    device.createBuffer({
      label: 'World particle instances',
      size: bytes + (fireflyFactory ? 256 * 32 : 0),
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    }),
    alignment,
  );
  // WebGPU validates storage read/write hazards over whole buffers, including disjoint ranges.
  const inputs = createGpuArena(
    device.createBuffer({
      label: 'Impact origins',
      size: slots * 16,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    }),
    alignment,
  );
  const origins = inputs.acquire(slots * 16)!;
  const instances = arena.acquire(bytes)!;
  const nightInstances = fireflyFactory ? arena.acquire(256 * 32) : null;
  let nightParams: GPUBuffer | undefined;
  let drawNight: ReturnType<typeof createFireflyDraw> | undefined;
  let generation = 0;
  const unavailable = () => false;
  let drawFireflies: (frame: FireflyFrame) => boolean = unavailable;
  const params = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const data = new Float32Array(8),
    words = new Uint32Array(data.buffer);
  const spawn = new Float32Array(4);
  let head = 0,
    used = 0,
    last = -Infinity,
    time = 0,
    disposed = false;
  function clear() {
    generation++;
    drawFireflies = unavailable;
    head = used = 0;
    last = -Infinity;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    clear();
    const done = device.queue.onSubmittedWorkDone();
    inputs.dispose();
    arena.dispose();
    drawNight = undefined;
    void Promise.allSettled([origins.release(done), instances.release(done), nightInstances?.release(done)])
      .then(() => {
        params.destroy();
        nightParams?.destroy();
      });
  }
  try {
    const drawSparks = await createParticleDraw(device, context, factory, params, instances, {
      shader,
      additive: true,
      inputs: [origins],
      vertexColumns: 1,
    });
    if (nightInstances && fireflyFactory) {
      try {
        nightParams = device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
        drawNight = createFireflyDraw(
          await createParticleDraw(device, context, fireflyFactory, nightParams, nightInstances, {
            shader: fireflyShader,
            vertexColumns: 2,
            additive: true,
          }),
        );
      } catch {
        // Optional pipeline unavailable. Keep the world and impact effects active.
        nightParams?.destroy();
        nightParams = undefined;
      }
    }
    function beginNightFrame() {
      const current = ++generation;
      if (!drawNight || disposed) return unavailable;
      return (frame: FireflyFrame) => {
        if (current !== generation || frame.time !== time || !drawNight) return false;
        generation++;
        return drawNight(frame);
      };
    }
    function spawnImpact(x: number, y: number, born = time) {
      if (disposed) return;
      if (!Number.isFinite(born)) return;
      last = Math.max(last, born);
      if (drawSparks.stageOrigin) drawSparks.stageOrigin(head, x, y, born);
      else {
        spawn[0] = x;
        spawn[1] = y;
        spawn[2] = born;
        spawn[3] = head;
        device.queue.writeBuffer(origins.buffer, origins.offset + head * 16, spawn);
      }
      head = (head + 1) % slots;
      used = Math.min(used + 1, slots);
    }
    function render(scene: SceneInput, targets?: readonly GPUTexture[]) {
      time = scene.time;
      drawFireflies = beginNightFrame();
      if (disposed || used === 0) return;
      if (time - last > 0.5) {
        head = used = 0;
        return;
      }
      data[0] = scene.camera.x;
      data[1] = scene.camera.y;
      data[2] = scene.viewport.logicalWidth;
      data[3] = scene.viewport.logicalHeight;
      data[4] = time;
      words[5] = used * 64;
      drawSparks(data, used * 64, false, targets);
    }
    return Object.freeze({
      spawnImpact, render, clear, dispose,
      active: (at: number) => !disposed && used > 0 && at - last <= 0.5,
      get drawFireflies() { return drawFireflies; },
    });
  } catch (error) {
    dispose();
    throw error;
  }
}
