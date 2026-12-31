// Offline adapter. Use the same boot path and production exports as the equipment proofs.
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
export { data, combat, chars, builds, rank, levels } from '../balance/runtime.mjs';
export const world = (await runnerImport(resolve('src/world/index.ts'), { configFile: false })).module;
export const { createCpuArena } = (await runnerImport(resolve('src/memory/index.ts'), { configFile: false }))
  .module;
export const { createResidentSystem, planCompanionGift, createAdventureTrial, createRandomStreams, createFighter, contactFeedback, hammerContact, hurtFeedback } = (
  await runnerImport(resolve('src/application/index.ts'), {
    configFile: false,
  })
).module;
