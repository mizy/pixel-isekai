import { MAP_TILES, TILE } from '../../data';

export const CHUNK_TILES = 16;
export const CHUNK_PX = CHUNK_TILES * TILE;
export const CHUNK_HD = 3;
export const WORLD_CHUNKS = Math.ceil(MAP_TILES / CHUNK_TILES);

// 视口右侧和下侧为开区间。景物可能伸出世界边界，只有地表需要裁剪。
export function chunkRange(x: number, y: number, width: number, height: number) {
  return {
    left: Math.floor(x / CHUNK_PX),
    right: Math.ceil((x + width) / CHUNK_PX) - 1,
    top: Math.floor(y / CHUNK_PX),
    bottom: Math.ceil((y + height) / CHUNK_PX) - 1,
  };
}
