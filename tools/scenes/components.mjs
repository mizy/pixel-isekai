// Local coordinates in 48 px cells. Each module can be reused by multiple complete assets.
export const part = (ref, x, y, w, h, swap = false) => ({ ref, box: [x, y, w, h], swap });
export function modules() {
  const all = [];
  function add(id, label, group, w, h, parts, slot = id) {
    all.push({ id, label, group, w, h, parts, slot });
  }
  const p = part;
  for (const [id, label, wall, door] of [
    ['stone-front', '石砌门厅', 'stone', 'iron'],
    ['wood-front', '木工门厅', 'plank', 'gate'],
    ['plaster-front', '民居门厅', 'frame', 'oak'],
  ]) {
    add(
      id,
      label,
      '立面',
      7,
      4,
      [
        p(wall, 0.15, 0, 6.7, 3.5, true),
        p(wall === 'plank' ? 'beam' : 'foot', 0.04, 3, 6.92, 0.8, true),
        p('post', 0.06, 0, 0.38, 3.45),
        p('post', 6.56, 0, 0.38, 3.45),
        p('shutters', 0.56, 1, 1.68, 1.2),
        p('shutters', 4.76, 1, 1.68, 1.2),
        p(door, 2.36, 0.6, 2.28, 2.9, true),
        p('stairs', 2.13, 3.32, 2.74, 0.68),
      ],
      'front',
    );
  }
  add('upper', '阳台楼层', '立面', 7, 3, [
    p('frame', 0.16, 0, 6.68, 3, true),
    p('shutters', 0.57, 0.76, 1.43, 1.3),
    p('shutters', 5, 0.76, 1.43, 1.3),
    p('oak', 2.68, 0.3, 1.64, 2.1),
    p('balcony', 2, 1.28, 3, 1.72),
  ]);
  add('loft', '仓储阁楼', '立面', 7, 2, [
    p('plank', 0.16, 0, 6.68, 2, true),
    p('gate', 2.58, 0.1, 1.84, 1.9),
    p('post', 0.35, 0, 0.27, 2),
    p('post', 6.38, 0, 0.27, 2),
  ]);
  add('bay', '侧翼', '立面', 4, 5, [
    p('stone', 0.35, 1.8, 3.3, 3, true),
    p('foot', 0.27, 4.36, 3.46, 0.64),
    p('shutters', 1.1, 2.58, 1.8, 1.35),
    p('jade', 0, 0, 4, 2.32, true),
  ]);
  add('tower', '钟塔', '立面', 4, 10, [
    p('stone', 0.51, 3, 2.98, 6.8),
    p('lancet', 1.17, 4.6, 1.66, 2.53),
    p('foot', 0.19, 9.1, 3.62, 0.9),
    p('spire', 0, 0, 4, 4.6, true),
  ]);
  add('porch', '柱廊', '立面', 5, 4, [
    p('post', 0.36, 1, 0.52, 3),
    p('post', 4.12, 1, 0.52, 3),
    p('jade', 0, 0, 5, 1.8, true),
  ]);
  add('inn-roof', '双窗斜顶', '屋顶', 8, 4, [
    p('tile', 0, 0, 8, 4, true),
    p('ridgecap', 2.3, 0, 3.4, 0.52),
    p('dormer', 1.38, 1.57, 1.8, 1.8),
    p('dormer', 4.82, 1.57, 1.8, 1.8),
  ]);
  add('smoke-roof', '烟囱坡顶', '屋顶', 8, 5, [
    p('chimney', 5.7, 0, 1.5, 2.64),
    p('jade', 0, 1.25, 8, 3.75, true),
  ]);
  add('church-roof', '彩窗山墙', '屋顶', 8, 5, [p('gable', 0, 0, 8, 5), p('rose', 3, 2.8, 2, 2)]);
  add('bluff', '悬崖段', '山体', 6, 5, [
    p('face', 0, 0, 6, 5, true),
    p('vines', 0.5, 0.72, 1.18, 2.1),
    p('scree', 2.32, 3.69, 3.68, 1.31),
  ]);
  add('spur', '山脊段', '山体', 8, 7, [
    p('summit', 0, 0, 8, 7, true),
    p('rocks', 0, 5, 3, 2, true),
    p('tuft', 5.8, 6, 2, 1),
  ]);
  add('foothill', '山脚坡地', '山体', 5, 2, [
    p('rocks', 0, 0, 3.4, 2, true),
    p('scree', 2.3, 0.83, 2.7, 1.17),
    p('bush', 0.4, 0.83, 1.5, 1.17),
  ]);
  add('oak-tree', '阔叶树', '植被', 4, 6, [p('trunk', 0.55, 2.36, 2.9, 3.64), p('crown', 0, 0, 4, 3.77)]);
  add('grove', '林下花丛', '植被', 6, 6, [
    p('oak-tree', 0, 0, 4, 6),
    p('bush', 3.21, 3.85, 2.79, 2.1),
    p('flowers', 2.2, 4.4, 2, 1.6),
  ]);
  add('water-edge', '河岸段', '水体与道路', 5, 3, [
    p('pool', 0, 1.7, 5, 1.3),
    p('bank', 0, 0, 5, 3),
    p('tuft', 0.35, 0, 1.24, 0.9),
  ]);
  add('plot', '菜垄', '农业', 5, 3, [
    p('field', 0, 0.6, 5, 2.4),
    p('seedling', 0, 0, 5, 1.6),
    p('greens', 0, 1.2, 5, 1.8, true),
  ]);
  add('meal', '就餐区', '室内', 5, 4, [
    p('rug', 0, 0, 5, 4),
    p('table', 1.35, 0.2, 2.3, 2.5),
    p('chair', 1.03, 2.4, 1.3, 1.6),
    p('chair', 2.74, 2.4, 1.3, 1.6),
  ]);
  return all;
}
