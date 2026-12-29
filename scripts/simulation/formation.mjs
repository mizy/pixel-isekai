import { distance } from './arena.mjs';

export const styles = Object.freeze(['pressure', 'cautious', 'flanker', 'adaptive']);

// Consume only delivered observations. Each fighter owns its own short-lived history.
export function remember(mind, frame) {
  const book = (mind.habits ??= new Map());
  for (const [id, entry] of book) {
    if (frame.clock - entry.last > 180) book.delete(id);
  }
  for (const b of frame.enemies) {
    const entry = book.get(b.id) ?? { attacks: [], guards: [] };
    for (const [key, signal] of [
      ['attacks', !!b.striking],
      ['guards', !!b.shield],
    ]) {
      entry[key] = entry[key].filter((t) => frame.clock - t <= 240);
      if (signal && !entry[key + 'Active']) entry[key].push(frame.clock);
      entry[key + 'Active'] = signal;
    }
    entry.last = frame.clock;
    book.set(b.id, entry);
  }
}

// Move relative to a visible partner. Reject both sides if the bend is blocked.
function side(a, b, allies, radius, safe) {
  const front = allies
    .filter((v) => !v.support && distance(v, b) < 76)
    .sort((x, y) => distance(x, b) - distance(y, b))[0];
  if (!front) return;
  const dx = front.x - b.x,
    dy = front.y - b.y;
  const span = Math.hypot(dx, dy);
  if (span < 2) return;
  const points = [-1, 1]
    .map((sign) => ({
      x: b.x + (sign * dy * radius) / span,
      y: b.y - (sign * dx * radius) / span,
    }))
    .filter((p) => safe(p) && distance(p, front) > 24);
  return points.sort((u, v) => distance(a, u) - distance(a, v))[0];
}

export function formation(a, frame, plan, map, risk, reach) {
  const b = plan?.b;
  if (!a.style || !b || a.shield) return;
  const range = distance(a, b);
  const safe = (p) => map.clear(a, p, 5) && !risk(p) && !risk({ x: (p.x + a.x) / 2, y: (p.y + a.y) / 2 });
  const memory = a.mind.habits?.get(b.id);
  const adaptive = a.style === 'adaptive';
  const bow = a.weapon.family === 'bow';
  const urgent = plan.protect && distance(b, plan.protect) < 38;
  if (!urgent && a.style !== 'pressure' && a.hp / a.maxHp < (a.style === 'cautious' ? 0.55 : 0.34)) {
    const medic = frame.allies
      .filter((v) => v.support && distance(a, v) > 40 && safe(v) && distance(v, b) > range)
      .sort((x, y) => distance(a, x) - distance(a, y))[0];
    if (medic && !b.opening && !a.combo) return { point: medic, reason: 'regroup' };
  }
  if (urgent || a.combo || b.opening) return;
  if (a.style === 'flanker' && range > reach && range < 155) {
    const point = side(a, b, frame.allies, bow ? 78 : reach * 0.63, safe);
    if (point && distance(a, point) > 12 && map.clear(point, b)) return { point, reason: 'flank' };
  }
  if (range < 54 && range > 0 && (a.style === 'cautious' || adaptive)) {
    const repeated = adaptive && memory?.attacks.length >= 2;
    const shield = adaptive && memory?.guards.length >= 2;
    if ((repeated || shield || a.hp / a.maxHp < 0.55) && frame.clock >= (a.mind.resetAt ?? 0)) {
      const point = { x: a.x + ((a.x - b.x) * 26) / range, y: a.y + ((a.y - b.y) * 26) / range };
      if (safe(point)) {
        a.mind.resetAt = frame.clock + 90;
        return { point, reason: shield ? 'drawGuard' : repeated ? 'space' : 'withdraw' };
      }
    }
  }
  if (
    a.style === 'pressure' &&
    range > reach &&
    range < 145 &&
    (b.hp / b.maxHp < 0.5 || range < 95) &&
    safe(b)
  )
    return { point: b, reason: 'pursue' };
}
