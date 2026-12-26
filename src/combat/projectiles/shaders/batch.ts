import { createReadbackBatch } from '../../../compute';
import { candidateLayout, createCandidateKernel } from './candidates';

export function createBatch(device: GPUDevice, shots: number, actors: number) {
  const { bytes } = candidateLayout(shots, actors);
  return createReadbackBatch(device, [16 * shots, 16 * actors], bytes, createCandidateKernel);
}
