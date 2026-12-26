import { createGpuArena } from '../../memory';

type Inputs<S extends readonly number[], T> = { [I in keyof S]: T };
type Kernel = { encode(encoder: GPUCommandEncoder): void };

// The kernel factory receives ordered input bindings followed by one output.
// Only the factory sees bindings. The reusable batch accepts CPU views.
export async function createReadbackBatch<const S extends readonly number[]>(
  device: GPUDevice,
  sizes: S,
  bytes: number,
  compile: (
    device: GPUDevice,
    ...bindings: [...Inputs<S, GPUBufferBinding>, GPUBufferBinding]
  ) => Promise<Kernel>,
) {
  const storage = GPUBufferUsage.STORAGE;
  const retire: Array<(done: Promise<void>) => void> = [];
  let closed = false;
  let pending: Promise<void> | undefined;

  function dispose() {
    if (closed) return;
    closed = true;
    const done = pending?.catch(() => {}) ?? Promise.resolve();
    for (const release of retire) release(done);
  }
  function allocate(size: number, usage: number) {
    if (
      !Number.isSafeInteger(size) ||
      size <= 0 ||
      size % 4 ||
      size > device.limits.maxBufferSize ||
      size > device.limits.maxStorageBufferBindingSize
    ) throw new RangeError('Invalid readback batch size');
    const buffer = device.createBuffer({ size, usage });
    const arena = createGpuArena(buffer, device.limits.minStorageBufferOffsetAlignment);
    const slice = arena.acquire(size);
    if (!slice) {
      arena.dispose();
      throw new RangeError('Unavailable readback range');
    }
    retire.push((done) => {
      arena.dispose();
      void slice.release(done);
    });
    return { buffer, offset: slice.offset, size };
  }

  try {
    const inputs = sizes.map((size) => allocate(size, storage | GPUBufferUsage.COPY_DST));
    const output = allocate(bytes, storage | GPUBufferUsage.COPY_SRC);
    const read = allocate(bytes, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST);
    const kernel = await compile(device, ...(inputs as Inputs<S, GPUBufferBinding>), output);

    async function copy(result: Uint32Array) {
      await read.buffer.mapAsync(GPUMapMode.READ, read.offset, bytes);
      try {
        if (!closed) result.set(new Uint32Array(read.buffer.getMappedRange(read.offset, bytes)));
      } finally {
        read.buffer.unmap();
      }
    }

    // WebGPU initializes new buffers to zero. Clear retired suffixes before
    // dispatch, preserving the fixed storage binding stride without uploading padding.
    const previous = inputs.map(() => 0);
    async function execute(values: readonly Float32Array<ArrayBuffer>[], result: Uint32Array) {
      const { queue } = device;
      try {
        const encoder = device.createCommandEncoder();
        for (let i = 0; i < inputs.length; i++) {
          const { buffer, offset } = inputs[i];
          const used = values[i].byteLength;
          if (previous[i] > used) encoder.clearBuffer(buffer, offset + used, previous[i] - used);
          previous[i] = used;
          queue.writeBuffer(buffer, offset, values[i]);
        }
        kernel.encode(encoder);
        encoder.copyBufferToBuffer(output.buffer, output.offset, read.buffer, read.offset, bytes);
        queue.submit([encoder.finish()]);
      } catch (error) {
        // Even a partially encoded batch can have outstanding writes.
        await queue.onSubmittedWorkDone();
        throw error;
      }
      // Queue completion can precede the JS mapping callback. Never fail fast
      // while the other consumer still owns the staging range.
      const results = await Promise.allSettled([queue.onSubmittedWorkDone(), copy(result)]);
      for (const status of results) if (status.status === 'rejected') throw status.reason;
    }

    function validInputs(views: readonly ArrayBufferView[], padded: boolean): views is Float32Array<ArrayBuffer>[] {
      return views.length === inputs.length && inputs.every(({ size }, i) => {
        const view = views[i];
        return view instanceof Float32Array && view.buffer instanceof ArrayBuffer && view.byteLength > 0 &&
          (padded ? view.byteLength <= size : view.byteLength === size);
      });
    }

    type Views = [...Inputs<S, Float32Array<ArrayBuffer>>, Uint32Array];
    async function run(padded: boolean, views: Views) {
      const result = views.pop();
      if (
        closed ||
        pending ||
        !(result instanceof Uint32Array) ||
        result.byteLength !== bytes ||
        !validInputs(views, padded)
      ) throw new Error('Invalid or unavailable readback batch');
      pending = execute(views, result);
      try {
        await pending;
      } catch (error) {
        dispose();
        throw error;
      } finally {
        pending = undefined;
      }
    }
    return Object.freeze({
      run: (...views: Views) => run(false, views),
      runPadded: (...views: Views) => run(true, views),
      dispose,
    });
  } catch (error) {
    dispose();
    throw error;
  }
}
