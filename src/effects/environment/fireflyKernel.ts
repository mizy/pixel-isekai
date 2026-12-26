import { createComputeKernel } from '../../compute';
import { shader } from '../weather/shaders/fireflies';

export function createFireflyKernel(device: GPUDevice, bindings: readonly GPUBufferBinding[]) {
  return createComputeKernel(device, shader, 'Night fireflies', 64, bindings);
}
