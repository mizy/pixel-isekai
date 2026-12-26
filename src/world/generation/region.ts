import type { Assets, EnvAssets } from '../../assets';
import { districts } from './districts';
import { landscape } from './landscape';
import { settlement } from './settlement';
import { spawns } from './spawns';
import { terrain } from './terrain';
import { World } from './tiles';
import { townScenery } from './townScenery';
export { drawPoiSprite } from './discoveries';
export { drawShadow, T, type DepthLayer, type World } from './tiles';
export function createWorld(
  tileset: HTMLImageElement,
  env: EnvAssets | null = null,
  art?: Pick<Assets, 'decor' | 'lanes' | 'guild' | 'paving'>,
): World {
  return terrain(districts(townScenery(spawns(settlement(landscape({ tileset, env, art }))))));
}
