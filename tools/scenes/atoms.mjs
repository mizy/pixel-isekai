// Source rectangles are authored against the immutable 1254 px RGBA masters.
const core = [
  ['tile', '赤陶坡顶', 'roof', '赤陶', 1, 74, 313, 188],
  ['gable', '蓝瓦尖顶', 'peak', '板岩', 322, 24, 297, 261],
  ['thatch', '金草屋顶', 'roof', '茅草', 628, 65, 312, 207],
  ['jade', '青瓦坡顶', 'roof', '釉瓦', 943, 82, 310, 186],
  ['frame', '木构灰泥墙', 'wall', '灰泥', 17, 355, 281, 242],
  ['stone', '砌石墙', 'wall', '石', 332, 355, 280, 242],
  ['plank', '木板墙', 'wall', '木', 640, 355, 289, 242],
  ['chimney', '双管烟囱', 'chimney', '石', 1012, 322, 172, 292],
  ['oak', '拱形橡木门', 'door', '木', 34, 643, 243, 277],
  ['gate', '双开仓门', 'door', '木', 321, 660, 297, 259],
  ['shutters', '灯火百叶窗', 'window', '木', 650, 683, 270, 198],
  ['rose', '玫瑰彩窗', 'round', '玻璃', 982, 658, 229, 242],
  ['face', '草顶岩壁', 'cliff', '花岗岩', 3, 958, 309, 279],
  ['summit', '青松石峰', 'summit', '花岗岩', 316, 948, 306, 292],
  ['cave', '藤蔓洞口', 'cave', '岩石', 626, 955, 314, 271],
  ['rocks', '青苔石块', 'rocks', '岩石', 943, 986, 310, 225],
];
const detail = [
  ['foot', '石砌地基', 'base', '石', 9, 108, 250, 104],
  ['stairs', '正门石阶', 'stairs', '石', 266, 72, 232, 140],
  ['balcony', '花架阳台', 'balcony', '木', 503, 26, 259, 219],
  ['post', '雕花立柱', 'post', '木', 844, 10, 83, 243],
  ['pubsign', '酒馆招牌', 'sign', '铁', 1018, 20, 222, 225],
  ['light', '黄铜灯', 'light', '铜', 70, 258, 121, 248],
  ['flag', '绣金旗帜', 'banner', '布', 277, 262, 199, 240],
  ['dormer', '老虎窗', 'dormer', '木', 505, 270, 240, 233],
  ['spire', '塔楼尖顶', 'peak', '板岩', 770, 257, 218, 249],
  ['lancet', '尖拱窗', 'arched', '玻璃', 1032, 263, 181, 240],
  ['snow', '雪线山峰', 'summit', '花岗岩', 0, 510, 260, 230],
  ['pinewall', '松林台地', 'cliff', '花岗岩', 262, 505, 231, 235],
  ['arch', '天然石桥', 'arch', '岩石', 496, 540, 267, 194],
  ['falls', '瀑布源头', 'falls', '水', 767, 509, 222, 235],
  ['scree', '碎石坡', 'rocks', '岩石', 994, 601, 260, 134],
  ['trunk', '老橡树干', 'trunk', '木', 0, 750, 255, 239],
  ['crown', '橡树冠', 'crown', '叶', 257, 751, 260, 224],
  ['flowers', '蔷薇丛', 'flower', '花', 520, 773, 238, 204],
  ['vines', '垂藤', 'vine', '叶', 769, 748, 216, 268],
  ['tuft', '野草', 'grass', '草', 1014, 811, 222, 161],
  ['bank', '草岸浅滩', 'bank', '河岸', 0, 1036, 256, 182],
  ['slabs', '不规则石板', 'stones', '石', 259, 1034, 242, 177],
  ['wheat', '成熟麦穗', 'crop', '小麦', 503, 994, 253, 219],
  ['seedling', '幼苗土垄', 'crop', '菜苗', 758, 1066, 238, 128],
  ['harvest', '丰收菜篮', 'basket', '藤', 997, 991, 257, 221],
];
const weather = [
  ['crack', '墙皮剥落', 'wear', '灰泥', 9, 101, 300, 122],
  ['patch', '修缮木板', 'wear', '木', 357, 75, 230, 190],
  ['cap', '檐面积雪', 'weather', '雪', 632, 105, 292, 130],
  ['moss', '垂挂青苔', 'weather', '苔', 952, 94, 290, 153],
  ['trim', '雕花檐口', 'trim', '木', 11, 412, 298, 118],
  ['cellar', '地下室门', 'cellar', '木', 319, 382, 300, 187],
  ['redbrick', '红砖墙', 'wall', '砖', 637, 363, 286, 207],
  ['adobe', '生土墙', 'wall', '泥', 958, 363, 279, 207],
  ['edge', '断崖外角', 'cliff', '花岗岩', 9, 633, 300, 292],
  ['saddle', '山鞍', 'saddle', '山石', 315, 692, 314, 185],
  ['roots', '树根碎石坡', 'cliff', '岩石', 633, 629, 304, 294],
  ['branch', '侧枝', 'branch', '叶', 943, 654, 301, 247],
  ['foam', '浪花', 'wave', '水', 6, 1046, 304, 109],
  ['ruts', '车辙', 'ruts', '泥', 345, 945, 255, 300],
  ['cracked', '破损路面', 'stones', '石', 628, 957, 310, 255],
  ['shoot', '破土嫩芽', 'crop', '麦苗', 976, 1030, 252, 152],
];
const structures = [
  ['iron', '铆钉铁门', 'door', '铁', 36, 18, 241, 270],
  ['beam', '木梁地基', 'base', '木', 329, 130, 284, 86],
  ['ridgecap', '陶瓦屋脊', 'ridgecap', '陶', 639, 124, 291, 75],
  ['corner', '红砖外墙角', 'corner', '砖', 962, 38, 270, 249],
  ['inside', '岩壁内角', 'cliff', '花岗岩', 6, 331, 292, 265],
  ['mesa', '平顶山台', 'cliff', '花岗岩', 316, 347, 302, 253],
  ['shelf-rock', '突出岩层', 'ledge', '岩石', 640, 358, 282, 229],
  ['split', '岩层裂缝', 'split', '岩石', 1020, 331, 154, 274],
  ['divider', '木雕屏风', 'partition', '木', 25, 665, 269, 245],
  ['emerald', '翡翠壁纸', 'paper', '织物', 338, 642, 264, 264],
  ['quilt', '蓝被木床', 'bed', '木', 672, 635, 222, 288],
  ['range-oven', '柴火灶', 'stove', '石', 972, 630, 255, 294],
  ['ladder', '木梯', 'ladder', '木', 62, 954, 169, 292],
  ['wardrobe', '衣柜', 'shelf', '木', 347, 940, 252, 304],
  ['iron-sign', '铁匠招牌', 'sign', '木', 642, 976, 267, 239],
  ['slate', '板岩屋檐', 'trim', '石', 941, 1033, 304, 148],
];
const categories = {
  core: [
    [12, '建筑'],
    [16, '山体'],
  ],
  detail: [
    [10, '建筑'],
    [15, '山体'],
    [19, '植被'],
    [21, '水体与道路'],
    [25, '农业'],
  ],
  weather: [
    [8, '建筑'],
    [11, '山体'],
    [12, '植被'],
    [15, '水体与道路'],
    [16, '农业'],
  ],
  structures: [
    [4, '建筑'],
    [8, '山体'],
    [14, '室内'],
    [16, '建筑'],
  ],
};
export function sources() {
  const out = [];
  for (const [file, rows] of Object.entries({ core, detail, weather, structures })) {
    for (const [i, [id, label, slot, material, ...rect]] of rows.entries()) {
      const group = categories[file].find(([end]) => i < end)[1];
      out.push({ id, label, group, slot, material, source: 'art-source/scene-kit-v1/' + file + '.png', rect });
    }
  }
  const add = (group, id, label, slot, material, path, rect) =>
    out.push({ id, label, slot, material, group, rect, source: 'public/assets/ai/' + path });
  for (const [id, label, file] of [
    ['stove', '汤锅', 'tavern_soup_cauldron'],
    ['chair', '木椅', 'chair_front'],
    ['shelf', '储物架', 'tavern_pantry_shelf'],
    ['table', '圆桌', 'round_table'],
    ['floor', '木地板', 'floor_honey_wood'],
    ['paper', '内墙板', 'wall_north_panel'],
    ['rug', '鹿纹地毯', 'tavern_rug_deer_v1'],
  ]) {
    add(
      '室内',
      id,
      label,
      id,
      id === 'rug' ? '布' : id === 'stove' ? '铁' : '木',
      'interiors/moon-deer/' + file + '.webp',
    );
  }
  for (const [id, label, group, material] of [
    ['fence', '木栅栏', '农业', '木'],
    ['anvil', '铁砧', '建筑', '铁'],
    ['barrel', '木桶', '建筑', '木'],
    ['tree_0', '成树', '植被', '树'],
    ['bush', '灌木', '植被', '叶'],
  ]) {
    add(group, id.replace('_', '-'), label, id.replace('_', '-'), material, 'env/props/' + id + '.png');
  }
  for (const [id, label, x, y] of [
    ['water', '深水', 3, 1],
    ['pool', '浅水', 2, 1],
    ['dirt', '泥路', 4, 0],
    ['brick', '砖道', 6, 0],
    ['grass', '草皮', 1, 0],
    ['field', '耕土', 5, 0],
  ]) {
    add(
      id === 'field' ? '农业' : '水体与道路',
      id,
      label,
      id,
      id === 'water' || id === 'pool' ? '水' : label,
      'env/tileset.png',
      [x * 48, y * 48, 48, 48],
    );
  }
  add('农业', 'sprouts', '生长期菜畦', 'row', '蔬菜', 'env/farm-vegetable-rows/young-v1.webp');
  add('农业', 'greens', '收获期菜畦', 'row', '蔬菜', 'env/farm-vegetable-rows/mature-v1.webp');
  add('水体与道路', 'deck', '木桥面', 'deck', '木', 'env/river-bridge-material-v1/deck.webp');
  return out;
}
