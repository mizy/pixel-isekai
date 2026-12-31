import { part as p } from './components.mjs';
export function prefabs() {
  const out = [];
  const add = (id, label, use, w, h, parts, extra = {}) => out.push({ id, label, use, w, h, parts, ...extra });
  function house(id, label, w, h, x, front, roof, rh, back = [], extra = [], upper) {
    const y = h - 4,
      top = y - (upper === 'upper' ? 2.88 : upper ? 1.88 : 0);
    const joints = back.map((v) => {
      const [sx, sy, sw, sh] = v.box;
      const center = sx + sw / 2;
      const l = Math.min(center, x + 4),
        r = Math.max(center, x + 4);
      return p('stone', l, h - Math.min(3.45, sh * 0.77), r - l, Math.min(3.45, sh * 0.77) - 0.19);
    });
    add(
      id,
      label,
      'house',
      w,
      h,
      [
        ...joints,
        ...back,
        p(front, x + 0.5, y, 7, 4),
        ...(upper ? [p(upper, x + 0.5, top, 7, upper === 'upper' ? 3 : 2)] : []),
        p(roof, x, top - rh + 0.36, 8, rh, ['tile', 'jade', 'thatch'].includes(roof)),
        ...extra,
      ],
      { door: [Math.floor(x + 4), h] },
    );
  }
  house(
    'cottage',
    '麦田农舍',
    9,
    8,
    0.5,
    'plaster-front',
    'thatch',
    4,
    [],
    [p('wheat', 0.05, 6.31, 1.8, 1.64), p('harvest', 7, 6.6, 1.64, 1.4)],
  );
  house(
    'forge',
    '山脚铁匠铺',
    13,
    9,
    4.5,
    'stone-front',
    'smoke-roof',
    5,
    [p('porch', 0, 5, 5, 4)],
    [
      p('iron-sign', 10.75, 4.95, 2, 1.9, true),
      p('anvil', 1.61, 7.4, 1.6, 1.6),
      p('barrel', 4.62, 7.6, 1.23, 1.4),
    ],
  );
  house(
    'lodge',
    '双窗旅店',
    9,
    11,
    0.5,
    'plaster-front',
    'inn-roof',
    4,
    [],
    [p('pubsign', 6.94, 6.6, 2, 2, true)],
    'upper',
  );
  house(
    'chapel',
    '晨光礼拜堂',
    13,
    11,
    4.5,
    'stone-front',
    'church-roof',
    5,
    [p('tower', 1, 0, 4.2, 11)],
    [p('flag', 0.5, 6.6, 1.56, 2.3)],
  );
  house(
    'storehouse',
    '谷物仓库',
    13,
    9,
    0.5,
    'wood-front',
    'tile',
    3,
    [p('bay', 8, 4, 4.8, 5)],
    [p('barrel', 7.6, 7.5, 1.4, 1.5)],
    'loft',
  );
  house(
    'watch',
    '双塔卫所',
    15,
    10,
    3.5,
    'stone-front',
    'jade',
    4,
    [p('tower', 0.1, 0, 4, 10), p('tower', 10.9, 0, 4, 10)],
    [p('flag', 1.48, 6.57, 1.28, 2.12), p('flag', 12.23, 6.57, 1.28, 2.12)],
  );
  house(
    'villa',
    '商人宅邸',
    17,
    12,
    4.5,
    'plaster-front',
    'smoke-roof',
    5,
    [p('bay', 0.4, 6.3, 4.8, 5.7), p('bay', 11.8, 6.3, 4.8, 5.7)],
    [p('flowers', 0.38, 10.42, 2, 1.58), p('flowers', 14.62, 10.42, 2, 1.58)],
    'upper',
  );
  house(
    'mill',
    '木工坊',
    11,
    9,
    2.5,
    'wood-front',
    'gable',
    5,
    [p('bay', 0.02, 4, 4, 5)],
    [p('light', 9.58, 5.1, 0.8, 1.7)],
  );
  house(
    'herb-shop',
    '药师花房',
    13,
    10,
    0.5,
    'plaster-front',
    'jade',
    3,
    [p('bay', 7.64, 4, 5, 6)],
    [p('flowers', 8, 8.4, 2.4, 1.6), p('flowers', 10.4, 8.3, 2.2, 1.7)],
    'upper',
  );
  house(
    'hall',
    '镇议事厅',
    13,
    12,
    4.5,
    'stone-front',
    'inn-roof',
    4,
    [p('tower', 0.25, 0, 4.8, 12)],
    [p('flag', 4.39, 6, 1.32, 2.24), p('flag', 11.29, 6, 1.32, 2.24)],
    'loft',
  );
  add('alpine', '积雪主峰', 'terrain', 14, 10, [
    p('snow', 1, 0, 12, 9),
    p('spur', 0, 4, 7, 6),
    p('pinewall', 6, 4, 8, 6),
    p('foothill', 4, 8, 5, 2),
  ]);
  add(
    'ravine',
    '双崖峡谷',
    'terrain',
    15,
    9,
    [p('spur', 0, 0, 6, 7), p('edge', 9, 1, 6, 7), p('bluff', 0, 4, 6, 5), p('roots', 9, 4, 6, 5)],
    { passage: [6, 9] },
  );
  add('terrace', '两级悬崖', 'terrain', 14, 8, [
    p('mesa', 1, 0, 7, 6, true),
    p('edge', 7, 0, 6, 6),
    p('bluff', 0, 3.5, 7.5, 4.5),
    p('inside', 6.5, 3.5, 7.5, 4.5, true),
  ]);
  add('grotto', '山麓洞穴', 'terrain', 12, 9, [
    p('summit', 1, 0, 10, 8),
    p('bluff', 0, 4, 6, 5),
    p('bluff', 6, 4, 6, 5),
    p('cave', 2.55, 3.2, 6.9, 5.8),
    p('rocks', 0.16, 7.2, 3.55, 1.8),
  ]);
  const range = [p('saddle', 2, 0, 15, 7), p('snow', 12, 0, 10, 8), p('saddle', 16, 1, 10, 6)];

  for (let i = 0; i < 5; i++)
    range.push(p(['spur', 'edge', 'pinewall', 'spur', 'roots'][i], i * 5, [0.7, 2.3, 3, 1.4, 2.2][i], 8, 5.8));
  for (let i = 0; i < 5; i++) range.push(p(['bluff', 'roots', 'pinewall', 'bluff', 'edge'][i], i * 5.5, 5, 6, 5));
  add('range', '连续山脉', 'terrain', 28, 10, range);
  add('cascade', '溪流源头', 'terrain', 13, 9, [
    p('pinewall', 0, 0, 7, 7),
    p('pinewall', 6, 0, 7, 7),
    p('water-edge', 0, 6, 7, 3),
    p('water-edge', 6, 6, 7, 3),
    p('falls', 3, 1, 7, 8),
    p('foam', 4.2, 8, 4.7, 1),
  ]);
  add('stone-arch', '天然石桥', 'terrain', 11, 6, [p('arch', 0, 0, 11, 6)], { passage: [4, 7] });
  add('orchard', '林间花圃', 'yard', 9, 7, [p('grove', 3, 0, 6, 6), p('grove', 0, 1, 6, 6)]);
  add('garden', '篱笆菜地', 'yard', 10, 5, [
    p('fence', 0, 0, 5, 2),
    p('fence', 5, 0, 5, 2),
    p('plot', 0, 2, 5, 3),
    p('plot', 5, 2, 5, 3),
    p('harvest', 8.4, 3.7, 1.6, 1.3),
  ]);
  add('kitchen', '厨房与餐桌', 'room', 8, 6, [
    p('shelf', 0, 0, 2.7, 3),
    p('range-oven', 5.53, 0, 2.47, 2.85, true),
    p('meal', 1.6, 2, 5, 4),
  ]);
  add(
    'winter',
    '雪顶山屋',
    'house',
    9,
    8,
    [
      p('wood-front', 1, 4, 7, 4),
      p('tile', 0.5, 0.2, 8, 4.1, true),
      p('cap', 0.44, 3.65, 8.1, 1.15, true),
      p('light', 5.72, 4.65, 0.7, 1.4),
    ],
    { door: [4, 8] },
  );
  add(
    'workshop',
    '修缮中的作坊',
    'house',
    11,
    8,
    [
      p('wood-front', 1, 4, 7, 4),
      p('thatch', 0.5, 0.3, 8, 4, true),
      p('moss', 0.45, 3.7, 3, 1.15, true),
      p('patch', 1.7, 5, 1.45, 1.26, true),
      p('cellar', 7.56, 6.1, 3.4, 1.9),
    ],
    { door: [4, 8] },
  );
  add('alcove', '卧房隔间', 'room', 5, 4, [
    p('emerald', 0, 0, 5, 2.6, true),
    p('wardrobe', 0.08, 0.4, 2.15, 2.6, true),
    p('quilt', 2.58, 0.83, 2.23, 3.15),
    p('divider', 0, 1.9, 2.55, 2.1),
  ]);
  return out;
}
