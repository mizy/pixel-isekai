// Browser benchmark. Times include queue completion, never presented as shader-only timestamps.
export async function benchmarkResident() {
  const { createFireflyKernel } = await import('/src/effects/index.ts');
  const { createComputeKernel } = await import('/src/compute/index.ts');
  const { createGpuArena } = await import('/src/memory/index.ts');
  const adapter = await navigator.gpu.requestAdapter();
  const device = await adapter.requestDevice();
  const rows = [];
  const p95 = (values) => values.sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
  const steps = 24,
    warmup = 4;
  const stateCode = `
    override width:u32;
    @group(0) @binding(0) var<storage,read_write> timers:array<f32>;
    @compute @workgroup_size(width) fn main(@builtin(global_invocation_id) id:vec3u) {
      let i=id.x;
      if (i<arrayLength(&timers)) { timers[i]=max(0.,timers[i]-0.015625); }
    }`;
  try {
    for (const kind of ['particles', 'timers'])
      for (const count of [44, 4097, 100003]) {
        device.pushErrorScope('validation');
        const particles = kind === 'particles';
        const bytes = count * (particles ? 32 : 4);
        const storage = device.createBuffer({
          size: bytes,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
        });
        const arena = createGpuArena(storage, device.limits.minStorageBufferOffsetAlignment);
        const region = arena.acquire(bytes);
        if (!region) throw Error('Failed to allocate resident column');
        const uniforms = particles
          ? device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
          : null;
        const read = device.createBuffer({
          size: bytes,
          usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
        });
        try {
          const kernel = particles
            ? await createFireflyKernel(device, [{ buffer: uniforms }, region])
            : await createComputeKernel(device, stateCode, 'timer benchmark', 64, [region]);
          const params = new Float32Array(12);
          params.set([480, 270, 0, 1, 1, 1, 0, 0]);
          new Uint32Array(params.buffer)[8] = count;
          const reference = new Float32Array(bytes / 4);
          if (!particles) {
            for (let i = 0; i < count; i++) reference[i] = (i % 100) / 64;
            device.queue.writeBuffer(storage, 0, reference);
          }
          function cpu(time) {
            for (let i = 0; i < count; i++) {
              if (!particles) {
                reference[i] = Math.max(0, reference[i] - 1 / 64);
                continue;
              }
              const phase = time * (0.3 + (i % 5) * 0.09),
                base = i * 8;
              reference[base] = Math.round((Math.sin(i * 17.3 + phase) * 0.5 + 0.5) * 480);
              reference[base + 1] = Math.round((Math.cos(i * 9.7 + phase * 0.8) * 0.5 + 0.5) * 270);
              reference[base + 2] = reference[base + 3] = i % 4 ? 1 : 2;
              reference[base + 4] = (i % 3 ? 150 : 255) / 255;
              reference[base + 5] = (i % 3 ? 245 : 240) / 255;
              reference[base + 6] = (i % 3 ? 215 : 160) / 255;
              reference[base + 7] =
                Math.round((0.3 + 0.45 * Math.abs(Math.sin(time * 2 + i * 1.7))) * 100) / 100;
            }
          }
          const host = [],
            gpu = [];
          for (let step = 0; step < steps + warmup; step++) {
            params[2] = step / 60;
            const start = performance.now();
            cpu(params[2]);
            const submit = performance.now();
            if (uniforms) device.queue.writeBuffer(uniforms, 0, params);
            const encoder = device.createCommandEncoder();
            kernel.encode(encoder, count);
            device.queue.submit([encoder.finish()]);
            await device.queue.onSubmittedWorkDone();
            if (step >= warmup) {
              host.push(submit - start);
              gpu.push(performance.now() - submit);
            }
          }
          // A single correctness read outside all timing windows.
          const copy = device.createCommandEncoder();
          copy.copyBufferToBuffer(storage, 0, read, 0, bytes);
          device.queue.submit([copy.finish()]);
          await read.mapAsync(GPUMapMode.READ);
          const actual = new Float32Array(read.getMappedRange());
          for (let i = 0; i < actual.length; i++) {
            if (!Number.isFinite(actual[i])) throw Error('Non-finite ' + kind);
            // Large synthetic seeds amplify trigonometric f32 rounding. Check exact live range
            // with one-pixel rounding tolerance, and all sizes for dimensions and palette.
            const col = i % 8;
            if (particles && i >= 44 * 8 && (col < 2 || col === 7)) continue;
            const tolerance = particles ? (col < 2 ? 1 : col === 7 ? 0.011 : 0.00001) : 0;
            if (Math.abs(reference[i] - actual[i]) > tolerance) throw Error(kind + ' mismatch at ' + i);
          }
          read.unmap();
          await region.release(device.queue.onSubmittedWorkDone());
          const next = arena.acquire(bytes);
          if (!next) throw Error('Resident page not reclaimed');
          await next.release(Promise.resolve());
          const error = await device.popErrorScope();
          if (error) throw Error(error.message);
          rows.push({
            kind,
            count,
            samples: steps,
            cpuP95ms: p95(host),
            queueP95ms: p95(gpu),
            initialUpload: particles ? 0 : bytes,
            uploadPerStep: particles ? 48 : 0,
            readbackPerStep: 0,
            dispatchesPerStep: 1,
            residentBytes: bytes + (particles ? 48 : 0),
            validationReadback: bytes,
          });
        } finally {
          uniforms?.destroy();
          read.destroy();
          arena.dispose();
        }
      }
    return { adapter: adapter.info?.architecture, agent: navigator.userAgent, dpr: devicePixelRatio, rows };
  } finally {
    device.destroy();
  }
}
