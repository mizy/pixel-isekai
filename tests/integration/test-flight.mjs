import { load } from './load.mjs';

const { createFlight } = await load('combat');

export function bindFlight(state) {
  const flight = createFlight();
  flight.append(...state.projectiles);
  Object.defineProperty(state, 'projectiles', { get: flight.read });
  state.flight = flight;
}
