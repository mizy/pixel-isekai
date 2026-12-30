import type { ExitFrame } from '../../animation';
import type { SceneSnapshot } from '../../scenes';

// Keep the gallery's public seek query. Its live clock and capture belong
// to the same instance as every other exit, including simultaneous deaths.
export function createPaperExit(sample: (time: number) => ExitFrame | undefined) {
  function read(time: number): SceneSnapshot['paperExit'] {
    const pose = sample(time);
    if (pose?.clip !== 'false_dissolve') return;
    const { x, y, dir, clip, frame, alpha } = pose;
    return Object.freeze({ x, y, dir, clip, frame, alpha });
  }
  return Object.freeze({ read });
}
