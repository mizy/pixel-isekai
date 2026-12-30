// Absolute keyframes keep seeks independent of AI, RNG and playback speed.
export function decode(data) {
  const { version, hz, frames, roster, keys, map, events, result } = data;
  const assert = (ok) => {
    if (!ok) throw Error('回放文件无效或版本不兼容');
  };
  assert(
    version === 1 &&
      hz === 60 &&
      Array.isArray(frames) &&
      frames.length === result?.ticks + 1 &&
      frames.length <= 36001,
  );
  assert(Array.isArray(roster) && roster.length > 0 && roster.length <= 5000 && Array.isArray(events));
  assert(
    [map.width, map.height].every((v) => Number.isFinite(v) && v > 0 && v <= 16384) &&
      Array.isArray(map.cells) &&
      Array.isArray(map.walls),
  );
  assert(
    map.walls.length <= 256 &&
      map.walls.every(
        (w) => Array.isArray(w) && w.length === 4 && w.every((n) => Number.isFinite(n) && n >= 0 && n <= 16384),
      ),
  );
  assert(map.cells.length <= 1024 && map.cells.every((row) => typeof row === 'string' && row.length <= 1024));
  assert(
    Array.isArray(keys) &&
      keys.every((k) => /^[a-zA-Z]+$/.test(k) && !Object.hasOwn(Object.prototype, k)) &&
      ['x', 'y', 'hp'].every((k) => keys.includes(k)),
  );
  roster.forEach((r, i) =>
    assert(
      r.id === i &&
        typeof r.team === 'string' &&
        typeof r.name === 'string' &&
        typeof r.type === 'string' &&
        r.maxHp > 0,
    ),
  );
  assert(
    new Set(keys).size === keys.length &&
      keys.every((k) => !['id', 'type', 'team', 'kind', 'name', 'fieldBoss', 'maxHp'].includes(k)),
  );
  const scalar = (v) =>
    v === null || typeof v === 'boolean' || (typeof v === 'string' && v.length < 32) || Number.isFinite(v);
  const validId = (i) => Number.isInteger(i) && i >= 0 && i < roster.length;
  assert(
    events.every(
      (e) =>
        Number.isInteger(e.tick) &&
        e.tick >= 0 &&
        e.tick < frames.length &&
        validId(e.actor) &&
        (!['hit', 'crit', 'heal', 'death', 'dismiss'].includes(e.kind) || validId(e.target)),
    ),
  );
  for (const { kind, value: v } of events) {
    if (kind === 'arc')
      assert(
        v &&
          ['blade', 'arc', 'ring', 'burst', 'hit'].includes(v.kind) &&
          [v.x, v.y, v.radius, v.maxT, v.angle, v.sweep].every(Number.isFinite) &&
          v.radius > 0 &&
          v.radius < 1024 &&
          v.maxT > 0 &&
          v.maxT <= 1 &&
          typeof v.color === 'string' &&
          typeof v.accent === 'string',
      );
    if (kind === 'shake')
      assert(v && [v.angle, v.seconds, v.magnitude].every(Number.isFinite) && v.seconds > 0 && v.seconds <= 1);
    if (kind === 'battle')
      assert(
        v &&
          ((v.kind === 'contact' && ['body', 'gel', 'stone', 'fur', 'metal'].includes(v.material)) ||
            (v.kind === 'swing' &&
              ['sword', 'spear', 'bow', 'staff', 'fist'].includes(v.family) &&
              [0, 1, 2].includes(v.stage) &&
              Number.isFinite(v.windup) &&
              v.windup >= 0 &&
              v.windup <= 2)),
      );
  }
  let length = 0;
  frames.forEach(({ changes, shots, clock, props }, tick) => {
    if(props!==undefined) assert(Array.isArray(props) && props.length<=32 &&
      new Set(props.map(p=>p?.id)).size===props.length &&
      props.every(s=>s && ['stone','crate','jar','coil'].includes(s.appearance) &&
        Number.isFinite(s.radius) && s.radius>0 && ['burning','frozen','wet','charged'].every(k=>s[k]===undefined || typeof s[k]==='boolean') &&
        Number.isSafeInteger(s.id) && s.id>0 && typeof s.flying==='boolean' &&
        (s.trailAngle===undefined || Number.isFinite(s.trailAngle)) &&
        [s.x,s.y,s.z].every(Number.isFinite) && s.z>=0 && s.z<1024));
    if (clock !== undefined)
      assert(
        Number.isInteger(clock) && (tick === 0 ? clock === 0 : [0, 1].includes(clock - frames[tick - 1].clock)),
      );
    assert(
      Array.isArray(changes) &&
        Array.isArray(shots) &&
        shots.every(
          (s) =>
            Array.isArray(s) &&
            Number.isFinite(s[0]) &&
            Number.isFinite(s[1]) &&
            validId(s[3]) &&
            (s.length === 4 || (Number.isFinite(s[4]) && Number.isFinite(s[5]))),
        ),
    );
    for (const [id, ...v] of changes) {
      assert(Number.isInteger(id) && id >= 0 && id < roster.length);
      if (Array.isArray(v[0])) {
        assert(v.length === 1 && v[0].length === keys.length && v[0].every(scalar) && id <= length);
        length = Math.max(length, id + 1);
      } else {
        assert(tick % hz && id < length && v.length % 2 === 0);
        for (let i = 0; i < v.length; i += 2)
          assert(scalar(v[i + 1]) && Number.isInteger(v[i]) && v[i] >= 0 && v[i] < keys.length);
      }
    }
    if (!(tick % hz)) assert(changes.length === length && changes.every(([id], i) => id === i));
  });
  assert(length === roster.length);
  return cursor();
  function cursor() {
    let state = [],
      current = -1;
    function advanceTo(tick) {
      assert(Number.isInteger(tick) && tick >= 0 && tick < frames.length);
      if (tick < current || tick - current > hz || current < 0) {
        state = [];
        current = tick - (tick % hz) - 1;
      }
      while (current < tick) {
        for (const [id, ...v] of frames[++current].changes) {
          if (Array.isArray(v[0])) state[id] = v[0];
          else {
            const row = state[id].slice();
            for (let i = 0; i < v.length; i += 2) row[v[i]] = v[i + 1];
            state[id] = row;
          }
        }
      }
    }
    const actor = (values, id) => ({
      ...roster[id],
      ...Object.fromEntries(keys.map((k, i) => [k, values[i]])),
    });
    function seek(tick) {
      advanceTo(tick);
      return state.map(actor);
    }
    // A group defeat may have hundreds of events on the same tick. Copy
    // only the actor that left, without projecting the entire group again.
    function unitAt(tick, id) {
      assert(validId(id));
      advanceTo(tick);
      return state[id] && actor(state[id], id);
    }
    return { seek, unitAt, fork: cursor };
  }
}

// The renderer may sample between ticks. Never interpolate discrete combat facts.
export function sampler(reader) {
  let index = -1,
    left,
    right;
  return (position) => {
    const tick = Math.floor(position),
      t = position - tick;
    if (tick !== index) {
      left = tick === index + 1 && right ? right : reader.seek(tick);
      right = undefined;
      index = tick;
    }
    if (!t) return left;
    right ??= reader.seek(tick + 1);
    return left.map((m, i) => {
      const next = right[i];
      if (!(m.hp > 0 && next?.hp > 0) || Math.hypot(next.x - m.x, next.y - m.y) > (m.hp > next.hp ? 3 : 12))
        return m;
      const pose = { ...m, x: m.x + t * (next.x - m.x), y: m.y + t * (next.y - m.y) };
      if (next.animT >= m.animT && next.animT - m.animT < 0.1) pose.animT = m.animT + t * (next.animT - m.animT);
      if (
        m.attackT > 0 &&
        next.attackT > 0 &&
        next.attackStage === m.attackStage &&
        next.attackElapsed >= m.attackElapsed
      )
        pose.attackElapsed = m.attackElapsed + t * (next.attackElapsed - m.attackElapsed);
      for (const k of ['leap', 'defenseProgress', 'remaining'])
        if (Number.isFinite(m[k]) && Number.isFinite(next[k]) && Math.abs(next[k] - m[k]) < 0.2)
          pose[k] = m[k] + t * (next[k] - m[k]);
      // Preserve the exact lock, release, interruption and contact ticks.
      for (const k of ['castT', 'attackT', 'hurtT', 'eliteWindup', 'bossTelegraph', 'bossChargeT', 'bossSlamT'])
        if (next[k] > 0 && m[k] > next[k] && m[k] - next[k] <= 1 / 60 + 1e-6)
          pose[k] = m[k] + t * (next[k] - m[k]);
      if (m.wildReaction && m.wildReaction === next.wildReaction &&
          next.reactionAge > m.reactionAge && next.reactionAge - m.reactionAge <= 1 / 60 + 1e-6)
        pose.reactionAge = m.reactionAge + t * (next.reactionAge - m.reactionAge);
      if (m.eliteCancelAge != null && next.eliteCancelAge > m.eliteCancelAge &&
          next.eliteCancelAge - m.eliteCancelAge <= 1 / 60 + 1e-6)
        pose.eliteCancelAge = m.eliteCancelAge + t * (next.eliteCancelAge - m.eliteCancelAge);
      return pose;
    });
  };
}

export function followView(previous, target, elapsed) {
  if (!elapsed || !previous.scale) return target;
  const move = 1 - Math.exp(-elapsed / 95);
  const zoom = 1 - Math.exp(-elapsed / 220);
  return {
    ...target,
    x: previous.x + (target.x - previous.x) * move,
    y: previous.y + (target.y - previous.y) * move,
    scale: previous.scale + (target.scale - previous.scale) * zoom,
  };
}
