// Run inside the same browser as the production WebGPU check. Timing includes
// queue completion, and is not a shader-only timestamp or a throughput target.
export async function benchmarkCandidates() {
  const { createCandidateKernel, candidateLayout } = await import('/src/combat/index.ts');
  const { contactTime } = await import('/src/world/index.ts');
  const adapter = await navigator.gpu.requestAdapter();
  const timestamps = adapter.features.has('timestamp-query');
  const device = await adapter.requestDevice({ requiredFeatures: timestamps ? ['timestamp-query'] : [] });
  const reports = [];
  try {
    for (const [count, targets] of [
      [65, 67], [1025, 67], [8193, 67],
      [511, 1024], [512, 1024], [513, 1024], [740, 740], [1024, 1024],
    ]) {
      const { columns, words, bytes } = candidateLayout(count, targets);
      const shots = new Float32Array(count * 4);
      const actors = new Float32Array(targets * 4);
      for (let i = 0; i < count; i++)
        shots.set([(i % 170) - 90, i % 331, (i * 13) % 513, (i * 9) % 331], i * 4);
      for (let i = 0; i < targets; i++) actors.set([i * 7, i * 3, 14, 0], i * 4);
      shots.set([-90, 14, 800, 14, 0, 0, 0, 0, 500, 500, -10, -10]);
      const storage = GPUBufferUsage.STORAGE;
      const make = (size, usage) => device.createBuffer({ size, usage });
      const a = make(shots.byteLength, storage | GPUBufferUsage.COPY_DST);
      const b = make(actors.byteLength, storage | GPUBufferUsage.COPY_DST);
      const c = make(bytes, storage | GPUBufferUsage.COPY_SRC);
      const read = make(bytes, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
      device.pushErrorScope('validation');
      try {
        const kernel = await createCandidateKernel(device, { buffer: a }, { buffer: b }, { buffer: c });
        device.queue.writeBuffer(a, 0, shots);
        device.queue.writeBuffer(b, 0, actors);
        const masks = new Uint32Array(words);
        function cpu() {
          masks.fill(0);
          for (let i = 0; i < count; i++) {
            const x = shots[i * 4],
              y = shots[i * 4 + 1],
              u = shots[i * 4 + 2],
              v = shots[i * 4 + 3];
            for (let j = 0; j < targets; j++) {
              const cx = actors[4 * j],
                cy = actors[4 * j + 1],
                r = actors[4 * j + 2] + 1 / 64;
              if (
                cx + r >= Math.min(x, u) &&
                cx - r <= Math.max(x, u) &&
                cy + r >= Math.min(y, v) &&
                cy - r <= Math.max(y, v)
              )
                masks[i * columns + (j >>> 5)] |= 1 << (j % 32);
            }
          }
        }
        async function gpu(hybrid) {
          if (hybrid) device.queue.writeBuffer(a, 0, shots);
          const encoder = device.createCommandEncoder();
          kernel.encode(encoder);
          if (hybrid) encoder.copyBufferToBuffer(c, 0, read, 0, bytes);
          device.queue.submit([encoder.finish()]);
          if (!hybrid) return device.queue.onSubmittedWorkDone();
          await read.mapAsync(GPUMapMode.READ);
          const result = new Uint32Array(read.getMappedRange()).slice();
          read.unmap();
          return result;
        }
        const row = {
          count,
          targets,
          bytesUp: shots.byteLength,
          bytesDown: bytes,
          dispatches: 1,
          allocatedBytes: a.size + b.size + c.size + read.size,
        };
        for (const [name, work] of [
          ['cpu', cpu],
          ['resident', () => gpu(false)],
          ['hybrid', () => gpu(true)],
        ]) {
          await work();
          const samples = [];
          for (let n = 0; n < 24; n++) {
            const t = performance.now();
            await work();
            samples.push(performance.now() - t);
          }
          samples.sort((a, b) => a - b);
          row[name + 'P95ms'] = Number(samples[Math.ceil(samples.length * 0.95) - 1].toFixed(3));
        }
        // Keep timestamp queries out of the existing end-to-end measurements.
        row.computeP95ms = null;
        if (timestamps) {
          const querySet = device.createQuerySet({ type: 'timestamp', count: 2 });
          const range = make(16, GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC);
          const times = make(16, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
          try {
            const samples = [];
            for (let i = 0; i < 25; i++) {
              const encoder = device.createCommandEncoder();
              kernel.encode({
                beginComputePass(options) {
                  return encoder.beginComputePass({ ...options, timestampWrites: {
                    querySet, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1,
                  } });
                },
              });
              encoder.resolveQuerySet(querySet, 0, 2, range, 0);
              encoder.copyBufferToBuffer(range, 0, times, 0, 16);
              device.queue.submit([encoder.finish()]);
              await times.mapAsync(GPUMapMode.READ);
              const [start, end] = new BigUint64Array(times.getMappedRange());
              times.unmap();
              if (end < start) throw Error('invalid GPU timestamps');
              if (i > 0) samples.push(Number(end - start) / 1e6);
            }
            samples.sort((a, b) => a - b);
            row.computeP95ms = samples[Math.ceil(samples.length * 0.95) - 1];
            row.quantizedZeros = samples.filter(value => value === 0).length;
          } finally {
            querySet.destroy();
            range.destroy();
            times.destroy();
          }
        }
        const output = await gpu(true);
        const error = await device.popErrorScope();
        if (error) throw Error(error.message);
        const mismatch = output.findIndex((m, i) => m !== masks[i]);
        if (mismatch !== -1) throw Error('Mask mismatch at ' + mismatch);
        let contacts = 0;
        for (let i = 0; i < count; i++) {
          const start = { x: shots[i * 4], y: shots[i * 4 + 1] },
            end = { x: shots[i * 4 + 2], y: shots[i * 4 + 3] };
          for (let j = 0; j < targets; j++) {
            if (
              contactTime(start, end, { x: actors[4 * j], y: actors[4 * j + 1] }, actors[4 * j + 2]) ===
              Infinity
            )
              continue;
            contacts++;
            if (!(output[i * columns + (j >>> 5)] & (1 << (j % 32)))) throw Error('GPU missed contact');
          }
        }
        reports.push({ ...row, contacts });
      } finally {
        for (const buffer of [a, b, c, read]) buffer.destroy();
      }
    }
    return { adapter: adapter.info.architecture, results: reports };
  } finally {
    device.destroy();
  }
}
