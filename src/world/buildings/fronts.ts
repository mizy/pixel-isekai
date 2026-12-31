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
  const walls: {tx:number; tz:number; tw:number; th:number}[] = [];
  const towers: {tx:number; tz:number}[] = [];
  if (town === 'full') {
    // 南北门楼下的实体也按三格官道切开，墙画延伸到门柱下，消除透明边缘露出的草地。
    for (const tz of [131,183]) {
      for (const [start,end] of [[128,158],[161,189]]) {
        for (let tx=start; tx<end; tx+=6) walls.push({tx,tz,tw:Math.min(6,end-tx),th:1});
      }
    }
    // 东西侧保留横贯镇子的石板路，角楼与门柱只占墙基。
    for (const tx of [128,188]) {
      for (const [start,end] of [[132,160],[163,183]]) {
        for (let tz=start;tz<end;tz+=5) walls.push({tx,tz,tw:1,th:Math.min(5,end-tz)});
      }
      for (const tz of [131,159,163,183]) towers.push({tx,tz});
    }
  }
  for (const [cell, tx, tz, tiles] of fronts) {
    const gate = cell === 6;
    const start = tx - Math.floor(tiles / 2);
    if (gate) {
      occupy(start, tz - 1, 3, 2);
      occupy(start + 6, tz - 1, 3, 2);
    } else occupy(start, tz - 1, tiles, 2);
  }
  for (const { tx, tz, tw, th } of walls) occupy(tx, tz, tw, th);

  const gates = town === 'full' ? [[6,159,183,9,7.5] as const] : [];
  return { fronts: [...fronts,...gates], walls, towers, footprints };
}
