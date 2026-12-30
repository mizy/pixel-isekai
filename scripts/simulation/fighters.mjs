import {
  hurtFeedback,
  hammerContact,
  contactFeedback,
  createFighter,
  createCpuArena,
  chars,
  combat as C,
  data as D,
} from './rules.mjs';
import { distance } from './arena.mjs';

export function battleHost(g) {
  const monsters = chars.createMonsterRoster(createCpuArena(1024 * 128));
  const collision = { moveWithCollision: g.map.move, isSolidAt: (x, y) => g.map.blocked(x, y, 0) };
  const reserved = new Map();
  function capacity(n) {
    for (const [actor, isPending] of reserved) if (actor.dead || !isPending()) reserved.delete(actor);
    return g.shots.length + reserved.size + n <= 1024;
  }
  function bind(a) {
    if (!a.human) {
      monsters.attach(a);
      return;
    }
    const sync = () => Object.assign(a, a.fighter.read());
    const note = (kind, value) => g.event(kind, a, g.units[a.meta.target], value);
    a.fighter = createFighter(a, {
      physics:g.physics,physicsOwner:a.id,
      rng: g.rng,
      activeMonsters: () => g.units.filter((b) => g.enemy(a, b)),
      activeCollision: () => collision,
      damageMonster(b, amount, source, opts) {
        sync();
        return g.hit(a, b, amount, opts, source);
      },
      entities: {
        canSpawnProjectiles: capacity,
        reserveFire(pending) {
          if (!capacity(1) || reserved.has(a)) return false;
          reserved.set(a, pending);
          return true;
        },
        spawnProjectiles(n, make) {
          return capacity(n) ? Array.from({ length: n }, (_, i) => make(i)) : null;
        },
        monsterActions: (b) => monsters.actions(b),
      },
      flight: {
        append(...batch) {
          for (const shot of batch) g.launch(a, shot);
        },
        retain(keep) {
          g.shots = g.shots.filter((p) =>
            keep({ ...p, owner: p.source.team === a.team ? 'player' : 'enemy' }),
          );
        },
      },
      onSwing: (stage) => note('swing', stage),
      onRelease: (id) => note('release', id),
      spawnSlashArc(x, y, angle, radius, sweep, color, accent, maxT, kind = 'arc', reverse = false) {
        note('arc', { x, y, angle, radius, sweep, color, accent, maxT, kind, reverse });
      },
      addShake(magnitude, seconds, angle = 0) {
        note('shake', { magnitude, seconds, angle });
      },
      audio: { play: (key) => note('sound', key), battle: (cue) => note('battle', cue) },
    });
    sync();
  }
  function hit(a, b, raw, options = { kb: 0 }, source = 'sword', projectile = false) {
    if (!g.enemy(a, b)) return null;
    if (!Number.isFinite(raw) || raw <= 0) throw Error('Invalid damage');
    let hammer = a.kind === 'goblin_king' && !projectile;
    const sword = source === 'sword' && a.human;
    if (sword) raw += a.fighter.swordBonus();
    let dmg;
    if (b.human) {
      const guard = b.shield === 'guard';
      const receipt = b.fighter.receive(raw, projectile ? null : a);
      Object.assign(b, b.fighter.read());
      if (!receipt) return null;
      if (receipt.kind === 'parry') {
        b.meta.parry = { id: a.id, until: g.clock + 18 };
        g.event('parry', b, a);
        return null;
      }
      if (receipt.kind === 'absorbed' || receipt.impact.kind !== 'hurt') {
        const shield = receipt.kind === 'absorbed' ? 'barrier' : receipt.impact.kind;
        g.event('block', b, a, shield);
        g.event('sound', b, a, shield === 'barrier' ? 'explode' : 'shield');
        return null;
      }
      dmg = receipt.damage;
      if (receipt.restored) {
        hammer = false;
        b.stats.healing += receipt.restored;
        g.event('heal', b, b, receipt.restored);
      }
      if (guard) g.event('guard', b, a, dmg);
      b.dead = b.hp <= 0;
    } else {
      const before = b.hp;
      const { amount, impact } = C.resolveMonsterHit(b, a, source, raw, options);
      const feedback = contactFeedback({ ...impact, physical:options.physical, source, surface: D.contactSurface(b), x: b.x, y: b.y });
      const receipt = monsters.damage(b, amount, { ...impact, collision, launch: options.launch });
      if (!receipt) return null;
      if (!hammer) g.event('arc', a, b, feedback.arc);
      if (hammer) g.event('battle', a, b, { ...feedback.audio, heavy: true });
      else g.event(typeof feedback.audio === 'string' ? 'sound' : 'battle', a, b, feedback.audio);
      dmg = Math.min(receipt.damage, before);
      if (receipt.lethal) monsters.defeat(b, true);
    }
    if (dmg > 0 && a.human && options.practice) {
      a.fighter.practiceHit(options.practice);
      const flourish = sword && a.fighter.weaponContact(options.practice, b, b.dead);
      if (flourish) for (const arc of flourish.arcs) g.event('arc', a, b, arc);
    }
    if (hammer) {
      const { arc, shake } = hammerContact(a, b);
      g.event('arc', a, b, arc);
      g.event('shake', a, b, shake);
    }
    if (sword && !b.dead) a.fighter.swordContact(b, dmg);
    b.stats.taken += dmg;
    a.stats.damage += dmg;
    a.stats.hits++;
    g.event(options.crit ? 'crit' : 'hit', a, b, dmg);
    if (b.human) {
      g.event('battle', a, b, hurtFeedback(!projectile && D.contactSurface(a).massive));
      if (b.dead) g.event('sound', b, a, 'death');
    }
    if (b.dead) {
      a.stats.kills++;
      b.meta.defeated = g.tick;
      g.event('death', a, b);
      if (b.fieldBoss === D.STUDIO.gallery.boss) {
        for (const echo of g.units) {
          if (!echo.echo || echo.parent !== b.id || echo.dead) continue;
          monsters.defeat(echo, true);
          echo.meta.defeated = g.tick;
          g.event('dismiss', b, echo);
        }
      }
    }
    return dmg;
  }
  function step(a, command = {}) {
    const { aim, action } = command;
    const before = { x: a.x, y: a.y };
    const isJump = action === 'jump' || action === 'jump_attack';
    const result = a.fighter.step(
      1 / D.SIMULATION_HZ,
      isJump ? command : { ...command, target: aim && g.units[aim.id] },
    );
    Object.assign(a, a.fighter.read());
    a.stats.distance += distance(before, a);
    if ((action === 'kick' || action==='throw') && result === 'accepted') g.event(action, a, g.units[a.meta.target]);
    else if (action === 'jump' && result === 'accepted') g.event('jump', a, null);
    else if (action === 'jump_attack' && result === 'accepted')
      g.event('jump_attack', a, g.units[a.meta.target]);
    else if (result === 'accepted') g.event('skill', a, g.units[a.meta.target], action);
    if (result && result !== 'accepted') g.event('rejected', a, null, { id: action, result });
  }
  function dispose() {
    for (const a of g.units) {
      if (a.practice) a.stats.contribution=a.fighter.contribution();
      a.fighter?.dispose();
    }
    reserved.clear();
    monsters.releaseAll();
  }
  return { monsters, capacity, bind, collision, hit, step, dispose };
}
