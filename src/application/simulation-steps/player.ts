import type { Input, PressIntent } from '../../input';

/** The input owner preserves edges through hit stop, until gameplay calls endFrame(). */
export function playerStep(input: Pick<Input, 'acceptPress'>, update: (seconds: number) => void) {
  return (_tick: number, dt: number, intents: readonly PressIntent[]) => {
    for (const intent of intents) input.acceptPress(intent);
    update(dt);
  };
}
