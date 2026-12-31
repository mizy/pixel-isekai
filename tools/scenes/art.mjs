import { createCanvas, loadImage } from '@napi-rs/canvas';

const prop = (name) => 'env/props/' + name + '.png';
const building = (name) => 'env/buildings/' + name + '.png';
const pub = (name) => 'interiors/moon-deer/' + name + '.webp';
const smith = (name) => 'interiors/morningstar-smithy/smithy_v2_' + name + '.webp';
const town = (name) => 'env/town-life/' + name + '.webp';
const farm = (name) => 'env/farm-road-life/' + name + '.webp';
const group = (use, rows) =>
  Object.fromEntries(rows.map(([type, label, w, h, ...sources]) => [type, { label, use, w, h, sources }]));
const recipes = {
  ...group('terrain', [['ridge', '苍松岩壁', 12, 5]]),
  ...group('house', [
    ['smithy', '铁匠铺', 9, 10, building('smithy'), prop('anvil'), prop('barrel')],
    ['farm', '农户住宅', 9, 8, farm('thatch-cottage'), farm('winnowing-basket'), town('apple-crate')],
    [
      'herbalist',
      '药师住宅',
      9,
      8,
      'env/town-residences/green-herb-home.webp',
      town('herb-trough'),
      town('tiered-planters'),
    ],
    ['tavern', '酒馆', 9, 10, building('tavern'), prop('barrel'), town('bread-barrel')],
    ['guild', '公会', 11, 10, building('guild'), town('guild-sign'), prop('lamp')],
  ]),
  ...group('yard', [
    ['tree', '阔叶树', 4, 5, prop('tree_0')],
    ['well', '水井', 3, 3, prop('well')],
    ['cart', '手推车', 3, 2, prop('handcart')],
    ['flowers', '阶梯花架', 2, 2, town('tiered-planters')],
    ['grain', '晒谷席', 3, 2, farm('woven-grain-mat')],
    ['bench', '长椅', 3, 2, town('reading-bench')],
  ]),
  ...group('both', [
    ['crate', '木箱', 1, 1, prop('crate')],
    ['barrel', '木桶', 1, 1, prop('barrel')],
    ['herbs', '药草槽', 2, 1, town('herb-trough')],
    ['anvil', '铁砧', 2, 2, smith('anvil')],
  ]),
  ...group('room', [
    ['hearth', '锻炉', 3, 3, smith('hearth')],
    ['tools', '工具架', 2, 2, smith('tool_rack')],
    ['bed', '木床', 2, 3],
    ['table', '圆桌', 2, 2, pub('round_table')],
    ['chair', '木椅', 1, 1, pub('chair_front')],
    ['books', '书柜', 2, 2, 'interiors/morningstar-guild/guild_v2_book_archive.webp'],
    ['stove', '汤锅', 2, 2, pub('tavern_soup_cauldron')],
    ['sacks', '粮袋', 2, 2, pub('tavern_ingredient_sacks')],
    ['rack', '储物架', 2, 2, pub('tavern_pantry_shelf')],
    ['counter', '柜台', 4, 2, pub('bar_counter')],
  ]),
};
export const types = Object.keys(recipes);
export function random(seed) {
  let n = seed >>> 0;
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function woodBed(c) {
  c.scale(3, 3);
  for (const [x, y, w, h, color] of [
    [0, 2, 32, 46, '#302231'],
    [2, 0, 28, 45, '#854527'],
    [3, 2, 26, 3, '#dc9551'],
    [4, 7, 24, 32, '#f1ca8d'],
    [7, 8, 18, 6, '#fff0cf'],
    [4, 15, 24, 24, '#365374'],
    [5, 16, 21, 19, '#458290'],
    [6, 16, 20, 2, '#95c6b6'],
    [5, 30, 22, 2, '#e9b853'],
    [2, 38, 28, 6, '#965638'],
    [2, 38, 28, 2, '#e6ad62'],
  ]) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
}
// Adjacent segments share the same edge profile for every seed.
function ridge(c, rand) {
  c.scale(2, 2);
  const colors = ['#28263b', '#40394c', '#574d59', '#71606a', '#927875', '#af9684', '#d8b796'];
  const paint = (x, y, w, h, col) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };
  const fall = rand() * 9 + 5;
  for (let x = 0; x < 288; x++) {
    const t = x / 288,
      edge = Math.sin(Math.PI * t);
    const top = Math.floor(27 - edge * (fall + 6 * Math.sin(t * 11) + 3 * Math.cos(t * 23)));
    const base = 104 + Math.floor(edge * 7 * Math.sin(t * 18));
    paint(x, top, 1, base - top + 5, colors[0]);
    for (let row = 0; row < 5; row++) {
      const y = Math.round(top + ((base - top) * row) / 5);
      const facet = (x + row * 37) % 48;
      const shade = facet < 3 ? 1 : facet < 11 ? 4 : facet < 29 ? 3 : 2;
      const offset = Math.round(3 * Math.sin(x / 12 + row) + 2 * Math.cos(x / 7));
      paint(x, y + offset, 1, 17, colors[shade]);
      paint(x, y + offset, 1, 2, colors[shade + 1]);
      if (rand() < 0.24) paint(x, y + offset + 4, 1, 3, colors[shade - 1]);
    }
    paint(x, top - 2, 1, 5, '#374935');
    paint(x, top - 2, 1, 2, '#829045');
    if (rand() < 0.75) paint(x, base, 1, Math.floor(rand() * 8) + 2, '#596032');
  }
}
export async function makeAsset(type, variant, seed) {
  if (!types.includes(type)) throw Error('未知类型 ' + type);
  const { w, h, use, label, sources } = recipes[type];
  const canvas = createCanvas(w * 48, h * 48),
    c = canvas.getContext('2d');
  const layers = [];
  async function layer(path, x, y, width, height) {
    const img = await loadImage('public/assets/ai/' + path);
    const k = Math.min(width / img.width, height / img.height);
    const box = [x - (img.width * k) / 2, y - img.height * k, img.width * k, img.height * k].map(Math.round);
    layers.push({ path, box });
    c.drawImage(img, ...box);
  }
  if (type === 'ridge') {
    const rand = random(seed + variant * 997);
    ridge(c, rand);
    c.resetTransform();
    for (let i = 0; i < 8; i++) {
      await layer(prop('tree_' + Math.floor(rand() * 3)), 36 + i * 72, 100 + rand() * 34, 70, 85);
      await layer(prop(i % 3 ? 'boulder' : 'bush'), 34 + i * 72, 231 + rand() * 8, 63, 30 + rand() * 20);
    }
  } else if (type === 'bed') woodBed(c);
  else {
    await layer(sources[0], w * 24, h * 48, w * 48, h * 48);
    if (use === 'house') {
      for (const i of [0, 1]) await layer(sources[1 + ((variant + i) % 2)], i ? w * 48 - 46 : 46, h * 48, 88, 78);
      if (variant === 2) await layer(prop('lamp'), w * 48 - 94, h * 48 - 14, 42, 113);
    }
  }
  return {
    record: {
      id: type + '-' + variant,
      type,
      variant,
      label,
      use,
      w,
      h,
      layers,
      ...(use === 'house' ? { door: [{ farm: 5, herbalist: 2 }[type] ?? Math.floor(w / 2), h] } : {}),
    },
    png: canvas.toBuffer('image/png'),
  };
}

// Explicit bottom-centre anchors allow new local art without changing the preset registry.
export async function compose(def) {
  const { type, label, use, w, h, door, layers } = def;
  if (
    !/^[a-z][a-z0-9-]{0,31}$/.test(type) ||
    typeof type !== 'string' ||
    types.includes(type) ||
    typeof label !== 'string' ||
    !label.trim() ||
    !['house', 'yard', 'terrain', 'room', 'both'].includes(use) ||
    ![w, h].every((v) => Number.isInteger(v) && v >= 1 && v <= 16) ||
    !Array.isArray(layers) ||
    !layers.length ||
    layers.length > 32
  )
    throw Error('自定义资产参数错误 ' + type);
  if (use === 'house' ? !Number.isInteger(door) || door < 0 || door >= w : door !== undefined)
    throw Error('门位错误 ' + type);
  const canvas = createCanvas(w * 48, h * 48),
    ctx = canvas.getContext('2d'),
    parts = [];
  for (const layer of layers) {
    const { path, box } = layer;
    if (
      typeof path !== 'string' ||
      !/^(env|interiors)\/[a-z0-9_/-]+\.(png|webp)$/.test(path) ||
      !Array.isArray(box) ||
      box.length !== 4 ||
      !box.every(Number.isInteger)
    )
      throw Error('图层无效 ' + type);
    const [x, y, width, height] = box;
    if (x < 0 || y < 0 || width <= 0 || height <= 0 || x + width > w * 48 || y + height > h * 48)
      throw Error('图层越界 ' + type);
    const source = await loadImage('public/assets/ai/' + path);
    const k = Math.min(width / source.width, height / source.height);
    const dw = Math.max(1, Math.round(source.width * k)),
      dh = Math.max(1, Math.round(source.height * k));
    const dest = [x + Math.floor((width - dw) / 2), y + height - dh, dw, dh];
    ctx.drawImage(source, ...dest);
    parts.push({ path, box: dest });
  }
  return {
    record: {
      type,
      id: type + '-1',
      variant: 1,
      label,
      use,
      w,
      h,
      layers: parts,
      ...(use === 'house' ? { door: [door, h] } : {}),
    },
    png: canvas.toBuffer('image/png'),
  };
}
