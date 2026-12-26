import { createReadbackBatch } from '../../../compute';
import { candidateLayout, createCandidateKernel } from './candidates';

export async function createBatch(device: GPUDevice, shots: number, actors: number) {
  const { bytes } = candidateLayout(shots, actors);
  const batch = await createReadbackBatch(device, [16 * shots, 16 * actors], bytes, createCandidateKernel);
  const paths = new Float32Array(4 * shots);
  const circles = new Float32Array(4 * actors);
  const masks = new Uint32Array(bytes / 4);
  return Object.freeze({
    async run(pathAt: (index: number) => number, circleAt: (index: number) => number,
        activeShots = shots, activeActors = actors) {
      for (let i = 0; i < activeShots * 4; i++) paths[i] = pathAt(i);
      for (let i = 0; i < activeActors * 4; i++) circles[i] = circleAt(i);
      await batch.runPadded(paths.subarray(0, activeShots * 4), circles.subarray(0, activeActors * 4), masks);
      return masks;
    },
    dispose: batch.dispose,
  });
}
