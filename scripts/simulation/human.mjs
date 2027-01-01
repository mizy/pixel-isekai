import { formation, remember } from './formation.mjs';
import { squadSnapshot, selectPlan, intercept, leapPlan, airInput } from './tactics.mjs';
// Simulation presets, not estimates of the population. Times are in 60 Hz ticks.
import { chars, combat as C, data as D, createRandomStreams } from './rules.mjs';
import { distance, direction as facing } from './arena.mjs';

export const profiles = Object.freeze({
  novice: { latency: 24, jitter: 12, interval: 12, miss: 0.28, error: 12 },
  human: { latency: 14, jitter: 7, interval: 7, miss: 0.1, error: 6 },
  expert: { latency: 9, jitter: 4, interval: 4, miss: 0.025, error: 2 },
});

export function newMind(policy, seed, id) {
  return {
    profile: profiles[policy],
    draw: createRandomStreams(seed ^ Math.imul(id + 1, 0x735ad)).behavior,
    queue: [],
    next: 1,
    action: 'observe',
    dx: 0,
    dy: 0,
  };
}

// Only the sampler sees live opponents. Copy visible cues, never queue a reference to a combatant.
function signs(b, map) {
  const disk = (x, y, radius, inner = 0) => ({ shape: inner ? 'ring' : 'disk', x, y, radius, inner });
  if (b.eliteWindup > 0) { const z=D.eliteZone(b);return [disk(z.x,z.y,z.radius)]; }
  if (b.bossTelegraph > 0) {
    if (b.bossMove === 'slam') return [disk(b.x, b.y, C.bossSlamHitRadius(b.bossPhase))];
    if (b.bossMove === 'charge') {
      const { centers, radius } = C.bossChargePreview(b, map.width, map.height);
      return centers.map((p) => disk(p.x, p.y, radius));
    }
  }
  if (!(b.castT > 0 || b.attackT > 0.1)) return [];
  if (b.fieldBoss==='broken_thread_knight') return [D.knightThrust(b)];
  if (b.fieldBoss) return D.fieldZones(b.fieldBoss, b).map((z) => disk(z.x, z.y, z.outer, z.inner));
  if (b.kind === 'forest_wolf') return [disk(b.targetX, b.targetY, D.WOLF_POUNCE.radius)];
  if (D.wildKind(b.kind)) return [D.wildZone(b.kind, b)];
  return [];
}
function sample(g, a, m) {
  const visible = (p) => distance(a, p) < 194 && g.map.clear(a, p);
  const enemies = [],
    zones = [],
    shots = [];
  for (const b of g.units) {
    if (!g.enemy(a, b) || !visible(b)) continue;
    enemies.push({
      id: b.id,
      x: b.x,
      y: b.y,
      kind: b.kind,
      launchT:b.launchT,
      hp: b.hp,
      maxHp: b.maxHp,
      shield: b.shield,
      striking: b.attackT > 0 || b.castT > 0 || b.bossTelegraph > 0 || b.eliteWindup > 0,
      opening: b.stunT > 0 || b.recoverT > 0 || (b.attackT > 0 && b.attackElapsed > b.hitAt),
    });
    const eta =
      b.eliteWindup > 0
        ? b.eliteWindup
        : b.bossTelegraph > 0
          ? b.bossTelegraph
          : b.castT > 0
            ? b.castT + D.WOLF_POUNCE.animation - D.WOLF_POUNCE.landing
            : b.attackT - D.WOLF_POUNCE.landing;
    zones.push(...signs(b, g.map).map((z) => ({ ...z, eta, source: b.id })));
    if (b.human && b.attackT > 0 && b.attackElapsed < b.hitAt && b.weapon.family !== 'bow') {
      const range =
        D.weaponStage(b.weapon, b.attackStage).reach * b.weapon.reach * (b.attackStage === 2 ? 44 : 36);
      zones.push({
        x: b.x,
        y: b.y,
        shape: 'disk',
        radius: range,
        eta: b.hitAt - b.attackElapsed,
        source: b.id,
      });
    }
  }
  for (const p of g.shots)
    if (p.source.team !== a.team && visible(p)) shots.push({ x: p.x, y: p.y + 10, vx: p.vx, vy: p.vy });
  const { latency, jitter, interval, miss } = m.profile;
  const due = g.tick + latency + Math.floor(m.draw() * (jitter + 1));
  m.next = g.tick + interval;
  if ((zones.length || shots.length) && m.draw() < miss) return;
  m.queue.push({
    tick: g.tick,
    due,
    clock: g.clock,
    enemies,
    zones,
    shots,
    stones:a.style==='adaptive' ? g.physics?.read().filter(p=>p.appearance==='stone'&&!p.flying&&visible(p)) : undefined,
    prop:g.physics?.observe(a,g.collision.isSolidAt),
    allies: squadSnapshot(g, a, visible),
    parried: a.meta.parry?.until >= g.clock ? a.meta.parry.id : null,
  });
}
function danger(frame, p, age) {
  let score = 0;
  for (const z of frame.zones) {
    if (z.shape === 'aim') {
      for (const o of z.origins) {
        const x = p.x - o.x,
          y = p.y - 10 - o.y,
          c = Math.cos(o.angle),
          s = Math.sin(o.angle);
        if (x * c + y * s > 0 && Math.abs(x * s - y * c) < 15) score += 55;
      }
    } else if (D.wildContact(z, p)) {
      // Even when one step cannot escape a slam, prefer progress toward its nearest safe edge.
      const d = distance(z, p);
      const depth =
        z.shape === 'disk' ? z.radius - d : z.shape === 'ring' ? Math.min(d - z.inner, z.radius - d) : 0;
      score += 100 + 2 * Math.max(0, depth);
    } else if (z.shape === 'disk' && distance(z, p) < z.radius + 4) score += 20;
  }
  for (const s of frame.shots) {
    const t = Math.max(
      age,
      Math.min(age + 0.4, ((p.x - s.x) * s.vx + (p.y - s.y) * s.vy) / (s.vx * s.vx + s.vy * s.vy || 1)),
    );
    if (Math.hypot(p.x - s.x - t * s.vx, p.y - s.y - t * s.vy) < 15) score += 85;
  }
  return score;
}

// Sweep the arena when a pillar hides all opponents. Search uses only the map,
// our own position and the last observation, never live hidden actor locations.
function searchPoint(g, a, m) {
  const { origin, width, height, blocked } = g.map;
  const current = m.search ?? origin;
  m.searchUntil ??= g.clock + 4 * D.SIMULATION_HZ;
  if (distance(a, current) > 20 && g.clock < m.searchUntil) return current;
  const dx = Math.min(width / 4, 128),
    dy = Math.min(height / 3, 112);
  const offsets = [
    [dx, dy],
    [dx, -dy],
    [-dx, -dy],
    [-dx, dy],
    [0, 0],
  ];
  m.sector ??= a.id % 4;
  m.searchUntil = g.clock + 4 * D.SIMULATION_HZ;
  for (let n = 0; n < offsets.length; n++) {
    const i = m.sector++ % offsets.length;
    const [x, y] = offsets[i];
    const point = { x: origin.x + x, y: origin.y + y, id: -1 - i };
    if (!blocked(point.x, point.y, 6) && distance(a, point) > 20) {
      m.search = point;
      return point;
    }
  }
  return origin;
}

function plan(g, a, m, frame) {
  const { tick, enemies } = frame;
  const plan = selectPlan(a, frame);
  const b = plan?.b;
  const punish = b && (frame.parried === b.id || b.opening) && a.tactic;
  const guard = a.tactic && b?.shield === 'parry';
  if (b) {
    m.last = b;
    m.seen = tick;
  }
  const age = (g.clock - frame.clock) / D.SIMULATION_HZ;
  const risk = (p) => danger(frame, p, age);
  const present = risk(a);
  const stage = a.combo;
  const bow = a.weapon.family === 'bow';
  const reach = bow
    ? 140
    : D.weaponStage(a.weapon, stage).reach * a.weapon.reach * (stage === 2 ? 44 : 36) - 4;
  const low = a.hp / a.maxHp < 0.32;
  const goal = b ?? (tick - m.seen < 60 ? m.last : null);
  const retreat=!present && b && !plan.protect && !a.shield && !a.combo && !bow && !frame.prop &&
    frame.stones?.length && chars.stoneRetreat(a,b,frame.stones,(from,to)=>g.map.clear(from,to,5)&&!risk(to));
  const move = retreat ? {point:retreat,reason:'lureStone'} : !present && formation(a, frame, plan, g.map, risk, reach);
  const destination = move?.point ?? (plan?.protect ? intercept(plan) : (goal ?? searchPoint(g, a, m)));
  const direction = g.map.clear(a, destination, 5) ? destination : g.map.waypoint(a, destination, g.tick);
  const preferred = !move && goal && direction === goal ? (bow ? 98 : reach * 0.72) : 0;
  const ideal = (p) => Math.abs(distance(p, direction) - preferred);
  const close = bow && b && distance(a, b) < (low ? 80 : 52);
  const canHit = b && distance(a, b) <= reach && a.attackCd <= 1 / D.SIMULATION_HZ;
  const choices = [{ action: 'wait', dx: 0, dy: 0, value: -present }];
  if (canHit && !guard) {
    const base = D.weaponStage(a.weapon, stage);
    const [fx, fy] = D.DIR_VEC[facing(b.x - a.x, C.targetCenterY(b.y, b.kind === 'goblin_king') - a.y + 10)];
    const lunge =
      C.swingLunge(base.lunge, a.weapon.speed, 1 / D.SIMULATION_HZ) *
      Math.ceil((base.hitAt * D.SIMULATION_HZ) / a.weapon.speed);
    const landing = { x: a.x + fx * lunge, y: a.y + fy * lunge };
    const predicted = m.profile === profiles.novice ? present : Math.max(present, risk(landing));
    choices.push({
      action: 'attack',
      dx: 0,
      dy: 0,
      value: 34 + (stage === 2 ? 7 : 0) - (close ? 25 : 0) - predicted * 1.4,
    });
  }
  const stride =
    !move && (goal || present) ? a.speed * 0.45 : Math.min(a.speed * 0.45, distance(a, direction));
  for (let i = 0; i < 8; i++) {
    const dx = Math.cos((i * Math.PI) / 4),
      dy = Math.sin((i * Math.PI) / 4);
    const point = { x: a.x + dx * stride, y: a.y + dy * stride };
    if (!g.map.clear(a, point, 5)) continue;
    const halfway = { x: (point.x + a.x) / 2, y: (point.y + a.y) / 2 };
    const value =
      ideal(a) -
      ideal(point) -
      risk(point) -
      (!present ? risk(halfway) : 0) +
      (m.dx * dx + m.dy * dy) * 2 +
      (close ? (distance(point, b) - distance(a, b)) * 0.65 : 0);
    choices.push({
      action: present ? 'evade' : close ? 'retreat' : goal ? 'approach' : 'search',
      dx,
      dy,
      value,
    });
  }
  let next = choices.sort((x, y) => y.value - x.value)[0];
  if (move) {
    const step = choices.find((c) => (c.dx || c.dy) && c.value > 0);
    if (step) next = step;
  }
  const response = defense(a, frame, age, next, g.map);
  if (response) next = response;
  else if (move && (next.dx || next.dy)) next.action = move.reason;
  else if (!present && guard) next = { action: 'bait', dx: 0, dy: 0 };
  else if (!present && punish && canHit) next = { action: 'attack', dx: 0, dy: 0 };
  else if (!present && b) {
    // Free, reachable objects compete with closing for a melee strike.
    // Defending, completing a combo and obeying formation have priority.
    const sample=frame.prop;
    const use=sample && !canHit && !a.shield && !a.buffered && a.recoverT<=1/D.SIMULATION_HZ &&
      g.physics.observe(a,g.collision.isSolidAt)?.id===sample.id &&
      g.physics.planProp(sample,b,g.collision.isSolidAt);
    if(use && use.damage>=4)next={action:use.action,dx:0,dy:0};
    else {
      const leap = leapPlan(g, a, b, reach, risk);
      const cast = leap ? undefined : offense(a, b, distance(a, b), reach);
      if (leap) next = leap;
      if (cast) next = { action: cast, dx: 0, dy: 0 };
    }
  }
  const reason =
    move && next.action === move.reason
      ? move.reason
      : guard
        ? 'bait'
        : punish && next.action === 'attack'
          ? 'punish'
          : plan?.reason;
  if ((a.tactic || a.style) && reason && (reason !== m.reason || a.meta.target !== b?.id))
    g.event('tactic', a, b, reason);
  m.reason = reason;
  if (a.meta.target !== b?.id) {
    a.meta.target = b?.id;
    g.event('target', a, b);
  }
  if (next.action !== m.action || next.action === 'attack') {
    g.event('decision', a, b, { action: next.action, observed: tick, delay: g.tick - tick, risk: present });
  }
  m.action = next.action;
  m.dx = next.dx;
  m.dy = next.dy;
  m.hold = !!next.hold;
  if (next.action === 'attack') {
    const angle = ((2 * m.draw() - 1) * m.profile.error * Math.PI) / 180;
    const dx = b.x - a.x,
      dy = C.targetCenterY(b.y, b.kind === 'goblin_king') - a.y + 10;
    return {
      action: 'attack',
      aim: {
        ...b,
        x: a.x + dx * Math.cos(angle) - dy * Math.sin(angle),
        y: b.y + dx * Math.sin(angle) + dy * (Math.cos(angle) - 1),
      },
    };
  }
  if(next.action==='kick'||next.action==='throw')return {action:next.action,aim:b};
  if (next.action === 'jump') return { action: 'jump', aim: b };
  if (next.action === 'rewrite' || a.skillSlots.includes(next.action))
    return { action: next.action, aim: b, x: m.dx, y: m.dy, hold: m.hold };
}

function ready(a, id) {
  if (a.locked?.includes(id)) return false;
  return (
    (id === 'rewrite' ? a.brush : a.skillSlots.includes(id)) &&
    !a.shield &&
    !a.pending &&
    !a.dash &&
    a.leap == null &&
    a.recoverT <= 1 / D.SIMULATION_HZ &&
    a.mp >= D.ACTIVE_SKILL_BY_ID[id].mp &&
    a.fighter.cooldown(id) <= 1 / D.SIMULATION_HZ
  );
}

export function offense(a, b, d, reach) {
  if (!b || a.attackT > 0 || a.buffered) return;
  if (a.tactic && a.combo && d <= reach) return;
  for(const id of a.skillSlots)if(D.isPattern(id)&&ready(a,id)&&d<=120&&(id!=='halo'||d>=45))return id;
  if (ready(a, 'stone') && d>=35 && d<=80) return 'stone';
  if (ready(a, 'frost') && d < D.FROST_RADIUS) return 'frost';
  if (ready(a, 'rewrite') && !a.barrierT && d < 65) return 'rewrite';
  if (ready(a, 'jump_slash') && d > reach && d < 86) return 'jump_slash';
  if (ready(a, 'gust') && d > reach && d < 108) return 'gust';
  if (ready(a, 'fire') && d >= Math.min(60, reach) && d < 160) return 'fire';
  if (a.combo !== 0) return;
  if (ready(a, 'crescent') && d < 54 && (a.attackStage === 2 || d > reach)) return 'crescent';
  if (ready(a, 'starlight') && d < 50 && a.starlightCharges === 0) return 'starlight';
  if (ready(a, 'fire') && d < 48 && a.attackStage === 2) return 'fire';
}

// Only visible, delayed tells can trigger a defense. The shield is useful
// only near the attacker. A retreat must have space along its entire path.
function defense(a, frame, age, next, map) {
  const still = { dx: 0, dy: 0 };
  if (a.invulnT > 0) return;
  const threats = frame.zones
    .filter((z) => z.shape !== 'aim' && z.eta > age && D.wildContact(z, a))
    .sort((x, y) => x.eta - y.eta);
  const threat = threats[0];
  const incoming = frame.shots.length && danger({ zones: [], shots: frame.shots }, a, age) > 0;
  if (!threat && !incoming) return;
  if (a.shield) return { action: 'hold', hold: true, ...still };
  const source = frame.enemies.find((b) => b.id === threat?.source);
  const eta = threat ? threat.eta - age : 0;
  if (ready(a, 'parry') && source && distance(a, source) < 58) {
    if (a.mind.profile === profiles.novice && eta < 0.45) return { action: 'parry', hold: true, ...still };
    if (eta <= 0.18) return { action: 'parry', hold: threats.length > 1, ...still };
    return { action: 'brace', ...still };
  }
  if (ready(a, 'dodge')) {
    const dx = next.dx,
      dy = next.dy;
    if (eta > 0.27) return { action: 'brace', ...still };
    if ((dx || dy) && map.clear(a, { x: a.x + dx * 36, y: a.y + dy * 36 }, 5))
      return { action: 'dodge', dx, dy };
  }
  if (ready(a, 'starlight') && eta > 0.14 && !a.starlightCharges) return { action: 'starlight', ...still };
  if (ready(a, 'parry') && incoming) return { action: 'parry', hold: true, ...still };
}

// Buffer only after a real contact. The shared command decides when a
// follow-up can start, including recovery on misses and finishers.
export function humanInput(g, a) {
  const m = a.mind;
  if (g.tick >= m.next) sample(g, a, m);
  let frame;
  while (m.queue[0]?.due <= g.tick) frame = m.queue.shift();
  if (frame && a.style === 'adaptive') remember(m, frame);
  if (m.air) return airInput(g, a);
  if (a.attackT > 1 / D.SIMULATION_HZ) {
    if (frame && a.skillSlots.length && a.attackStage < 2 && a.contactAt != null && !a.buffered) {
      const b = frame.enemies.find((v) => v.id === a.meta.target);
      const age = (g.clock - frame.clock) / D.SIMULATION_HZ;
      if (a.tactic && b) {
        const stage = D.weaponStage(a.weapon, a.attackStage + 1);
        const unsafe =
          b.shield === 'parry' ||
          frame.zones.some(
            (z) =>
              z.eta > age &&
              z.shape !== 'aim' &&
              z.eta - age < a.attackT + stage.dur / a.weapon.speed &&
              D.wildContact(z, b),
          );
        if (unsafe) return;
        if (
          distance(a, b) <
            (a.weapon.family === 'bow'
              ? 140
              : stage.reach * a.weapon.reach * (a.attackStage === 1 ? 44 : 36)) &&
          !danger(frame, a, age)
        ) {
          g.event('tactic', a, b, 'chain');
          return { action: 'attack', aim: b };
        }
        return;
      }
      if (b && distance(a, b) < 48 && !danger(frame, a, age)) return { action: 'attack', aim: b };
    }
    return;
  }
  if (a.pending || a.leap != null || a.dash) return;
  if (frame && g.tick - frame.tick <= m.profile.latency + m.profile.jitter) {
    const command = plan(g, a, m, frame);
    if (command) return command;
  }
  return { x: m.dx, y: m.dy, hold: m.hold };
}
