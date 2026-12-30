import { MATERIALS, SIMULATION_HZ } from '../../data';
import type { Components, EntityId } from './components';
import { clearBodyPath, type Solid } from './ballistics';
import { physicalImpact, type PhysicalHit } from './impact';

export type Exposure = 'fire' | 'ice' | 'water' | 'shock';
export type Reaction =
  'ignite' | 'extinguish' | 'wet' | 'freeze' | 'thaw' | 'conduct' | 'burn' | 'shatter' | 'damage';
export type Pulse<A> = Readonly<{
  id: number;
  x: number;
  y: number;
  radius: number;
  effect: 'burn' | 'freeze' | 'conduct';
  credit: A;
}>;

// Reactions are bounded state transitions. No timer, random stream, render
// dependency, actor HP or skill lookup lives here.
export function createReactions<A>(
  c: Components<A>,
  notify: (ref: EntityId, reaction: Reaction) => void,
  destroy: (ref: EntityId) => void,
  blocked: Solid,
) {
  let sequence = 0;
  const pulses: Pulse<A>[] = [];
  const status = (i: number) => {
    if (!c.effects.has(i)) c.effects.set(i, { wet: false, frozen: 0, charged: false });
    return c.effects.get(i)!;
  };
  function pulse(i: number, effect: Pulse<A>['effect'], credit: A, id = ++sequence) {
    const { x, y } = c.body(i);
    pulses.push({ id, effect, credit, x, y, radius: effect === 'conduct' ? 30 : 22 });
  }
  function nearby(i: number, radius: number) {
    const from = c.body(i),
      result: EntityId[] = [];
    c.each((j) => {
      if (i === j) return;
      const to = c.body(j);
      if (Math.hypot(from.x - to.x, from.y - to.y, from.z - to.z) <= radius && clearBodyPath(from, to, blocked, 0))
        result.push(c.ref(j));
    });
    return result;
  }
  function conductor(i: number) {
    return !!c.effects.get(i)?.wet || MATERIALS[c.template(i).material].conducts;
  }
  function conduct(start: EntityId, credit: A) {
    const wave = ++sequence;
    const queue = new Set([start]);
    for (const ref of queue) {
      const i = c.slot(ref);
      if (i < 0 || !conductor(i)) continue;
      const state = c.effects.get(i);
      if (state) state.charged = false;
      pulse(i, 'conduct', credit, wave);
      for (const next of nearby(i, 36)) queue.add(next);
      notify(ref, 'conduct');
    }
  }
  function wet(ref: EntityId) {
    const i = c.slot(ref);
    if (i < 0 || c.effects.get(i)?.wet) return false;
    const next = status(i);
    const burning = !!next.fire;
    next.wet = true;
    delete next.fire;
    notify(ref, burning ? 'extinguish' : 'wet');
    return true;
  }
  function expose(ref: EntityId, element: Exposure, credit: A) {
    const i = c.slot(ref);
    if (i < 0) return false;
    const state = c.effects.get(i);
    if (element === 'shock' && conductor(i)) {
      conduct(ref, credit);
      return true;
    }
    if (element === 'water') return wet(ref);
    if (element === 'ice' && state?.wet && !state.frozen) {
      state.frozen = 3 * SIMULATION_HZ;
      pulse(i, 'freeze', credit);
      notify(ref, 'freeze');
      return true;
    }
    if (element === 'fire' && state?.wet) {
      const wasFrozen = !!state.frozen;
      state.frozen = 0;
      if (!wasFrozen) state.wet = false;
      notify(ref, wasFrozen ? 'thaw' : 'extinguish');
      return true;
    }
    if (element === 'fire' && MATERIALS[c.template(i).material].burns && !state?.fire) {
      status(i).fire = { ticks: 2 * SIMULATION_HZ, credit };
      notify(ref, 'ignite');
      return true;
    }
    return false;
  }
  function wear(ref: EntityId, amount: number, credit: A) {
    const i = c.slot(ref);
    const hp = c.integrity.get(i);
    if (i < 0 || hp === undefined || !(amount > 0)) return false;
    c.integrity.set(i, Math.max(0, hp - amount));
    if (hp > amount) {
      notify(ref, 'damage');
      return false;
    }
    const splash = c.template(i).splash ? nearby(i, 36) : [];
    destroy(ref);
    for (const target of splash) expose(target, 'water', credit);
    return true;
  }
  function impact(ref: EntityId, hit: PhysicalHit, credit: A) {
    const i = c.slot(ref);
    if (i < 0) return;
    const { damage } = physicalImpact(hit);
    if (!damage) return;
    const state = c.effects.get(i);
    if (state?.charged) conduct(ref, credit);
    const frozen = !!state?.frozen;
    if (frozen) {
      state.frozen = 0;
      notify(ref, 'shatter');
    }
    wear(ref, frozen ? damage * 2 : damage, credit);
  }
  function tick() {
    for (const [i, state] of c.effects) {
      const ref = c.ref(i);
      if (state.frozen && !--state.frozen) notify(ref, 'thaw');
      const fire = state.fire;
      if (!fire || c.slot(ref) < 0) continue;
      fire.ticks--;
      if (!fire.ticks) delete state.fire;
      if (fire.ticks % (SIMULATION_HZ / 2) === 0) {
        pulse(i, 'burn', fire.credit);
        notify(ref, 'burn');
        wear(ref, 2, fire.credit);
      }
    }
  }
  return { tick, impact, expose, wet, pulses };
}
