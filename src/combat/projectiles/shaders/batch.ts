import { createReadbackBatch } from '../../../compute';
import type { ProjectileCompute } from '../forecast';
import { candidateLayout, createCandidateKernel } from './candidates';

// One device owns one set of GPU rings. Each caller keeps its own CPU masks.
export function createBatches(device: GPUDevice): ProjectileCompute {
  function prepare(shots: number, actors: number) {
    const { bytes } = candidateLayout(shots, actors);
    return createReadbackBatch(device, [16 * shots, 16 * actors], bytes, createCandidateKernel, 3);
  }
  let opened: ReturnType<typeof prepare> | undefined;
  let leases = 0;
  return async (shots, actors) => {
    const batch = await (opened ??= prepare(shots, actors));
    leases++;
    let released = false;
    const paths = new Float32Array(4 * shots);
    const circles = new Float32Array(4 * actors);
    const masks = new Uint32Array(candidateLayout(shots, actors).words);
    return Object.freeze({
      async run(pathAt: (index: number) => number, circleAt: (index: number) => number,
          activeShots = shots, activeActors = actors) {
        if (released) throw Error('Expired candidate batch');
        for (let i = 0; i < activeShots * 4; i++) paths[i] = pathAt(i);
        for (let i = 0; i < activeActors * 4; i++) circles[i] = circleAt(i);
        await batch.runPadded(paths.subarray(0, activeShots * 4), circles.subarray(0, activeActors * 4), masks);
        return masks;
      },
      dispose() {
        if (released) return;
        released = true;
        if (!--leases) batch.dispose();
      },
    });
  };
}
