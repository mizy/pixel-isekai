// Project only public SceneSnapshot, SceneInput and playtest state fields.
const number = value => Number.isFinite(value) ? value : null;
const label = value => typeof value === 'string' && /^[\p{L}\p{N}_ :.-]{1,48}$/u.test(value) ? value : null;
const skills = ['fire', 'rewrite', 'jump_slash', 'starlight', 'gust', 'crescent'];
const point = item => ({ x: number(item.x), y: number(item.y) });

export function inspectScene(state) {
  const entities = [];
  if (state.player) {
    const p = state.player;
    entities.push({ id: 'player', type: 'player', ...point(p), hp: number(p.hp), mp: number(p.mp) });
  }
  for (const key of ['actors', 'projectiles', 'sprites']) {
    if (!Array.isArray(state[key])) continue;
    for (const item of state[key]) {
      if (!item) continue;
      entities.push({
        id: label(item.id) ?? key + '#' + (entities.length + 1),
        type: label(item.type ?? item.kind), ...point(item),
      });
    }
  }
  const ground = Array.isArray(state.ground) ? state.ground.filter(g =>
    g && [g.x, g.y, g.width, g.height].every(Number.isFinite) && g.width > 0 && g.height > 0
  ).map(g => ({ ...point(g), width: g.width, height: g.height })) : null;
  return {
    entities, ground,
    monstersAlive: number(state.monstersAlive),
    target: state.lockName === null ? '未锁定' : label(state.lockName ?? state.targetId),
    cooldowns: skills.flatMap(key => {
      const value = number(state.skillCd?.[key]);
      return value === null ? [] : [[key, value]];
    }),
  };
}

export function inspectReport(report) {
  if (Array.isArray(report.steps)) return report.steps.map(step => inspectScene(step.state ?? {}));
  return [inspectScene(report)];
}

function requireFields(record, names) {
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
      Object.keys(record).length !== names.length || !names.every(name => Object.hasOwn(record, name))) {
    throw Error('帧报告字段无效');
  }
}

function readPoints(items, key) {
  if (!Array.isArray(items)) throw Error('碰撞记录应为数组');
  return Array.from(items, item => {
    requireFields(item, ['x', 'y', key]);
    const { x, y } = item;
    if (!Number.isFinite(x) || !Number.isFinite(y) ||
        !Number.isSafeInteger(item[key]) || (key === 'count' && item[key] < 0)) {
      throw Error('碰撞记录无效');
    }
    return { x, y, [key]: item[key] };
  });
}

export function inspectCollision(collision) {
  requireFields(collision, ['cellSize', 'cells', 'candidates']);
  const { cellSize, cells, candidates } = collision;
  if (!Number.isFinite(cellSize) || cellSize <= 0) throw Error('网格边长无效');
  return { cellSize, cells: readPoints(cells, 'count'), candidates: readPoints(candidates, 'id') };
}
