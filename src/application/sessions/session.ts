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
  let nextStep: Array<() => void> = [];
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
        if (disposed) return;
        const due = nextStep;
        if (due.length) nextStep = [];
        const pending = due.length;
        simulate(tick, dt, commands);
        // The simulation owns the tick counter. Flush only the prior tick's
        // commands, after movement and before the stable save boundary.
        for (let i = 0; i < pending; i++) {
          if (disposed) return;
          due[i]();
        }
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
    nextStep.length = 0;
    deferred.clear();
    const errors: unknown[] = [];
    // Revoke commit authority before calling any external backend.
    for (const release of [scheduler.dispose, region.dispose, forecast.dispose, arena.reset]) {
      try { release(); } catch (error) { errors.push(error); }
    }
    if (errors.length) throw new AggregateError(errors, 'Session cleanup failed');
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
    enqueueNextStep(command: () => void) {
      if (!disposed && !paused) nextStep.push(command);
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
