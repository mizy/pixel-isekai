import { createGpuArena } from '../../memory';
import type { SceneInput } from '../webgpu/scene';

export type SparkFactory = (
  device: GPUDevice,
  bindings: readonly GPUBufferBinding[],
) => Promise<{
  encode(encoder: GPUCommandEncoder, count: number): void;
}>;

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

export async function createImpacts(device: GPUDevice, context: GPUCanvasContext, factory: SparkFactory) {
  const slots = 32;
  const alignment = device.limits.minStorageBufferOffsetAlignment;
  const bytes = slots * 64 * 16;
  const arena = createGpuArena(
    device.createBuffer({
      label: 'Impact instances',
      size: bytes,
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
    head = used = 0;
    last = -Infinity;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    const done = device.queue.onSubmittedWorkDone();
    inputs.dispose();
    arena.dispose();
    void Promise.allSettled([origins.release(done), instances.release(done)]).then(() => params.destroy());
  }
  try {
    const kernel = await factory(device, [{ buffer: params }, origins, instances]);
    const module = device.createShaderModule({ code: shader, label: 'Impact instancing' });
    const pipeline = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: {
        module,
        entryPoint: 'vert',
        buffers: [
          {
            arrayStride: 16,
            stepMode: 'instance',
            attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }],
          },
        ],
      },
      fragment: {
        module,
        entryPoint: 'frag',
        targets: [{ format: context.getConfiguration()?.format ?? navigator.gpu.getPreferredCanvasFormat() }],
      },
      primitive: { topology: 'triangle-strip' },
    });
    function spawnImpact(x: number, y: number) {
      if (disposed) return;
      spawn[0] = x;
      spawn[1] = y;
      spawn[2] = last = time;
      spawn[3] = head;
      device.queue.writeBuffer(origins.buffer, origins.offset + head * 16, spawn);
      head = (head + 1) % slots;
      used = Math.min(used + 1, slots);
    }
    function render(scene: SceneInput) {
      time = scene.time;
      if (disposed || used === 0) return;
      if (time - last > 0.5) {
        clear();
        return;
      }
      data[0] = scene.camera.x;
      data[1] = scene.camera.y;
      data[2] = scene.viewport.logicalWidth;
      data[3] = scene.viewport.logicalHeight;
      data[4] = time;
      words[5] = used * 64;
      device.queue.writeBuffer(params, 0, data);
      const encoder = device.createCommandEncoder({ label: 'Fire impact frame' });
      kernel.encode(encoder, used * 64);
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: context.getCurrentTexture().createView(),
            loadOp: 'load',
            storeOp: 'store',
          },
        ],
      });
      pass.setPipeline(pipeline);
      pass.setVertexBuffer(0, instances.buffer, instances.offset, instances.size);
      pass.draw(4, used * 64);
      pass.end();
      device.queue.submit([encoder.finish()]);
    }
    return Object.freeze({ spawnImpact, render, clear, dispose });
  } catch (error) {
    dispose();
    throw error;
  }
}
