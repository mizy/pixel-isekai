/// <reference types="@webgpu/types" />
import { checkedBindings } from '../buffers/bindings';

// The caller owns the device, queue and bound ranges. Bind once per layout,
// then encode into the frame's existing command encoder before the draw pass.
export async function createComputeKernel(
  device: GPUDevice,
  code: string,
  label: string,
  width: number,
  bindings: readonly GPUBufferBinding[],
) {
  if (
    !Number.isSafeInteger(width) ||
    width <= 0 ||
    width > Math.min(device.limits.maxComputeWorkgroupSizeX, device.limits.maxComputeInvocationsPerWorkgroup)
  )
    throw new RangeError('Invalid workgroup width');
  const entries = checkedBindings(device, bindings);
  const shader = device.createShaderModule({ label, code });
  const pipeline = await device.createComputePipelineAsync({
    label,
    layout: 'auto',
    compute: { module: shader, entryPoint: 'main', constants: { width } },
  });
  const group = device.createBindGroup({
    label,
    layout: pipeline.getBindGroupLayout(0),
    entries,
  });
  function encode(encoder: GPUCommandEncoder, count: number) {
    const groups = Math.ceil(count / width);
    if (!Number.isSafeInteger(count) || count < 0 || groups > device.limits.maxComputeWorkgroupsPerDimension)
      throw new RangeError('Invalid compute count');
    if (count === 0) return;
    const pass = encoder.beginComputePass({ label });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(groups);
    pass.end();
  }
  return Object.freeze({ encode });
}
