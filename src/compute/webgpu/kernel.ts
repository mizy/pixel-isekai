/// <reference types="@webgpu/types" />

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
  const shader = device.createShaderModule({ label, code });
  const pipeline = await device.createComputePipelineAsync({
    label,
    layout: 'auto',
    compute: { module: shader, entryPoint: 'main', constants: { width } },
  });
  for (const { buffer, offset = 0, size } of bindings) {
    const storage = !!(buffer.usage & GPUBufferUsage.STORAGE);
    const uniform = !!(buffer.usage & GPUBufferUsage.UNIFORM);
    if (storage === uniform) throw new Error('Declare either storage or uniform usage');
    const alignment = storage
      ? device.limits.minStorageBufferOffsetAlignment
      : device.limits.minUniformBufferOffsetAlignment;
    const limit = storage
      ? device.limits.maxStorageBufferBindingSize
      : device.limits.maxUniformBufferBindingSize;
    const length = size ?? buffer.size - offset;
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset % alignment ||
      !Number.isSafeInteger(length) ||
      length <= 0 ||
      length % 4 ||
      length > limit ||
      offset + length > buffer.size
    )
      throw new RangeError('Invalid buffer binding range');
  }
  const group = device.createBindGroup({
    label,
    layout: pipeline.getBindGroupLayout(0),
    entries: bindings.map((resource, binding) => ({ binding, resource })),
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
