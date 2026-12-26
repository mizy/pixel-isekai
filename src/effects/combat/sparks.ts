import { createComputeKernel, createSparseUpload } from '../../compute';
import { shader } from '../magic/shaders/sparks';

export async function createSparkKernel(device: GPUDevice, bindings: readonly GPUBufferBinding[]) {
  const kernel = await createComputeKernel(device, shader, 'Fire impact simulation', 64, bindings);
  const origins = createSparseUpload(bindings[1], device.queue);
  const row = new Float32Array(4);
  return Object.freeze({
    stageOrigin(slot: number, x: number, y: number, time: number) {
      row[0] = x;
      row[1] = y;
      row[2] = time;
      row[3] = slot;
      origins.stageInput(slot * row.byteLength, row);
    },
    encode(encoder: GPUCommandEncoder, count: number) {
      origins.flush();
      kernel.encode(encoder, count);
    },
  });
}
