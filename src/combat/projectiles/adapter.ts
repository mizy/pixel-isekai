import { createComputeConnection, createScheduler } from '../../compute';
import { createForecast, type ProjectileCompute, type Scheduler } from './forecast';
import { createBatches } from './shaders/batch';

/** Bind only at the device boundary. Injected executors own no browser connection. */
export function createProjectileForecast(
  scheduler: Scheduler = createScheduler(),
  compute?: ProjectileCompute,
  canSubmit?: () => boolean,
) {
  const forecast = createForecast(scheduler, compute, canSubmit);
  const connection = createComputeConnection((device) => {
    forecast.setCompute(createBatches(device));
    return { dispose: () => forecast.setCompute() };
  }, scheduler.deviceLost);
  return Object.freeze({
    begin: forecast.begin,
    end: forecast.end,
    first: forecast.first,
    cancel: forecast.cancel,
    accepted: forecast.accepted,
    statistics: forecast.statistics,
    inFlight: forecast.inFlight,
    usage: forecast.usage,
    connect(device?: GPUDevice) {
      if (compute) return;
      connection.connect(device);
      connection.ensure();
    },
    dispose() {
      try { forecast.dispose(); } finally { connection.dispose(); }
    },
  });
}
