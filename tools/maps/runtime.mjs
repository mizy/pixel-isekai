import { runnerImport } from 'vite';
import { fileURLToPath } from 'node:url';
export const {
  createEntitySimulation,
  compileDistrict,
  createWorldSpace,
  createSpaceStream,
  terrainMask,
  connectedTiles,
} = (
  await runnerImport(fileURLToPath(new URL('../../src/world/index.ts', import.meta.url)), { configFile: false })
).module;
