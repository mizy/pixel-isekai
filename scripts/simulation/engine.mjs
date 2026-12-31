import { monitor } from './diagnosis.mjs';
import { battleHost } from './fighters.mjs';
import { profiles, newMind } from './human.mjs';
import { combat as C, data as D, world, createRandomStreams } from './rules.mjs';
import { createArena, distance } from './arena.mjs';
import { catalog, createUnit, integer } from './units.mjs';
import { advance, hz, dt } from './turns.mjs';

function deploy(spec, map, rng, cat) {
  if (spec.ffa !== undefined && typeof spec.ffa !== 'boolean') throw Error('Invalid ffa');
  const list = spec.units;
  if (!Array.isArray(list) || list.length < 1) throw Error('Missing units');
  const rows = [];
  for (const s of list) {
    if (
      Object.keys(s).some(
        (k) =>
          ![
            'type',
            'team',
            'count',
            'at',
            'ai',
            'input', 'saved',
            'level',
            'gear',
            'practice',
            'guard',
            'step',
            'tactic',
            'style',
            'weapon',
            'deed',
            'refine',
            'roll',
            'affix',
            'hunt',
            'power',
            'ward',
            'skillSlots',
            'skillRanks',
            'brush',
            'slash',
            'rewrite',
          ].includes(k),
      )
    )
      throw Error('Unknown unit option');
    const count = integer(s.count ?? 1, 1, 1000, 'count');
    if (rows.length + count > 1000) throw Error('Maximum 1000 units');
    if (s.at && (!Array.isArray(s.at) || s.at.length !== 2 || !s.at.every(Number.isFinite)))
      throw Error('Invalid spawn');
    for (let i = 0; i < count; i++) {
      const team = spec.ffa ? '#' + (rows.length + 1) : s.team;
      if (typeof team !== 'string' || !team.trim() || team.length > 24) throw Error('Invalid team');
      rows.push({ s, i, team });
    }
  }
  const teams = [...new Set(rows.map((r) => r.team))];
  if (teams.length < 2) throw Error('Need at least two teams');
  const units = [];
  const placement = new Map();
  for (const { s, i, team } of rows) {
    const angle = Math.PI + (2 * Math.PI * teams.indexOf(team)) / teams.length;
    const [x, y] = s.at ?? [map.origin.x + 48 * Math.cos(angle), map.origin.y + 48 * Math.sin(angle)];
    const point = map.spot(x, y, units, !!s.at && !i, placement);
    const imitates=s.type==='faceless_puppet'||s.type==='unfinished_self';
    const hero=imitates&&rows.find(row=>row.team!==team&&row.s.type==='hero');
    const actor = createUnit(s, units.length, team, point, rng, cat,imitates?D.imitationStance(hero?.s?.saved?.equipment?.weapon ?? hero?.s?.weapon):undefined);
    if (map.studio && D.STUDIO[map.studio].boss === actor.fieldBoss) {
      actor.aggroR = D.studioChallenge(map.studio).aggroR;
      if (actor.imitation) actor.name += ' · ' + actor.imitation;
    }
    units.push(actor);
  }
  return units;
}
function record() {
  const frames = [],
    keys = [
      'x',
      'y',
      'hp',
      'dir',
      'animT',
      'moving',
      'attackT',
      'castT',
      'hurtT',
      'stunT',
      'invulnT',
      'attackCd',
      'bossActT',
      'bossSlamT',
      'barrierT',
      'attackDur',
      'hitAt',
      'target',
      'targetX',
      'targetY',
      'eliteWindup',
      'bossPhase',
      'bossMove',
      'bossTelegraph',
      'bossChargeT',
      'bossChargeX',
      'bossChargeY',
      'wildReaction',
      'reactionAge',
      'eliteCancelAge',
      'thrustResult',
      'secondPounce',
      'launchT',
      'flashT',
      'mp',
      'attackStage',
      'attackElapsed',
      'contactAt',
      'critical',
      'angle',
      'credit',
      'recoverT',
      'buffered',
      'combo',
      'shield',
      'dash',
      'leap',
      'remaining',
      'windup',
      'pending',
      'starlightT',
      'starlightCharges',
      'freeze',
      'defense',
      'defenseProgress',
      'starStaff',
      'heading',
    ];
  let last = [];
  function capture(g) {
    const full = g.tick % hz === 0,
      changes = [];
    for (const a of g.units) {
      const values = keys.map((k) => (k === 'target' ? a.meta.target : a[k]) ?? null);
      const prev = last[a.id],
        diff = [a.id];
      if (full || !prev) changes.push([a.id, values]);
      else {
        for (let i = 0; i < keys.length; i++) if (prev[i] !== values[i]) diff.push(i, values[i]);
        if (diff.length > 1) changes.push(diff);
      }
      last[a.id] = values;
    }
    const props=g.physics.read();
    frames.push({
      ...(props.length && {props}),
      clock: g.clock,
      changes,
      shots: g.shots.map((p) => [p.x, p.y, p.kind, p.source.id, p.vx, p.vy, p.element ?? null]),
    });
  }
  return { capture, keys, frames };
}
function round(spec, cat, recording, selectTarget, profile, diagnose) {
  const observer=diagnose?monitor(hz):null;
  if (Object.keys(spec).some((k) => !['map', 'seed', 'seconds', 'ffa', 'units', 'props'].includes(k)))
    throw Error('Unknown scenario option');
  const seed = integer(spec.seed ?? 1, 0, 4294967295, 'seed');
  const rng = createRandomStreams(seed);
  const map = createArena(spec.map ?? 'open', cat.region),
    units = deploy(spec, map, rng, cat);
  for (const a of units) if (Object.hasOwn(profiles, a.policy)) a.mind = newMind(a.policy, seed, a.id);
  const limit = integer(spec.seconds ?? 60, 1, 600, 'seconds') * hz;
  if (recording && units.length * (limit + 1) > 2000000)
    throw Error('Replay too large. Shorten duration or run without recording');
  const events = [],
    history = recording ? record() : null;
  const enemy = (a, b) => !b.dead && a.team !== b.team;
  const costs = profile ? { calls: 0, ms: 0 } : null;
  const props=spec.props===undefined ? (spec.map==='world'?D.WORLD_PROPS:[]) : spec.props;
  if (!Array.isArray(props) || props.length>32 || !props.every(p=>p && Object.hasOwn(D.BODIES,p.kind)
    && [p.x,p.y].every(Number.isFinite) && !map.blocked(p.x,p.y,D.BODIES[p.kind].radius)))
    throw Error('Invalid physical bodies');
  const physics=C.createBattlePhysics(props, {ground: spec.map === 'world' ? cat.region.tileKindAt : undefined});
  const g = { physics, costs, map, units, rng, enemy, tick: 0, clock: 0, shots: [], event, choose, summon, echo, launch };
  Object.assign(g, battleHost(g));
  const bodyEvents=[];
  if(recording)physics.on(fact=>bodyEvents.push({frame:g.tick,...fact}));
  function event(kind, a, b, value) {
    observer?.event(g.tick,kind,a.id,b?.id,value);
    if (recording) events.push({ tick: g.tick, kind, actor: a.id, target: b?.id, value });
  }
  // Preserve roster order for exact ties. Summons and echoes invalidate the partition.
  let indexedLength = 0;
  const opponents = new Map();
  function targets(a) {
    if (units.length < 64 || spec.ffa) return units;
    if (indexedLength !== units.length) {
      opponents.clear();
      indexedLength = units.length;
    }
    if (!opponents.has(a.team)) {
      if (opponents.size >= 8) return units;
      opponents.set(a.team, units.filter(b => b.team !== a.team));
    }
    return opponents.get(a.team);
  }
  function choose(a) {
    a.meta.rethink = g.tick + 12;
    if (selectTarget) {
      const read = ({ id, x, y, hp, maxHp, type, team, policy }) =>
        Object.freeze({ id, x, y, hp, maxHp, type, team, policy });
      const candidates = units.filter((v) => enemy(a, v));
      if (!candidates.length) return;
      const id = selectTarget(read(a), Object.freeze(candidates.map(read)), g.tick);
      if (!candidates.some((v) => v.id === id)) throw Error('Invalid strategy target');
      return units[id];
    }
    let best,
      min = Infinity;
    const candidates = targets(a);
    const nearest = a.policy !== 'weakest';
    for (const b of candidates) {
      if (nearest && (Math.abs(b.x-a.x) >= min || Math.abs(b.y-a.y) >= min)) continue;
      if (candidates === units ? !enemy(a,b) : b.dead) continue;
      const d = distance(a, b);
      const score = a.policy === 'weakest' ? b.hp + d * 0.1 : d;
      if (score < min) {
        min = score;
        best = b;
      }
    }
    return best;
  }
  function summon(a, p) {
    if (units.length >= 1024) {
      event('capacity', a, null, 'units');
      return;
    }
    const point = map.spot(p.x, p.y, units);
    const add = createUnit({ type: 'goblin' }, units.length, a.team, point, rng, cat);
    Object.assign(add, { hp: 20, maxHp: 20, dmg: 8, parent: a.id, role: 'summon', name: '哥布林亲卫' });
    g.bind(add);
    units.push(add);
    event('summon', a, add);
  }
  // A real gallery visit keeps the dead echo in the encounter until exit.
  // Retain it in the replay roster too, so later strokes cannot respawn it.
  function echo(a) {
    if (map.studio !== 'gallery' || units.some(v => v.echo && v.parent === a.id)) return;
    if (units.length >= 1024) return event('capacity', a, null, 'units');
    const {x, y, stats} = D.STUDIO_ECHO;
    const add = createUnit({ type: 'goblin', ai: 'dummy' }, units.length, a.team, {x, y}, rng, cat);
    Object.assign(add, stats, { maxHp: stats.hp, parent: a.id });
    g.bind(add);
    units.push(add);
    event('echo', a, add);
  }
  function launch(a, shot, attack = {}) {
    if (!g.capacity(1)) {
      event('capacity', a, null, 'projectiles');
      return;
    }
    g.shots.push({ trail: 0, ...shot, attack, source: a, practice:a.fighter?.shotAction(shot) });
    event('launch', a, null, shot.kind);
  }
  const sweep = C.createProjectileSweep((m) => m.id);
  function fly(p) {
    const guided =
      p.target && enemy(p.source, p.target)
        ? { x: p.target.x, y: C.targetCenterY(p.target.y, p.target.kind === 'goblin_king') }
        : null;
    const step = C.stepFlight(p, dt, guided);

    let at = Infinity,
      victim;
    for (const b of units) {
      if (!enemy(p.source, b)) continue;
      const { offset, radius } = C.projectileBody(b.kind,b.launchT);
      const t = world.contactTime(step.from, step.to, { x: b.x, y: b.y - offset }, radius);
      if (t < at) {
        victim = b;
        at = t;
      }
    }
    const prop=physics.projectileTrace(p,step.from,step.to);
    const contact = sweep.trace(
      p,
      step.to,
      null,
      () => true,
      (x, y) => map.blocked(x, y, 0),
      victim ? { id: victim.id, t: at } : null,
      prop?.t,
    );
    if(contact?.kind==='prop' && prop)
      physics.projectile(prop,p,step.velocity,{owner:p.source.id,practice:p.practice});
    if (contact?.kind === 'actor') {
      const fire = p.kind === 'fireball';
      g.hit(
        p.source,
        victim,
        p.dmg,
        { crit: p.crit, kb: fire ? 3 : 0, practice:p.practice },
        fire ? (p.element ?? 'fire') : 'sword',
        p.attack,
      );
    }
    if (contact || step.life <= 0) {
      if (p.kind !== 'arrow')
        event('sound', p.source, victim, D.SPELL_EFFECTS[p.element ?? 'fire'].impact.sound);
      return false;
    }
    Object.assign(p, step.to, step.velocity, { life: step.life, trail: step.trail });
    return p.life > 0;
  }
  let winner = null;
  try {
    units.forEach(g.bind);
    observer?.step(g);
    history?.capture(g);
    // Rotate initiative so that one input slot does not always act first.
    for (let tick = 1; tick <= limit; tick++) {
      g.tick = tick;
      if (units.some((a) => a.freeze > 0)) {
        for (const a of units)
          if (a.freeze > 0) {
            a.fighter.resume(dt);
            Object.assign(a, a.fighter.read());
          }
        history?.capture(g);
        continue;
      }
      g.clock++;
      physics.track(units,true);
      const n = units.length;
      for (let i = 0; i < n; i++) advance(g, units[(seed + tick + i) % n]);
      physics.advance(dt,units,g.collision.isSolidAt,({owner},b)=>enemy(units[owner],b),
        ({owner,practice},b,physical,damage,kb)=>{
          const a=units[owner];
          const dealt=g.hit(a,b,damage,{physical,practice,kb},'physical',true);
          if(dealt!==null)event('physical',a,b,physical);
        },({owner,practice},b,effect)=>{
          const a=units[owner];
          if(g.hit(a,b,effect.damage,{practice,kb:0,stun:effect.stun},'skill',true)!==null)
            event('reaction',a,b,effect.type);
        });
      if (g.shots.length) g.shots = g.shots.filter(fly);
      history?.capture(g);
      observer?.step(g);
      const alive = new Set(units.filter((u) => !u.dead).map((u) => u.team));
      if (alive.size <= 1) {
        winner = [...alive][0] ?? null;
        break;
      }
    }
  } finally {
    physics.dispose();
    g.dispose();
  }
  const result = {
    seed,
    ticks: g.tick,
    winner,
    reason: winner ? 'victory' : units.every((a) => a.dead) ? 'draw' : 'timeout',
    units: units.map((a) => ({
      id: a.id,
      team: a.team,
      type: a.type,
      hp: a.hp,
      defeated: a.meta.defeated,
      ...a.stats,
    })),
  };
  const measurement = costs ? { decisionCost: costs } : {};
  if (observer) measurement.diagnosis=observer.report(result);
  if (!history) return { result, ...measurement };
  const roster = units.map(
    ({
      id,
      kind,
      team,
      type,
      name,
      npc,
      portrait,
      elite,
      wolfKing,
      fieldBoss,
      echo,
      imitation,
      maxHp,
      policy,
      gear,
      practice,
      tactic,
      style,
      weapon,
      level,
      phase,
      skillSlots,
      brush,
      ranks,
      maxMp,
    }) => ({
      id,
      kind,
      team,
      type,
      name,
      npc,
      portrait,
      elite,
      wolfKing,
      fieldBoss,
      ...(echo && { echo }),
      imitation,
      maxHp,
      policy,
      gear,
      practice,
      tactic,
      style,
      weapon: weapon?.id,
      level,
      phase,
      skillSlots,
      brush,
      ranks,
      maxMp,
    }),
  );
  return {
    result,
    ...measurement,
    replay: {
      version: 1,
      hz,
      spec: structuredClone(spec),
      map: map.snapshot(),
      roster,
      events,
      ...(bodyEvents.length && {bodyEvents}),
      result,
      keys: history.keys,
      frames: history.frames,
    },
  };
}
export function createSimulator({ selectTarget } = {}) {
  const cat = catalog();
  return Object.freeze({
    residents: cat.residents.map(({ type }) => type),
    run: (spec, { replay = false, profile = false, diagnose = false } = {}) => round(spec, cat, replay, selectTarget, profile, diagnose),
  });
}
