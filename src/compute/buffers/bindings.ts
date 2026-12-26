/** Validate the whole binding range before compiling a pipeline or allocating a bind group. */
export function checkedBindings(device: GPUDevice, bindings: readonly GPUBufferBinding[]) {
  for (const { buffer, offset = 0, size } of bindings) {
    if (buffer.mapState && buffer.mapState !== 'unmapped') throw new Error('Mapped compute buffer');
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
  // Capture offsets before async compilation. The caller still owns the buffers.
  return bindings.map(({ buffer, offset = 0, size }, binding) => ({
    binding,
    resource: { buffer, offset, size: size ?? buffer.size - offset },
  }));
}
