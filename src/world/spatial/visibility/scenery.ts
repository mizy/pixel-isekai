import { CHUNK_PX, WORLD_CHUNKS, chunkRange } from '../../chunks/range';

type Bounds = Readonly<{ x0: number; x1: number; y0: number; y1: number }>;

export function indexScenery<T extends Bounds>(jobs: readonly T[]) {
  // 每个对象只加入相交的块。横跨多块的屋顶在同一帧只画一次。
  const buckets = new Map<number, T[]>();
  for (const job of jobs) {
    for (let z = Math.floor(job.y0 / CHUNK_PX); z <= Math.floor((job.y1 + 20) / CHUNK_PX); z++) {
      for (let x = Math.floor((job.x0 - 28) / CHUNK_PX); x <= Math.floor((job.x1 + 28) / CHUNK_PX); x++) {
        const key = z * WORLD_CHUNKS + x;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key)!.push(job);
      }
    }
  }
  function visibleJobs(camX: number, camY: number, W: number, H: number) {
    const visible = new Set<T>();
    const { left, right, top, bottom } = chunkRange(camX, camY, W, H);
    for (let z = top; z <= bottom; z++) {
      for (let x = left; x <= right; x++) {
        for (const j of buckets.get(z * WORLD_CHUNKS + x) ?? []) {
          if (j.x1 + 28 >= camX && j.x0 - 28 < camX + W && j.y1 + 20 >= camY && j.y0 < camY + H)
            visible.add(j);
        }
      }
    }
    return visible;
  }
  return visibleJobs;
}

export function occluded(
  j: Bounds & Readonly<{ y: number; radius?: number; occlude?: number }>,
  actors: readonly Readonly<{ x: number; y: number }>[],
) {
  const center = Math.round((j.x0 + j.x1) / 2),
    radius = j.radius ?? 6;
  const dim = actors.some(
    (a, i) =>
      a.y < j.y &&
      a.y >= j.y0 + (j.occlude ? 12 : 0) &&
      Math.abs(a.x - center) <= (i === 0 ? radius + 4 : (j.occlude ?? radius)),
  );
  return dim;
}
