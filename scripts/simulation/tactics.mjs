import { distance } from './arena.mjs';

// These copies are made at observation time. No live target or teammate references
// are consulted by the planner after the reaction delay.
export function squadSnapshot(g, a, visible) {
  if (!a.tactic && !a.style) return [];
  return g.units
    .filter((v) => v !== a && v.team === a.team && !v.dead && visible(v))
    .map((v) => ({
      x: v.x,
      y: v.y,
      hp: v.hp / v.maxHp,
      support: v.policy === 'healer',
      focus: v.attackT > 0 || v.pending ? v.meta.target : undefined,
    }));
}

export function selectPlan(a, frame) {
  let choice;
  for (const b of frame.enemies) {
    const d = distance(a, b);
    let score = d + (24 * b.hp) / b.maxHp - (a.meta.target === b.id ? 20 : 0);
    if (a.style === 'pressure') score -= 52 * (1 - b.hp / b.maxHp);
    let reason = 'engage',
      protect;
    if (a.tactic === 'focus' && frame.allies.some((v) => v.focus === b.id)) {
      score -= 68;
      reason = 'focus';
    }
    if (a.tactic === 'cover') {
      const ally = frame.allies
        .filter((v) => (v.support || v.hp < 0.55) && distance(v, b) < 64)
        .sort((x, y) => distance(x, b) - distance(y, b))[0];
      if (ally) {
        score -= 132 - distance(ally, b);
        reason = 'cover';
        protect = ally;
      }
    }
    if (!choice || score < choice.score) choice = { b, score, reason, protect };
  }
  return choice;
}

export function intercept(plan) {
  const { b, protect } = plan;
  const ratio = Math.min(0.55, 16 / Math.max(1, distance(b, protect)));
  return { id: b.id, x: b.x + (protect.x - b.x) * ratio, y: b.y + (protect.y - b.y) * ratio };
}

export function leapPlan(g, a, b, reach, risk) {
  if (
    !b ||
    !a.tactic ||
    a.combo ||
    a.shield ||
    a.buffered ||
    a.recoverT > 0 ||
    a.attackT > 0 ||
    g.clock < (a.mind.landUntil ?? 0) ||
    a.weapon.family === 'bow'
  )
    return;
  const d = distance(a, b);
  if (d <= reach + 6 || d > 77 || !g.map.clear(a, b, 6) || risk(b)) return;
  // Shared jump executor: one leap, then one airborne attack press from the observed target.
  a.mind.air = { target: b, press: g.clock + 6, expires: g.clock + 15 };
  a.mind.landUntil = g.clock + 90;
  return { action: 'jump', aim: b, dx: 0, dy: 0 };
}

export function airInput(g, a) {
  const air = a.mind.air;
  if (!air) return;
  if (g.clock > air.expires || a.leap == null) {
    delete a.mind.air;
    return;
  }
  if (g.clock < air.press) return;
  delete a.mind.air;
  return { action: 'jump_attack', aim: air.target };
}
