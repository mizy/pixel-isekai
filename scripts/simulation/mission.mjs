// Data only. A scenario can request button edges, never write a quest or target an entity directly.
const keys = new Set(
  'w a s d shift arrowleft arrowright arrowup arrowdown e enter escape space j k l u f r h b p m tab q 1 2 3 4 5 6 7 8 9 0'.split(
    ' ',
  ),
);
export function validatePlan(plan) {
  const { ticks, inputs = [], seed = 99173 } = plan;
  if (
    Object.keys(plan).some((k) => !['ticks', 'inputs', 'seed', 'require', 'goal'].includes(k)) ||
    !Number.isInteger(ticks) ||
    ticks < 1 ||
    ticks > 36000 ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 4294967295 ||
    !Array.isArray(inputs)
  )
    throw Error('Invalid mission or time limit');
  const held = new Set();
  let last = 0;
  for (const edge of inputs) {
    if (
      !edge ||
      Object.keys(edge).some((k) => !['tick', 'axis', 'down', 'up', 'when'].includes(k)) ||
      !Number.isInteger(edge.tick) ||
      edge.tick <= last ||
      edge.tick > ticks
    )
      throw Error('Invalid input tick or command');
    last = edge.tick;
    const { axis, down = [], up = [] } = edge;
    if (
      axis !== undefined &&
      (!Array.isArray(axis) ||
        axis.length !== 2 ||
        !axis.every((n) => Number.isFinite(n) && Math.abs(n) <= 1))
    )
      throw Error('Invalid axis at ' + last);
    if (!Array.isArray(up) || !Array.isArray(down)) throw Error('Expected key lists');
    for (const key of up) if (!held.delete(key)) throw Error('Not held: ' + key + ' at ' + last);
    for (const key of down) {
      if (!keys.has(key) || held.has(key) || up.includes(key))
        throw Error('Invalid press: ' + key + ' at ' + last);
      held.add(key);
    }
  }
  for (const set of [plan.require, plan.goal, ...inputs.map((e) => e.when)]) {
    if (set === undefined) continue;
    if (!Array.isArray(set) || !set.length) throw Error('Expected conditions');
    for (const c of set) {
      if (
        !Array.isArray(c) ||
        c.length !== 3 ||
        typeof c[0] !== 'string' ||
        !/^(mode|area|room|side|dialogue|pages|day|hours|(flags|items|quest|hero)\.[a-zA-Z][a-zA-Z0-9_]*)$/.test(
          c[0],
        ) ||
        !['=', '>=', '<=', 'has'].includes(c[1]) ||
        (c[0] === 'pages') !== (c[1] === 'has') ||
        (c[1] === 'has' && typeof c[2] !== 'string') ||
        (['>=', '<='].includes(c[1]) && !Number.isFinite(c[2])) ||
        (c[2] !== null && !['number', 'string', 'boolean'].includes(typeof c[2]))
      )
        throw Error('Invalid condition');
    }
  }
  return { ...plan, seed, inputs };
}

// Serializable so Chrome can execute the entire tape in one task without racing its animation loop.
export function playTape({ plan, save }, port) {
  if (!port) {
    const preview = window.__pixelIsekai;
    if (!preview.game.slots.writeSlot(save.slot, save)) throw Error('Unable to import trial slot');
    if (!preview.game.loadSlot(save.slot)) throw Error(preview.game.slotMsg);
    port = preview.trial;
  }
  function unmet(s, conditions = []) {
    return conditions.flatMap(([field, op, want]) => {
      const [root, key] = field.split('.');
      const parent = root === 'hero' ? s.actors.hero : s[root];
      const actual = key ? (Object.hasOwn(parent, key) ? parent[key] : undefined) : parent;
      const ok =
        op === 'has'
          ? actual.includes(want)
          : op === '='
            ? actual === want
            : Number.isFinite(actual) && (op === '>=' ? actual >= want : actual <= want);
      return ok ? [] : [{ field, op, want, actual: actual ?? null }];
    });
  }
  let current = port.read(),
    cursor = 0,
    blocked = 0,
    axis = [0, 0];
  let delay = 0,
    waiting = [];
  const frames = [],
    held = new Set(),
    executed = [];
  const summary = (status, tick, missing) => ({
    status,
    tick,
    missing,
    frames,
    executed,
    mode: current.mode,
    area: current.area,
    ...(waiting.length ? { waitingFor: waiting } : {}),
    ...(blocked >= 120
      ? { blocked: { from: tick - blocked + 1, position: [current.actors.hero.x, current.actors.hero.y] } }
      : {}),
  });
  for (let tick = 0; tick <= plan.ticks; tick++) {
    if (tick) {
      const next = plan.inputs[cursor];
      let edge;
      if (next && next.tick + delay === tick) {
        waiting = unmet(current, next.when);
        if (waiting.length) delay++;
        else {
          const { axis, up, down } = next;
          edge = { tick, axis, up, down };
          executed.push(edge);
          cursor++;
        }
      }
      const previous = current;
      current = port.advance(edge);
      if (edge?.axis) axis = edge.axis;
      for (const key of edge?.down ?? []) held.add(key);
      for (const key of edge?.up ?? []) held.delete(key);
      const a = previous.actors.hero,
        b = current.actors.hero;
      const pushing =
        Math.hypot(...axis) >= 0.22 ||
        Array.from(held).some((k) => ['w', 'a', 's', 'd'].includes(k) || k.startsWith('arrow'));
      blocked =
        pushing &&
        current.mode === 'play' &&
        previous.area === current.area &&
        !b.castT &&
        !b.attackT &&
        a.x === b.x &&
        a.y === b.y &&
        a.hp === b.hp
          ? blocked + 1
          : 0;
    }
    frames.push(current);
    const entry = tick === 0 ? unmet(current, plan.require) : [];
    if (entry.length) return summary('precondition', tick, entry);
    const missing = unmet(current, plan.goal);
    if (current.mode === 'dead' || current.actors.hero.hp <= 0) return summary('defeated', tick, missing);
    if (plan.goal && !missing.length) return summary(tick ? 'success' : 'already-satisfied', tick, []);
    if (tick === plan.ticks)
      return summary(
        blocked >= 120 ? 'stuck' : missing.length || cursor < plan.inputs.length ? 'timeout' : 'completed',
        tick,
        missing,
      );
  }
}

function difference(a, b, path = []) {
  if (a === b) return;
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const d = difference(a[key], b[key], [...path, key]);
      if (d) return d;
    }
    return;
  }
  const actor = path[0] === 'actors' ? path[1] : path[0] === 'shots' ? 'shot/' + path[1] : 'world';
  return {
    actor,
    field: (actor === 'world' ? path : path.slice(2)).join('.') || 'presence',
    game: a === undefined ? '<absent>' : a,
    simulation: b === undefined ? '<absent>' : b,
  };
}
export function firstDivergence(game, simulation) {
  if (!game?.frames?.length || !simulation?.frames?.length) throw Error('Missing trace');
  for (let tick = 0; tick < Math.max(game.frames.length, simulation.frames.length); tick++) {
    if (!game.frames[tick] || !simulation.frames[tick])
      return {
        tick,
        actor: 'world',
        field: 'frame',
        game: !!game.frames[tick],
        simulation: !!simulation.frames[tick],
      };
    const d = difference(game.frames[tick], simulation.frames[tick]);
    if (d) return { tick, ...d };
  }
  const { frames: _, ...a } = game,
    { frames: __, ...b } = simulation;
  const d = difference(a, b);
  return d ? { tick: game.frames.length - 1, ...d } : null;
}
