import { createComputeConnection, createScheduler } from '../../compute';
import { createForecast, type ProjectileCompute, type Scheduler } from './forecast';
import { createBatch } from './shaders/batch';

/** Bind only at the device boundary. Injected executors own no browser connection. */
export function createProjectileForecast(
  scheduler: Scheduler = createScheduler(),
  compute?: ProjectileCompute,
) {
  const forecast = createForecast(scheduler, compute);
  const connection = createComputeConnection((device) => {
    forecast.setCompute((shots, actors) => createBatch(device, shots, actors));
    return { dispose: () => forecast.setCompute() };
  }, scheduler.deviceLost);
  return Object.freeze({
    begin: forecast.begin,
    end: forecast.end,
    first: forecast.first,
    cancel: forecast.cancel,
    accepted: forecast.accepted,
    inFlight: forecast.inFlight,
    usage: forecast.usage,
    connect(device?: GPUDevice) {
      if (compute) return;
      connection.connect(device);
      connection.ensure();
    },
    dispose() {
      connection.dispose();
      forecast.dispose();
    },
  });
}
