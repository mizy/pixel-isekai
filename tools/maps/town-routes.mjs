import { routeSegments } from './route-segments.mjs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const { TILE, townRoutes } = (
  await runnerImport(fileURLToPath(new URL('../../src/data/index.ts', import.meta.url)), { configFile: false })
).module;
const { createWorldQuery } = (
  await runnerImport(fileURLToPath(new URL('../../src/world/index.ts', import.meta.url)), { configFile: false })
).module;

// Candidate routes use the same tile coordinates as data.townRoutes. Reports use world pixels.
export function checkTownRoutes(routes = townRoutes) {
  const segments = [];
  for (const layout of ['base', 'streets', 'full']) {
    const world = createWorldQuery(layout);
    segments.push(...routeSegments(world, routes, TILE, layout));
  }
  return segments;
}
