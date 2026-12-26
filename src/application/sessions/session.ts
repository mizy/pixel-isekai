import { createProjectileForecast, type ProjectileCompute } from '../../combat';
import { createIntentQueue } from '../player-intents/queue';
import { prepareWorld } from '../../world';
import { createScheduler } from '../../compute';
import { createCpuArena } from '../../memory';
import { createRandomStreams } from '../random-streams/random';
import { createSettlements } from '../settlements/settle';
import { createClock } from '../clocks/clock';

export function createSession<Intent>(seed: number, bytes: number, compute?: ProjectileCompute) {
  const clock = createClock();
  const settlement = createSettlements();
  const streams = createRandomStreams(seed);
  const arena = createCpuArena(bytes);
  const scheduler = createScheduler();
  const region = prepareWorld();
  const forecast = createProjectileForecast(scheduler, compute);
  const intents = createIntentQueue<Intent>();
  const deferred = new Set<() => void>();
  let stable = false;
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
        intents.consume(tick, dt, step);
      });
    } finally {
      running = false;
    }
    function step(tick: number, dt: number, commands: readonly Intent[]) {
      scheduler.advance(tick);
      try {
        simulate(tick, dt, commands);
        stable = true;
        for (const flush of deferred) {
          if (disposed) break;
          flush();
        }
      } finally {
        stable = false;
        deferred.clear();
      }
    }
  }
  function pause(value: boolean) {
    if (disposed) return;
    paused = value;
    clock.pause(value);
    if (value) intents.clear();
  }
  function dispose() {
    if (disposed) return;
    pause(true);
    disposed = true;
    deferred.clear();
    try {
      forecast.dispose();
      region.dispose();
      scheduler.dispose();
    } finally {
      arena.reset();
    }
  }
  return Object.freeze({
    streams,
    arena,
    scheduler,
    region,
    forecast,
    advance,
    droppedSteps: clock.droppedSteps,
    pause,
    dispose,
    enqueue(input: Intent) {
      if (!paused && !disposed) intents.push(input);
    },
    commit(changes: Parameters<typeof settlement.commit>[0]) {
      if (disposed || paused) return false;
      return settlement.commit(changes);
    },
    deferUntilStable(flush: () => void) {
      if (disposed || settlement.active() || !running || stable) return false;
      deferred.add(flush);
      return true;
    },
    snapshot<T>(collect: () => T) {
      if (disposed || settlement.active() || (running && !stable)) return undefined;
      return collect();
    },
  });
}
