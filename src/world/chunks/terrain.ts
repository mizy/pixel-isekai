import { H as BASE_H, MAP_TILES, TILE, W as BASE_W } from '../../data';

export const CHUNK_TILES = 16;
export const CHUNK_PX = CHUNK_TILES * TILE;
export const CHUNK_HD = 3;
export const WORLD_CHUNKS = Math.ceil(MAP_TILES / CHUNK_TILES);
export const MAX_CHUNK_CACHE = 12;

export interface TerrainChunkHandle {
  readonly id: string;
  readonly source: HTMLCanvasElement;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface TerrainChunks {
  /** Visible cached chunks in row-major camera order. */
  visible(camX: number, camY: number, width?: number, height?: number): readonly TerrainChunkHandle[];
  readonly cachedChunks: number;
}

export function createTerrainChunks(
  paintChunk: (cx: number, cz: number) => HTMLCanvasElement,
): TerrainChunks {
  const cache = new Map<string, TerrainChunkHandle>();
  const visible = (camX: number, camY: number, W = BASE_W, H = BASE_H): readonly TerrainChunkHandle[] => {
    const cx0 = Math.max(0, Math.floor(camX / CHUNK_PX));
    const cx1 = Math.min(WORLD_CHUNKS - 1, Math.ceil((camX + W) / CHUNK_PX) - 1);
    const cz0 = Math.max(0, Math.floor(camY / CHUNK_PX));
    const cz1 = Math.min(WORLD_CHUNKS - 1, Math.ceil((camY + H) / CHUNK_PX) - 1);
    const handles: TerrainChunkHandle[] = [];
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const id = `terrain:${cx},${cz}`;
        let handle = cache.get(id);
        if (handle) {
          cache.delete(id);
          cache.set(id, handle);
        } else {
          handle = Object.freeze({
            id,
            source: paintChunk(cx, cz),
            x: cx * CHUNK_PX,
            y: cz * CHUNK_PX,
            width: CHUNK_PX,
            height: CHUNK_PX,
          });
          cache.set(id, handle);
          if (cache.size > MAX_CHUNK_CACHE) {
            const oldest = cache.keys().next().value as string | undefined;
            if (oldest !== undefined) cache.delete(oldest);
          }
        }
        handles.push(handle);
      }
    }
    return Object.freeze(handles);
  };
  return {
    visible,
    get cachedChunks() {
      return cache.size;
    },
  };
}
