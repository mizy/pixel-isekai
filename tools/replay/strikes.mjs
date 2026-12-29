// Sample from the recording, never from the previous paint. Seeking and slow motion
// must show the same contact point, even after knockback or a change of target.
function pushDistance(before, after, heavy) {
  if (!before || before.kind === 'goblin_king') return 0;
  // A locked or immovable target can flinch without being displaced from the hit.
  return Math.min(heavy ? 3.5 : 1.8, Math.hypot(before.x - after.x, before.y - after.y) * 0.45);
}
export function strikeTrack(data, reader, centerY) {
  const byTick = new Map(),
    swings = new Map(),
    cache = new Map(),
    moves = new WeakMap();
  for (const e of data.events) {
    if (e.kind === 'swing' && Number.isInteger(e.value) && e.value >= 0 && e.value <= 2) swings.set(e.actor, e);
    else if (!['hit', 'crit'].includes(e.kind)) continue;
    if (!byTick.has(e.tick)) byTick.set(e.tick, []);
    byTick.get(e.tick).push({ e, swing: swings.get(e.actor) });
  }
  function snapshot(tick) {
    if (!cache.has(tick)) {
      if (cache.size >= 8) cache.delete(cache.keys().next().value);
      cache.set(tick, reader.seek(tick));
    }
    return cache.get(tick);
  }
  function strike(e) {
    if (!e) return;
    if (moves.has(e)) return moves.get(e);
    const frame = snapshot(e.tick),
      a = frame[e.actor],
      b = frame[e.target];
    if (!a?.hitAt || !b) return;
    const result = {
      stage: e.value,
      angle: Math.atan2(centerY(b.y, b.kind === 'goblin_king') - a.y + 10, b.x - a.x),
      contact: e.tick + Math.ceil(a.hitAt * data.hz - 1e-9),
      start: e.tick,
      end: e.tick + a.attackDur * data.hz,
    };
    moves.set(e, result);
    return result;
  }
  return (position, units) => {
    const tick = Math.floor(position),
      attacks = new Map(),
      hits = [],
      recoil = new Map();
    for (let t = Math.max(0, tick - data.hz); t <= tick; t++) {
      for (const { e, swing } of byTick.get(t) ?? []) {
        if (e.kind === 'swing') {
          const move = strike(e);
          if (move && position < move.end && units[e.actor]?.attackT > 0) attacks.set(e.actor, { ...move });
          continue;
        }
        const current = attacks.get(e.actor);
        if (current?.contact === t) {
          current.confirmed = true;
          current.critical ||= e.kind === 'crit';
        }
        const age = position - t;
        if (age >= 15) continue;
        const before = snapshot(Math.max(0, t - 1)),
          after = snapshot(t);
        const b = before[e.target] ?? after[e.target],
          a = before[e.actor] ?? after[e.actor];
        if (!b || !a || !after[e.target]) continue;
        const x = b.x,
          y = centerY(b.y, b.kind === 'goblin_king') - 3;
        const angle = Math.atan2(y - a.y + 10, x - a.x);
        const heavy =
          e.kind === 'crit' || !after[e.target].hp || (swing?.value === 2 && strike(swing)?.contact === t);
        hits.push({
          x,
          y,
          age,
          angle,
          heavy,
          target: e.target,
          actor: e.actor,
          critical: e.kind === 'crit',
          stage: heavy ? 2 : (current?.stage ?? 0),
        });
        if (age < 8) {
          const force =
            pushDistance(before[e.target], after[e.target], heavy) * Math.sin((age * Math.PI) / 4) * (1 - age / 8);
          // The rules resolve pushback instantly. Let the body catch up to its ground marker.
          const push = after[e.target];
          const lag = Math.max(0, 1 - age / (heavy ? 6 : 4)) ** 2;
          recoil.set(e.target, {
            x: force * Math.cos(angle) + (b.x - push.x) * lag,
            y: force * Math.sin(angle) + (b.y - push.y) * lag,
          });
        }
      }
    }
    return { attacks, hits, recoil };
  };
}
const clamp = (v) => Math.max(0, Math.min(1, v));
export function motion(move, position, weapon, stage) {
  const { angle, contact, start, end } = move;
  const age = position - contact,
    power = move.stage === 2;
  const linear = weapon.family === 'fist' || stage.thrustWidth || weapon.family === 'bow';
  const direction = move.stage === 1 ? -1 : 1;
  // Hold the preparation, accelerate into contact, slow down on the follow-through.
  const wind = clamp((position - start) / (contact - start));
  const rest = clamp(age / (end - contact));
  const tip = age < 0 ? wind ** 2 : 1 - rest;
  const turn = age < 0 ? -(1 - wind ** 3) : 1 - (1 - clamp((age - (power ? 2 : 0.5)) / 8)) ** 3;
  return {
    angle,
    age,
    power,
    linear,
    direction,
    tip,
    wind,
    rest,
    lean: weapon.family === 'bow' ? -2 * tip : (power ? 4 : 2.5) * tip - 2 * Math.sin(wind * Math.PI),
    rotation: linear ? 0 : direction * stage.sweep * 0.5 * turn,
    alpha: Math.min(1, wind * 3, (1 - rest) * 4),
  };
}

function polygon(c, color, vertices) {
  c.fillStyle = color;
  c.beginPath();
  for (const [x, y] of vertices) c.lineTo(x, y);
  c.closePath();
  c.fill();
}
function ribbon(c, radius, span, width, color) {
  const points = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18,
      a = -span * (1 - t);
    points.push([radius * Math.cos(a), radius * Math.sin(a)]);
  }
  for (let i = 18; i >= 0; i--) {
    const t = i / 18,
      a = -span * (1 - t),
      r = radius - width * Math.sin(Math.PI * t * 0.85);
    points.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  polygon(c, color, points);
}
export function swingArt(c, m, p, family, color) {
  const { angle, rotation, direction, power, age, tip, alpha } = p;
  const bow = family === 'bow',
    fist = family === 'fist',
    spear = family === 'spear',
    staff = family === 'staff';
  const r = fist ? 15 : spear && p.linear ? 40 : staff ? 29 : spear ? 31 : 23;
  const glow = power ? '#ffbf58' : color;
  c.save();
  c.translate(m.x, m.y - 11);
  c.rotate(angle + rotation);
  c.scale(1, direction);
  c.globalAlpha = alpha;
  if (age >= -3 && age < 10 && !bow) {
    c.save();
    c.globalAlpha *= clamp((age + 3) / 3) * clamp(1 - age / 10);
    if (p.linear) {
      for (const side of [-1, 1])
        polygon(c, glow, [
          [2, side * 4],
          [r + 6, side],
          [11, side * 2],
        ]);
    } else {
      const span = (power ? 2.5 : 1.72) * clamp((age + 3) / 4);
      c.globalAlpha *= 0.38;
      ribbon(c, r + 7, span, 10, glow);
      c.globalAlpha *= 2.4;
      ribbon(c, r + 6, span, 4, glow);
      ribbon(c, r + 5, span * 0.83, 1.9, '#fffee9');
      ribbon(c, r - 2, span * 0.74, 1.1, '#fff7ca');
    }
    c.restore();
  }
  if (bow) {
    c.translate(8, 0);
    c.strokeStyle = '#ffeabe';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-3, -10);
    c.lineTo(age < 0 ? -4 - 8 * tip : -2, 0);
    c.lineTo(-3, 10);
    c.stroke();
    c.strokeStyle = '#e49149';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(-9, 0, 11, -1.12, 1.12);
    c.stroke();
    if (age < 0) {
      c.fillStyle = '#fff2bf';
      c.fillRect(-4 - 8 * tip, -0.6, 20, 1.2);
    }
  } else if (fist) {
    c.translate(4 + tip * 8, power ? -tip * 4 : 0);
    c.fillStyle = '#612531';
    c.fillRect(-3, -4, 8, 8);
    c.fillStyle = glow;
    c.fillRect(-2, -3, 6, 5);
    c.fillStyle = '#fff6c9';
    c.fillRect(1, -3, 3, 2);
  } else {
    if (spear && p.linear) c.translate(-11 * (1 - tip), 0);
    const handle = staff || spear ? -6 : 3;
    const guard = spear ? r - 9 : staff ? r - 4 : 9;
    c.fillStyle = '#321f36';
    c.fillRect(handle, -1.8, guard - handle, 3.6);
    c.fillStyle = '#c27943';
    c.fillRect(handle, -1, guard - handle, 1.6);
    c.fillStyle = '#ffcf73';
    c.fillRect(guard - 1, staff ? -2 : -3, 2, staff ? 4 : 6);
    if (!staff) {
      polygon(c, '#21314a', [
        [guard, -2.5],
        [r - 3, -2.5],
        [r + 2, 0],
        [r - 3, 2.5],
        [guard, 2.5],
      ]);
      polygon(c, '#8cb7d8', [
        [guard, -1.7],
        [r - 3, -1.7],
        [r + 1, 0],
        [r - 3, 1.7],
        [guard, 1.7],
      ]);
      polygon(c, '#faffff', [
        [guard, -1.7],
        [r - 3, -1.7],
        [r + 1, 0],
        [guard, 0.2],
      ]);
    } else {
      c.fillStyle = '#ffe299';
      c.fillRect(guard, -2, 5, 4);
    }
  }
  c.restore();
}
export function impactArt(c, { x, y, angle, age, heavy }) {
  const t = age / 15,
    spread = (heavy ? 24 : 16) * (1 - (1 - t) ** 3);
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.globalAlpha = 1 - t;
  if (age < 5) {
    const size = (heavy ? 8 : 5.5) * (1 - age / 5);
    c.rotate(-0.48);
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      polygon(c, '#ffbc49', [
        [0, -3],
        [size * 1.4, 0],
        [0, 3],
      ]);
      polygon(c, '#ffffeb', [
        [0, -2],
        [size, 0],
        [0, 2],
      ]);
    }
    c.rotate(0.48);
  }
  for (let i = 0; i < (heavy ? 10 : 6); i++) {
    const a = i * 2.4 + 0.45,
      d = (spread + 3) * (0.55 + (i % 4) * 0.15);
    c.save();
    c.rotate(a);
    polygon(c, i % 2 ? '#fff4ad' : '#ff9332', [
      [d, -0.9],
      [d + 6 * (1 - t), 0],
      [d, 0.9],
    ]);
    c.restore();
  }
  c.restore();
}
