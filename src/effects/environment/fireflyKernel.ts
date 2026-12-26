import { createComputeKernel } from '../../compute';
import { shader } from '../weather/shaders/fireflies';

export function createFireflyKernel(device: GPUDevice, bindings: readonly GPUBufferBinding[]) {
  return createComputeKernel(device, shader, 'Night fireflies', 64, bindings);
}

import { rainShader } from '../weather/shaders/rain';

export async function createWeatherKernel(device: GPUDevice, bindings: readonly GPUBufferBinding[]) {
  const night = await createFireflyKernel(device, bindings);
  const storm = await createComputeKernel(device, rainShader, 'Night tide rain', 64, bindings).catch(() => null);
  return Object.freeze({ encode: night.encode, encodeRain: storm?.encode });
}
