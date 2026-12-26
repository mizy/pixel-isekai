import { createScheduler } from '../../compute';
import { createCpuArena } from '../../memory';
import { createRandomStreams } from '../random-streams/random';
import { createSettlements } from '../settlements/settle';
import { createClock } from '../simulation-steps/clock';

export function createSession<Intent>(seed: number, bytes: number) {
  const clock = createClock();
  const settlement = createSettlements();
  const streams = createRandomStreams(seed);
  const arena = createCpuArena(bytes);
  const scheduler = createScheduler();
  let queued: Intent[] = [],
    consuming: Intent[] = [];
  let paused = false,
    disposed = false,
    running = false;
  function advance(
    seconds: number,
    simulate: (tick: number, dt: number, intents: readonly Intent[]) => void,
  ) {
    if (disposed || running) throw new Error('Invalid session step');
    running = true;
    try {
      clock.advance(seconds, (dt, tick) => {
        const previous = consuming;
        consuming = queued;
        queued = previous;
        try {
          scheduler.advance(tick);
          simulate(tick, dt, consuming);
        } finally {
          consuming.length = 0;
        }
      });
    } finally {
      running = false;
    }
  }
  function pause(value: boolean) {
    if (disposed) return;
    paused = value;
    clock.pause(value);
    if (value) queued.length = 0;
  }
  function dispose() {
    if (disposed) return;
    pause(true);
    disposed = true;
    try {
      scheduler.dispose();
    } finally {
      arena.reset();
    }
  }
  return Object.freeze({
    streams,
    arena,
    scheduler,
    advance,
    pause,
    dispose,
    enqueue(input: Intent) {
      if (!paused && !disposed) queued.push(input);
    },
    commit(changes: Parameters<typeof settlement.commit>[0]) {
      if (disposed || paused) return false;
      return settlement.commit(changes);
    },
    snapshot<T>(collect: () => T) {
      if (disposed || settlement.active() || running) return undefined;
      return collect();
    },
  });
}
