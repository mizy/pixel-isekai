import type { Building } from '../../data';
import { NS, T } from '../generation/tiles';

// 出生点可清理的格子。水域、虚空、边界和建筑始终受保护。
export function* clearanceTiles(
  tx: number,
  tz: number,
  radius: number,
  solid: Readonly<Uint8Array>,
  getG: (x: number, z: number) => number,
  buildings: readonly Readonly<Building>[],
) {
  for (let z = Math.floor(tz - radius); z <= Math.ceil(tz + radius); z++) {
    for (let x = Math.floor(tx - radius); x <= Math.ceil(tx + radius); x++) {
      if (x < 4 || z < 4 || x >= NS - 4 || z >= NS - 4) continue;
      if (Math.hypot(x - tx, z - tz) > radius || solid[z * NS + x] !== 1) continue;
      const g = getG(x, z);
      if (g === T.WATER || g === T.WATER_DEEP || g === T.VOID_A || g === T.VOID_B || g === T.VOID_EDGE)
        continue;
      if (buildings.some((b) => x >= b.tx && x < b.tx + b.tw && z >= b.tz && z < b.tz + b.th)) continue;
      yield { x, z };
    }
  }
}
