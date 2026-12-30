import { humanInput, offense } from './human.mjs';
import { data as D, chars, combat as C } from './rules.mjs';
import { distance } from './arena.mjs';
export const hz = D.SIMULATION_HZ,
  dt = 1 / hz;
function walk(g, a, b, sign = 1) {
  const p = sign < 0 ? b : g.map.waypoint(a, b, g.tick);
  const f = sign / (distance(a, p) || 1);
  const x = (p.x - a.x) * f,
    y = (p.y - a.y) * f;
  if (a.human) return { x, y };
  g.monsters
    .actions(a)
    .dungeonTurn(
      { kind: 'walk', dx: x * a.speed * dt, dy: y * a.speed * dt, attackCd: a.attackCd },
      dt,
      g.collision,
    );
}
function human(g, a, b, d) {
  if (a.policy === 'healer' && !a.attackT) {
    const friend = g.units
      .filter(
        (v) => !v.dead && v.team === a.team && v.hp < v.maxHp && distance(a, v) < 194 && g.map.clear(a, v),
      )
      .sort((u, v) => u.hp / u.maxHp - v.hp / v.maxHp)[0];
    if (friend) {
      if (distance(a, friend) > 65 || !g.map.clear(a, friend)) return walk(g, a, friend);
      if (g.tick >= (a.healReady ?? 0)) {
        const value = Math.min(12, friend.maxHp - friend.hp);
        if (friend.human) {
          friend.fighter.heal(value);
          Object.assign(friend, friend.fighter.read());
        } else g.monsters.actions(friend).heal(value);
        a.stats.healing += value;
        a.healReady = g.tick + hz * 2;
        a.healUntil = g.tick + Math.ceil(0.35 * hz);
        g.event('heal', a, friend, value);
        return;
      }
    }
  }
  if (g.tick < a.healUntil) return;
  if (a.policy === 'evade' && (b.castT > 0 || b.bossTelegraph > 0) && d < 69)
    return { x: (b.y - a.y) / (d || 1), y: (a.x - b.x) / (d || 1) };
  const bow = a.weapon.family === 'bow';
  const stage = a.combo,
    base = D.weaponStage(a.weapon, stage);
  const reach = bow ? 145 : Math.max(14, base.reach * a.weapon.reach * (stage === 2 ? 44 : 36) - 4);
  if (a.attackT > 0 && (!a.skillSlots.length || a.buffered || a.contactAt == null)) return;
  if (!g.map.clear(a, b)) return walk(g, a, b);
  const skill = offense(a, b, d, reach);
  if (skill) return { action: skill, aim: b };
  if (d > reach) return walk(g, a, b);
  if (a.attackCd > dt && !a.attackT) {
    if (a.policy === 'ranged' && d < reach * 0.5) return walk(g, a, b, -1);
    return;
  }
  return { action: 'attack', aim: b };
}
function king(g, a, b) {
  const s = C.stepBoss(a, b, -100, dt, false);
  if (!s) {
    walk(g, a, b);
    return;
  }
  const boss = g.monsters.actions(a).bossActions();
  if (
    s.kind === 'telegraph' &&
    s.execute &&
    a.bossMove === 'volley' &&
    !g.capacity(C.bossMoveEffect('volley', s.phase, a, b).count)
  )
    return;
  boss.activate();
  if (s.shifted) {
    boss.shift(s.phase);
    g.event('phase', a, b, s.phase);
    const before = g.units.length;
    const n = C.phaseReinforcements(g.units.filter((v) => !v.dead && v.parent === a.id).length);
    for (let i = 0; i < n; i++)
      g.summon(a, C.reinforcementPoint({ x: a.homeX, y: a.homeY }, i, g.rng.behavior()));
    boss.resetPhase(C.PHASE_RESET.bossActT, g.units.length - before);
  }
  boss.timers(s.timers);
  if (s.kind === 'telegraph') {
    boss.telegraph(s.remaining);
    if (s.execute) {
      const e = C.bossMoveEffect(a.bossMove, s.phase, a, b);
      if (e?.kind === 'slam') {
        g.event('sound', a, null, 'explode');
        for (const v of g.units)
          if (g.enemy(a, v)) {
            const dmg = C.bossMoveEffect('slam', s.phase, a, v).damage;
            if (dmg && g.map.clear(a, v)) g.hit(a, v, dmg);
          }
      }
      if (e?.kind === 'volley') {
        g.event('sound', a, null, 'fireball');
        for (let i = 0; i < e.count; i++) g.launch(a, C.volleyOrb(a, i, e.count, g.rng.combat()), e);
      }
      if (e?.kind === 'charge') {
        g.event('sound', a, null, 'slash');
        boss.startCharge(e.duration);
        a.meta.chargeHits = new Set();
      }
      boss.finishMove();
    }
    return;
  }
  if (s.kind === 'charge') {
    const { position, recovery } = C.stepCharge(a, b, g.map.width, g.map.height, dt);
    const victims = g.units.filter((v) => g.enemy(a, v) && !a.meta.chargeHits.has(v.id));
    const point = { x: a.x, y: a.y };
    g.map.move(point, position.x - a.x, position.y - a.y);
    const origin={x:a.x,y:a.y};
    boss.charge({ ...position, ...point }, false);
    g.physics.charge(origin,point,dt,{owner:a.id},g.collision.isSolidAt);
    for (const v of victims)
      if (g.map.clear(a, v)) {
        const dmg = C.stepCharge(
          { ...a, bossChargeX: 0, bossChargeY: 0 },
          v,
          g.map.width,
          g.map.height,
          0,
        ).damage;
        if (dmg) {
          g.hit(a, v, dmg);
          a.meta.chargeHits.add(v.id);
        }
      }
    if (recovery) boss.recover(recovery.bossActT);
    return;
  }
  if (s.kind !== 'act') return;
  const action = C.bossAction(a, b, dt, s.needsRoll ? g.rng.behavior() : null);
  if (action.kind === 'walk' && !g.map.clear(a, b, 5)) return walk(g, a, b);
  boss.act(action, dt, g.collision);
  if (action.kind === 'windup') g.event(action.move.bossMove, a, b);
  else if (action.attack && g.map.clear(a, b)) g.hit(a, b, action.attack.damage);
}
function monster(g, a, b) {
  const locked = a.castT > 0 || a.attackT > 0 || a.eliteWindup > 0;
  if (!locked && a.attackCd <= 0 && (distance(a, b) >= a.aggroR || !g.map.clear(a, b, 4.5))) {
    walk(g, a, b);
    return;
  }
  const decide = (t) => chars.monsterTurn(a, t, dt, g.rng, g.map.blocked);
  const turn = decide(b);
  if (!turn) return;
  // Resolve a committed area using the pre-move lock, once per opponent.
  const victims = turn.hit ? [b] : [];
  if ((a.attackT > D.MONSTER_STRIKE.contact && turn.state.attackT <= D.MONSTER_STRIKE.contact) || (a.eliteWindup > 0 && turn.state.eliteWindup === 0)) {
    for (const v of g.units) if (v !== b && g.enemy(a, v) && decide(v)?.hit) victims.push(v);
  }
  if (!a.castT && turn.state.castT > 0) g.event('lock', a, b, turn.state.castT);
  const { step, shots } = turn;
  const actions = g.monsters.actions(a);
  const before = a.attackT;
  if (!actions.worldTurn(turn, g.collision)) return;
  if (D.finishedPuppetStroke(a.fieldBoss, before, a.attackT)) g.echo(a);
  if (shots?.length && g.capacity(shots.length)) {
    for (const shot of shots)
      g.launch(a, { ...shot, owner: 'enemy', kind: a.kind === 'ruin_acolyte' ? 'shard' : 'orb', dmg: a.dmg }, shots);
    actions.emitted();
  }
  if (a.kind === 'forest_wolf' && step && distance(a, { x: a.targetX, y: a.targetY }) >= 0.1) return;
  for (const v of victims)
    if (g.map.clear(a, v)) {
      const lost = g.hit(a, v, a.dmg);
      if (lost && !a.dead && a.kind === 'chroma_leech') {
        const healed = actions.drain(lost);
        if (healed) {
          a.stats.healing += healed;
          g.event('heal', a, a, healed);
        }
      }
    }
}
function command(g, a) {
  if (a.rewrite !== undefined) {
    const rank = a.rewrite;
    a.rewrite = undefined;
    g.event('rewrite', a, null, rank);
    return { action: 'rewrite' };
  }
  if (a.input) {
    let action;
    while (a.input[a.inputIndex]?.[0] <= g.tick) {
      a.stick = a.input[a.inputIndex++];
      // A release or axis change during hit stop must not erase the queued press.
      action = a.stick[3] ?? action;
      g.event('move', a, null, a.stick.slice(1,3));
    }
    if (action) {
      const target=g.choose(a);
      const aim=target && distance(a,target)<=C.LOCK_RANGE && g.map.clear(a,target) ? target : undefined;
      a.meta.target=aim?.id;
      return {x:a.stick[1],y:a.stick[2],action,aim,hold:a.stick[4]};
    }
    if (a.stick) return { x: a.stick[1], y: a.stick[2], hold:a.stick[4] };
    return;
  }
  if (a.mind) {
    if (!g.costs) return humanInput(g, a);
    const start = performance.now();
    const input = humanInput(g, a);
    g.costs.calls++;
    g.costs.ms += performance.now() - start;
    return input;
  }
  if (a.policy === 'dummy') return;
  const old = g.units[a.meta.target];
  const b = old && g.enemy(a, old) && g.tick < a.meta.rethink ? old : g.choose(a);
  if (b !== old) {
    a.meta.target = b?.id;
    g.event('target', a, b);
  }
  if (!b) return;
  const d = distance(a, b);
  if (a.policy === 'flee' || (a.npc && a.policy === 'native')) {
    if (d < 90) return walk(g, a, b, -1);
  } else if (a.human) return human(g, a, b, d);
  else if (a.kind === 'goblin_king') king(g, a, b);
  else if (a.kind === 'eraser') {
    // An arena has no anchor. Close the gap from anchor reach to body contact.
    if (d >= 15 && d <= 22) return walk(g, a, b);
    const turn = chars.eraserTurn(a, b, b, dt),
      actions = g.monsters.actions(a);
    if (!actions.beginEraser(turn)) return;
    if (turn.touch) g.hit(a, b, a.dmg);
    if (!a.dead) actions.finishEraser(turn, g.collision);
  } else monster(g, a, b);
}
export function advance(g, a) {
  if (a.dead || a.echo) return;
  if (a.human) {
    const cmd = command(g, a);
    a.command = cmd;
    g.step(a, cmd);
    return;
  }
  g.monsters.advanceTimers(a, dt, a.kind === 'goblin_king' ? 'dungeon' : 'world');
  if (g.monsters.consumeStun(a, dt)) return;
  const x = a.x,
    y = a.y;
  command(g, a);
  a.stats.distance += Math.hypot(x - a.x, y - a.y);
}
