import type { MapPlan } from './map-plan';
import { createWorkerPool, createDeadlineResult } from '../../compute';
import { generateLandscape, validLandscape } from './landscape';
import type { Assets, EnvAssets } from '../../assets';
import { districts } from './districts';
import { worldLayout, queryLayout, type TownLayout } from './layout';
import { terrain } from './terrain';
import { World } from './tiles';
import { townScenery } from './townScenery';

export { createWorldQuery, type TownLayout, type WorldQuery } from './layout';
export { drawPoiSprite } from './discoveries';
export { wildernessCampPoiArt } from './camp-poi-art';
export { drawShadow, T, type DepthLayer, type World } from './tiles';
function buildWorld(
  prepared: ArrayBuffer | undefined,
  tileset: HTMLImageElement,
  env: EnvAssets | null = null,
  art?: Pick<Assets, 'decor' | 'lanes' | 'guild' | 'paving' | 'roomArt'>,
  town: TownLayout = 'full',
  plan?:MapPlan,
): World {
  return terrain(districts(townScenery(worldLayout(town, prepared,plan), tileset, env, art)));
}

export function createWorld(
  tileset: HTMLImageElement,
  env: EnvAssets | null = null,
  art?: Pick<Assets, 'decor' | 'lanes' | 'guild' | 'paving' | 'roomArt'>,
  town: TownLayout = 'full',
  plan?:MapPlan,
): World {
  return buildWorld(undefined, tileset, env, art, town,plan);
}

/** Begin terrain generation alongside asset loading. Asset readiness is the deadline. */
export function prepareWorld(spawn?: () => Worker) {
  let pending: ReturnType<typeof createWorkerPool> | undefined;
  const terrainResult = createDeadlineResult<{ backend: 'cpu' | 'worker'; buffer: ArrayBuffer }>(() => ({
    backend: 'cpu',
    buffer: generateLandscape(),
  }));
  let closed = false;
  let backend: 'pending' | 'worker' | 'cpu' = 'pending';
  function release() {
    pending?.dispose();
    pending = undefined;
  }
  if (spawn || typeof Worker !== 'undefined') {
    try {
      pending = createWorkerPool(
        spawn ?? (() => new Worker(new URL('./landscape.worker.ts', import.meta.url), { type: 'module' })),
        1,
        0,
      );
      void pending
        .run('landscape', new Uint8Array(0))
        .then(
          (buffer) => {
            if (!closed && validLandscape(buffer)) terrainResult.resolve({ backend: 'worker', buffer });
          },
          () => {},
        )
        .finally(release);
    } catch {
      release();
    }
  }
  function dispose() {
    closed = true;
    terrainResult.cancel();
    release();
  }
  function take() {
    if (closed) throw new Error('World preparation expired');
    try {
      const result = terrainResult.take();
      backend = result.backend;
      return result.buffer;
    } finally {
      dispose();
    }
  }
  function create(...args: Parameters<typeof createWorld>) {
    return buildWorld(take(), ...args);
  }
  function query(town: TownLayout = 'full') {
    return queryLayout(town, take());
  }
  return Object.freeze({ create, query, dispose, backend: () => backend });
}
