import { createGpuArena } from '../../memory';
import type { SceneInput } from '../webgpu/scene';
import { createInstancePipeline } from './draw';

const label = 'Battle particles';
const capacity = 512;
const stride = 8;
const hex = /^#(?:[\da-f]{3}|[\da-f]{6})$/i;
const shader = `
struct Output { @builtin(position) position: vec4f, @location(0) color: vec4f }
@vertex fn vert(@builtin(vertex_index) vertex: u32,
                @location(0) rect: vec4f, @location(1) color: vec4f) -> Output {
  let corner = vec2f(f32(vertex & 1u), f32(vertex >> 1u));
  return Output(vec4f(rect.xy + corner * rect.zw, 0., 1.), color);
}
@fragment fn frag(input: Output) -> @location(0) vec4f { return input.color; }
`;

export async function createBattleParticles(device: GPUDevice, context: GPUCanvasContext) {
  const pipeline = await createInstancePipeline(device, context, label, {
    shader, vertexColumns: 2,
    blend: {
      color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
      alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
    },
  });
  const data = new Float32Array(capacity * stride);
  const arena = createGpuArena(device.createBuffer({
    label, size: data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  }), device.limits.minStorageBufferOffsetAlignment);
  const instances = arena.acquire(data.byteLength);
  if (!instances) {
    arena.dispose();
    throw new Error('Battle particle allocation failed');
  }
  let disposed = false;
  let count = 0, camX = 0, camY = 0, scaleX = 0, scaleY = 0;

  // Reuse one visitor per renderer. Reject the entire batch before uploading
  // if Canvas needs to handle even one unsupported style or extra particle.
  function append(x: number, y: number, size: number, color: string, opacity: number) {
    if (count < 0) return;
    if (count >= capacity || !hex.test(color) || !Number.isFinite(x + y + size + opacity)
      || opacity < 0 || opacity > 1) {
      count = -1;
      return;
    }
    const i = count++ * stride;
    data[i] = Math.round(x - camX - size / 2) * scaleX - 1;
    data[i + 1] = Math.round(y - camY - size / 2) * scaleY + 1;
    data[i + 2] = size * scaleX;
    data[i + 3] = size * scaleY;
    const rgb = Number.parseInt(color.slice(1), 16);
    const short = color.length === 4;
    const mask = short ? 15 : 255;
    data[i + 4] = (rgb >> (short ? 8 : 16)) / mask;
    data[i + 5] = ((rgb >> (short ? 4 : 8)) & mask) / mask;
    data[i + 6] = (rgb & mask) / mask;
    data[i + 7] = opacity;
  }

  return Object.freeze({
    draw({ battleParticles, camera, viewport }: SceneInput): boolean {
      if (disposed || !battleParticles) return false;
      try {
        count = 0;
        camX = camera.x;
        camY = camera.y;
        scaleX = 2 * (camera.zoom ?? 1) / viewport.logicalWidth;
        scaleY = -2 * (camera.zoom ?? 1) / viewport.logicalHeight;
        battleParticles.visit(append);
        if (count <= 0) return false;
        const encoder = device.createCommandEncoder({ label });
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            { view: context.getCurrentTexture().createView(), loadOp: 'load', storeOp: 'store' },
          ],
        });
        pass.setPipeline(pipeline);
        pass.setVertexBuffer(0, instances.buffer, instances.offset, instances.size);
        pass.draw(4, count);
        pass.end();
        device.queue.writeBuffer(instances.buffer, instances.offset, data, 0, count * stride);
        device.queue.submit([encoder.finish()]);
        return true;
      } catch {
        return false;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      arena.dispose();
      void instances.release(device.queue.onSubmittedWorkDone());
    },
  });
}
