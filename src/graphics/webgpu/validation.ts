const filters: readonly GPUErrorFilter[] = Object.freeze(['internal', 'out-of-memory', 'validation']);

// The device is shared with simulation. Pop every scope in the same JS turn,
// before waiting for any result, so unrelated submissions keep their own errors.
export function validateDraw(device: GPUDevice, draw: () => void): Promise<void> {
  let depth = 0;
  function close() {
    const results: Promise<GPUError | null>[] = [];
    while (depth > 0) {
      depth--;
      try {
        results.push(device.popErrorScope());
      } catch (error) {
        results.push(Promise.reject(error));
      }
    }
    return Promise.all(results);
  }
  try {
    for (const filter of filters) {
      device.pushErrorScope(filter);
      depth++;
    }
    draw();
  } catch (error) {
    // Preserve the synchronous failure even if the device also rejects a pop.
    void close().catch(() => {});
    throw error;
  }
  return close().then(errors => {
    const error = errors.find(value => value !== null);
    if (error) throw new Error(error.message || 'WebGPU draw failed', { cause: error });
  });
}
