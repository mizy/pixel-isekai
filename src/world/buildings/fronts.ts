export type TownLayout = 'base' | 'streets' | 'full';

export function townFronts(town: TownLayout) {
  const footprints: { tx: number; tz: number; tw: number; th: number }[] = [];
  function occupy(tx: number, tz: number, tw: number, th: number) {
    footprints.push({ tx, tz, tw, th });
  }
  // 清场之后写入店面和北门，门洞保留中间三格。绘制也使用这组坐标。
  const fronts = town !== 'base'
    ? ([
        [0, 142, 153, 5, 7],
        [2, 142, 136, 5, 5],
        [1, 152, 170, 5, 5.6],
        [2, 154, 182, 5, 5.6],
        [3, 168, 159, 5, 4.6],
        [4, 176, 158, 5, 4.4],
        [5, 154, 174, 5, 4.2],
        [6, 159, 131, 9, 7.5],
        [8, 163, 153, 5, 5.3],
        [1, 143, 165, 5, 5.7],
      ] as const)
    : [];
  const walls = town === 'full' ? [137, 143, 149, 164, 170, 176].map((tx) => ({ tx, tz: 131, tw: 6 })) : [];
  for (const [cell, tx, tz, tiles] of fronts) {
    const gate = cell === 6;
    const start = tx - Math.floor(tiles / 2);
    if (gate) {
      occupy(start, tz - 1, 3, 2);
      occupy(start + 6, tz - 1, 3, 2);
    } else occupy(start, tz - 1, tiles, 2);
  }
  for (const { tx, tz, tw } of walls) occupy(tx, tz, tw, 1);

  return { fronts, walls, footprints };
}
