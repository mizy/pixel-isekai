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
  capacity: 1 | 3 = 1,
) {
  const storage = GPUBufferUsage.STORAGE;
  const retire: Array<(done: Promise<void>) => void> = [];
  let closed = false;
  let running = 0;
  let drained: (() => void) | undefined;
  function dispose() {
    if (closed) return;
    closed = true;
    const done = running ? new Promise<void>(resolve => { drained = resolve; }) : Promise.resolve();
    for (const release of retire) release(done);
  }
  // Allocate all lease records up front. Materialize device storage only under pressure.
  function ring<T>(create: () => T) {
    type Slot = { busy: boolean; data?: T };
    const slots = Array.from({ length: capacity }, (): Slot => ({ busy: false }));
    let cursor = 0, peak = 0, used = 0, misses = 0;
    return {
      acquire() {
        let idle: Slot | undefined;
        for (let i = 0; i < capacity; i++) {
          const candidate = slots[(cursor + i) % capacity];
          if (candidate.busy) continue;
          idle ??= candidate;
          if (candidate.data) { idle = candidate; break; }
        }
        if (!idle) { misses++; return; }
        const slot = idle;
        const value = slot.data ??= create();
        cursor = (slots.indexOf(slot) + 1) % capacity;
        slot.busy = true;
        peak = Math.max(peak, ++used);
        let released = false;
        return { value, release() {
          if (released) return;
          released = true;
          slot.busy = false;
          used--;
        } };
      },
      stats: () => Object.freeze({ capacity, used, peak, misses }),
    };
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

  const upload = ring(() => ({
    bindings: sizes.map(size => allocate(size, storage | GPUBufferUsage.COPY_DST)),
    previous: sizes.map(() => 0),
  }));
  const temporary = ring(() => ({
    binding: allocate(bytes, storage | GPUBufferUsage.COPY_SRC),
    kernels: new Map<GPUBufferBinding[], Kernel | Promise<Kernel>>(),
  }));
  const readback = ring(() => allocate(bytes, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST));
  function acquire() {
    const input = upload.acquire();
    const output = temporary.acquire();
    const read = readback.acquire();
    if (!input || !output || !read) {
      input?.release();
      output?.release();
      read?.release();
      return;
    }
    const { bindings } = input.value;
    const { kernels, binding } = output.value;
    let kernel = kernels.get(bindings);
    if (!kernel) {
      kernel = compile(device, ...(bindings as Inputs<S, GPUBufferBinding>), binding).then(pipeline => {
        kernels.set(bindings, pipeline);
        return pipeline;
      });
      kernels.set(bindings, kernel);
    }
    return { input, output, read, kernel };
  }
  try {
    const first = acquire()!;
    await first.kernel;
    first.input.release();
    first.output.release();
    first.read.release();
  } catch (error) {
    dispose();
    throw error;
  }
  async function copy(read: GPUBufferBinding, result: Uint32Array) {
    await read.buffer.mapAsync(GPUMapMode.READ, 0, bytes);
    try {
      if (!closed) result.set(new Uint32Array(read.buffer.getMappedRange(0, bytes)));
    } finally {
      read.buffer.unmap();
    }
  }

  type Views = [...Inputs<S, Float32Array<ArrayBuffer>>, Uint32Array];
  async function run(padded: boolean, views: Views) {
    const result = views.pop();
    if (closed || !(result instanceof Uint32Array) || result.byteLength !== bytes ||
        views.length !== sizes.length || !views.every((view, i) => view instanceof Float32Array &&
          view.buffer instanceof ArrayBuffer && view.byteLength > 0 &&
          (padded ? view.byteLength <= sizes[i] : view.byteLength === sizes[i])))
      throw new Error('Invalid or unavailable readback batch');

    let lease;
    try { lease = acquire(); } catch (error) { dispose(); throw error; }
    if (!lease) throw new Error('Invalid or unavailable readback batch');
    const { input, output, read, kernel } = lease;
    running++;
    try {
      const pipeline = 'encode' in kernel ? kernel : await kernel;
      if (closed) return;
      const { queue } = device;
      const encoder = device.createCommandEncoder();
      const { bindings, previous } = input.value;
      try {
        for (let i = 0; i < bindings.length; i++) {
          const { buffer, offset } = bindings[i];
          const data = views[i];
          if (!(data instanceof Float32Array && data.buffer instanceof ArrayBuffer)) throw Error('Invalid upload');
          const used = data.byteLength;
          if (previous[i] > used) encoder.clearBuffer(buffer, offset + used, previous[i] - used);
          previous[i] = used;
          queue.writeBuffer(buffer, offset, data);
        }
        pipeline.encode(encoder);
        encoder.copyBufferToBuffer(output.value.binding.buffer, 0, read.value.buffer, 0, bytes);
        queue.submit([encoder.finish()]);
      } catch (error) {
        await queue.onSubmittedWorkDone();
        throw error;
      }
      // The copy is the last GPU consumer. Only the readback buffer remains
      // pinned while JavaScript waits for mapping and copies the result.
      const submitted = queue.onSubmittedWorkDone().then(() => {
        input.release();
        output.release();
      });
      const signals = await Promise.allSettled([submitted, copy(read.value, result)]);
      for (const status of signals) if (status.status === 'rejected') throw status.reason;
    } catch (error) {
      dispose();
      throw error;
    } finally {
      input.release();
      output.release();
      read.release();
      if (!--running) drained?.();
    }
  }
  return Object.freeze({
    run: (...views: Views) => run(false, views),
    runPadded: (...views: Views) => run(true, views),
    usage: () => Object.freeze({ upload: upload.stats(), temporary: temporary.stats(), readback: readback.stats() }),
    dispose,
  });
}
