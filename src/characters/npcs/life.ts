import {
  lifeConfig,
  lifeTraits,
  type LifeConfig,
  type LifeProfile,
  type LifeState,
  type LifeSave,
  type LifeBinding,
} from '../../data';
import { visible } from './intent';
import type { Blocked } from '../movement/step';

type Actor = Readonly<{ id: string; x: number; y: number }>;
type Action = LifeState['action'];
type Mind = { -readonly [K in keyof LifeState]: LifeState[K] };
type Profile = LifeProfile & LifeBinding;
const empty: readonly LifeFact[] = Object.freeze([]);
const fallback: LifeBinding = Object.freeze({ profile: 'town', shift: 'day', voice: 'plain' });
const clamp = (n: number) => Math.min(100, Math.max(0, n));
function sample(key: string) {
  let v = 2166136261;
  for (const c of key) v = Math.imul(v ^ c.charCodeAt(0), 16777619);
  return (v >>> 0) / 4294967296;
}
export function lifeProfile(id: string, config: LifeConfig = lifeConfig) {
  const binding = config.bindings[id] ?? fallback;
  const p = config.profiles.find((p) => p.key === binding.profile);
  if (!p) return;
  return Object.freeze({ ...p, ...binding, ...binding.overrides });
}
// Each field has a separate stream. Changing the batch order never resamples a sibling.
export function lifeVariant(p: LifeProfile, key: string, spread: number) {
  if (!Number.isInteger(spread) || spread < 0 || spread > 100) throw RangeError('无效的变动幅度');
  const result = { ...p };
  for (const k of lifeTraits)
    result[k] = clamp(p[k] + Math.round((sample(p.seed + '/' + key + '/' + k) * 2 - 1) * spread));
  return Object.freeze(result);
}
function initial(id: string, p: Profile, day: number): Mind {
  const value = (field: string) => Math.floor(30 * sample(p.seed + '/' + id + '/' + field));
  return {
    hunger: value('h'),
    energy: 100 - value('e'),
    social: value('s'),
    duty: 40 + value('w'),
    day,
    food: 3,
    cooldown: 0,
    progress: 0,
    action: 'wait',
  };
}
export function scoreLife(p: Profile, m: LifeState, hour: number, peer: boolean, danger: boolean) {
  const day = hour >= 7 && hour < 20;
  const shift = p.shift === 'always' || (p.shift === 'day') === day;
  const rows: { action: Action; score: number; reason: string }[] = [];
  function add(action: Action, value: number, reason = '') {
    if (action !== 'safe' && action !== 'wait' && p.activities && !p.activities.includes(action))
      reason = '未绑定该行为';
    rows.push(Object.freeze({ action, score: Math.round(value * 10) / 10, reason }));
  }
  add('safe', 200, danger ? '' : '无警报');
  add('eat', m.hunger + 25, !m.food ? '没有口粮' : m.hunger < 55 ? '尚未饥饿' : '');
  add('rest', 100 - m.energy + (shift ? 0 : 42), m.energy >= (m.action === 'rest' ? 95 : 75) ? '精力充足' : '');
  add('chat', 25 + p.sociability * 0.3 + m.social * 0.55, m.cooldown ? '交谈冷却' : !peer ? '没有可见对象' : '');
  add('work', 20 + p.diligence * 0.4 + m.duty * 0.4, !shift ? '非工作时段' : '');
  add('wait', 10);
  const ranked = rows.filter((r) => !r.reason).sort((a, b) => b.score - a.score);
  const current = ranked.find((r) => r.action === m.action);
  const best = ranked[0];
  const chosen =
    !danger &&
    current &&
    m.progress > 0 &&
    m.action !== 'wait' &&
    (m.action === 'rest' || m.action === 'eat' || m.progress < 2 || best.score < current.score + 4)
      ? current
      : best;
  return Object.freeze({ chosen: chosen.action, rows: Object.freeze(rows) });
}
export type LifeFact = Readonly<{
  id: string;
  action: Action;
  result: 'started' | 'completed' | 'refused' | 'interrupted';
  peer?: string;
  reply?: boolean;
}>;
type Pair = { a: Actor; b: Actor; time: number };
type Context = Readonly<{ day: number; hour: number; blocked: Blocked; danger: (id: string) => boolean }>;
export function createLife(config: LifeConfig = lifeConfig) {
  const profiles = new Map<string, Profile | undefined>();
  const minds = new Map<string, Mind>();
  const pairs = new Map<string, Pair>();
  const traces = new Map<string, ReturnType<typeof scoreLife>>();
  let elapsed = 0;
  let facts: LifeFact[] = [];
  let scene = -1;
  function profile(id: string) {
    if (!profiles.has(id)) profiles.set(id, lifeProfile(id, config));
    return profiles.get(id);
  }
  function restore(save?: LifeSave) {
    minds.clear();
    pairs.clear();
    traces.clear();
    facts = [];
    elapsed = 0;
    scene = -1;
    for (const [id, m] of Object.entries(save ?? {}))
      if (profile(id)) {
        const state = { ...m };
        if (state.action === 'chat') {
          state.action = 'wait';
          state.progress = 0;
        }
        minds.set(id, state);
      }
  }
  function emit(id: string, action: Action, result: LifeFact['result'], peer?: string, reply = false) {
    facts.push(Object.freeze({ id, action, result, peer, reply }));
  }
  function end(pair: Pair, success: boolean) {
    for (const n of [pair.a, pair.b]) {
      const m = minds.get(n.id)!;
      pairs.delete(n.id);
      m.cooldown = success ? 24 : 6;
      if (success) m.social = clamp(m.social - 65);
      m.action = 'wait';
      m.progress = 0;
      emit(n.id, 'chat', success ? 'completed' : 'interrupted', n === pair.a ? pair.b.id : pair.a.id);
    }
  }
  function cancel(id: string) {
    const pair = pairs.get(id);
    if (pair) {
      facts = [];
      end(pair, false);
    }
  }
  function step(actors: readonly Actor[], dt: number, c: Context, generation = 0) {
    if (!Number.isFinite(dt) || dt <= 0) return empty;
    elapsed += dt;
    if (scene === generation && elapsed + 0.00000001 < 0.5) return empty;
    facts = [];
    if (scene !== generation) {
      elapsed = dt;
      for (const pair of new Set(pairs.values())) end(pair, false);
      scene = generation;
    }
    if (elapsed + 0.00000001 < 0.5) return Object.freeze(facts);
    const time = elapsed;
    elapsed = 0;
    const active = new Map<string, Actor>();
    const cells = new Map<string, Actor[]>();
    const cell = (n: Actor, x = 0, y = 0) => [Math.floor(n.x / 52) + x, Math.floor(n.y / 52) + y].join(',');
    for (const n of actors) {
      const p = profile(n.id);
      if (!p) continue;
      active.set(n.id, n);
      const key = cell(n);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push(n);
      const m = minds.get(n.id) ?? initial(n.id, p, c.day);
      minds.set(n.id, m);
      if (c.day > m.day) {
        m.food = 3;
        m.day = c.day;
      }
      m.hunger = clamp(m.hunger + time * 0.7);
      m.social = clamp(m.social + time * (0.4 + p.sociability * 0.006));
      m.duty = clamp(m.duty + time * 0.75);
      m.cooldown = Math.max(0, m.cooldown - time);
      if (m.action !== 'rest') m.energy = clamp(m.energy - time * (m.action === 'work' ? 0.8 : 0.35));
    }
    for (const pair of new Set(pairs.values())) {
      const a = active.get(pair.a.id),
        b = active.get(pair.b.id);
      if (!a || !b || c.danger(a.id) || c.danger(b.id) || !visible(a, b, c.blocked, 52)) {
        end(pair, false);
        continue;
      }
      pair.a = a;
      pair.b = b;
      const before = pair.time;
      pair.time += time;
      if (before < 2.5 && pair.time >= 2.5) emit(b.id, 'chat', 'started', a.id, true);
      if (pair.time >= 5) end(pair, true);
    }
    function neighbor(n: Actor) {
      let best: Actor | undefined;
      let distance = 53;
      for (let x = -1; x <= 1; x++)
        for (let y = -1; y <= 1; y++) {
          for (const other of cells.get(cell(n, x, y)) ?? []) {
            if (
              other === n ||
              pairs.has(other.id) ||
              c.danger(other.id) ||
              minds.get(other.id)!.cooldown ||
              profile(other.id)?.activities?.includes('chat') === false
            )
              continue;
            const d = Math.hypot(n.x - other.x, n.y - other.y);
            if (d > distance || (d === distance && best && other.id > best.id) || !visible(n, other, c.blocked, 52))
              continue;
            best = other;
            distance = d;
          }
        }
      return best;
    }
    for (const id of [...active.keys()].sort()) {
      const n = active.get(id)!,
        m = minds.get(id)!,
        p = profile(id)!;
      if (pairs.has(id)) continue;
      const danger = c.danger(id);
      const peer = !danger && !m.cooldown && p.activities?.includes('chat') !== false ? neighbor(n) : undefined;
      const trace = scoreLife(p, m, c.hour, !!peer, danger);
      traces.set(id, trace);
      const action = trace.chosen;
      if (m.action !== action) {
        if (m.progress > 0 && m.action !== 'wait') emit(id, m.action, 'interrupted');
        m.action = action;
        m.progress = 0;
      }
      if (action === 'chat' && peer) {
        const b = minds.get(peer.id)!,
          bp = profile(peer.id)!;
        if (
          b.action === 'eat' ||
          b.action === 'rest' ||
          b.energy < 20 ||
          b.hunger >= 75 ||
          bp.kindness + bp.sociability + b.social < 95
        ) {
          m.cooldown = 8;
          m.action = 'wait';
          emit(id, 'chat', 'refused', peer.id);
          continue;
        }
        const pair = { a: n, b: peer, time: 0 };
        pairs.set(id, pair);
        pairs.set(peer.id, pair);
        if (b.progress > 0 && b.action !== 'wait') emit(peer.id, b.action, 'interrupted');
        b.action = 'chat';
        b.progress = 0;
        emit(id, 'chat', 'started', peer.id);
        continue;
      }
      if (!m.progress) emit(id, action, 'started');
      m.progress = Math.min(100, m.progress + time);
      if (action === 'rest') m.energy = clamp(m.energy + time * 6);
      if (action === 'eat' && m.progress >= 3 && m.food > 0) {
        m.food--;
        m.hunger = clamp(m.hunger - 65);
      } else if (action === 'work' && m.progress >= 8) {
        m.duty = clamp(m.duty - 25);
      } else if (action !== 'rest' || m.energy < 95) continue;
      emit(id, action, 'completed');
      m.action = 'wait';
      m.progress = 0;
    }
    return Object.freeze(facts);
  }
  function snapshot(): LifeSave {
    return Object.freeze(Object.fromEntries([...minds].map(([id, m]) => [id, Object.freeze({ ...m })])));
  }
  return Object.freeze({
    profile,
    step,
    cancel,
    restore,
    snapshot,
    explain: (id: string) => traces.get(id),
    action: (id: string) => minds.get(id)?.action,
    partner: (id: string) => {
      const pair = pairs.get(id);
      if (!pair) return;
      const { x, y } = pair.a.id === id ? pair.b : pair.a;
      return Object.freeze({ x, y });
    },
  });
}
