import config from './life.json';

export const lifeTraits = Object.freeze([
  'sociability',
  'diligence',
  'caution',
  'courage',
  'curiosity',
  'kindness',
] as const);
type Traits = Record<(typeof lifeTraits)[number], number>;
export type LifeProfile = Readonly<Traits & { key: string; name: string; seed: number }>;
export const lifeActivities = Object.freeze(['work', 'eat', 'rest', 'chat'] as const);
export type LifeBinding = Readonly<{
  profile: string;
  shift: 'day' | 'night' | 'always';
  voice: 'brief' | 'plain' | 'warm';
  activities?: readonly (typeof lifeActivities)[number][];
  overrides?: Readonly<Partial<Traits>>;
}>;
export type LifeConfig = Readonly<{
  version: 1;
  profiles: readonly LifeProfile[];
  bindings: Readonly<Record<string, LifeBinding>>;
}>;
export type LifeState = Readonly<{
  hunger: number;
  energy: number;
  social: number;
  duty: number;
  food: number;
  day: number;
  cooldown: number;
  progress: number;
  action: 'work' | 'rest' | 'eat' | 'chat' | 'safe' | 'wait';
}>;
export type LifeSave = Readonly<Record<string, LifeState>>;
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
function validKey(x: unknown): x is string {
  return typeof x === 'string' && /^[a-z][a-z0-9_.-]{0,63}$/.test(x) && !Object.hasOwn(Object.prototype, x);
}
function only(row: Record<string, unknown>, keys: readonly string[]) {
  return Object.keys(row).every((k) => keys.includes(k));
}
const percent = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100;
export function readLifeConfig(raw: unknown, ids?: ReadonlySet<string>): LifeConfig {
  if (
    !record(raw) ||
    !only(raw, ['version', 'profiles', 'bindings']) ||
    raw.version !== 1 ||
    !Array.isArray(raw.profiles) ||
    raw.profiles.length > 256 ||
    !record(raw.bindings)
  )
    throw Error('无效的 AI 配置或版本');
  const profiles: LifeProfile[] = [];
  const keys = new Set<string>();
  for (const [i, p] of raw.profiles.entries()) {
    if (
      !record(p) ||
      !only(p, ['key', 'name', 'seed', ...lifeTraits]) ||
      !validKey(p.key) ||
      p.key === 'off' ||
      keys.has(p.key) ||
      typeof p.name !== 'string' ||
      !p.name.trim() ||
      p.name.length > 32 ||
      typeof p.seed !== 'number' ||
      !Number.isSafeInteger(p.seed) ||
      p.seed < 0 ||
      p.seed > 2147483647
    )
      throw Error('人格 ' + (i + 1) + ' 的编号、名称或种子无效');
    for (const k of lifeTraits) if (!percent(p[k])) throw Error(p.key + '.' + k + ' 必须为 0–100 的整数');
    keys.add(p.key);
    profiles.push(Object.freeze({ ...p }) as LifeProfile);
  }
  if (!keys.has('town')) throw Error('缺少默认人格 town');
  const bindings: Record<string, LifeBinding> = {};
  for (const [id, b] of Object.entries(raw.bindings)) {
    if (
      !validKey(id) ||
      (ids && !ids.has(id)) ||
      !record(b) ||
      !only(b, ['profile', 'voice', 'shift', 'overrides', 'activities']) ||
      typeof b.profile !== 'string' ||
      (!keys.has(b.profile) && b.profile !== 'off') ||
      !['day', 'night', 'always'].some((v) => v === b.shift) ||
      !['plain', 'brief', 'warm'].some((v) => v === b.voice)
    )
      throw Error(id + ' 的绑定无效');
    const a = b.activities === undefined ? lifeActivities : b.activities;
    if (
      !Array.isArray(a) ||
      a.length > lifeActivities.length ||
      new Set(a).size !== a.length ||
      a.some((k) => !lifeActivities.includes(k))
    )
      throw Error(id + ' 的可用行为无效');
    const o = b.overrides === undefined ? {} : b.overrides;
    if (!record(o) || !only(o, lifeTraits) || !Object.values(o).every(percent)) throw Error(id + ' 的个体参数无效');
    bindings[id] = Object.freeze({
      ...b,
      activities: Object.freeze([...a]),
      overrides: Object.freeze({ ...o }),
    }) as LifeBinding;
  }
  return Object.freeze({ version: 1, profiles: Object.freeze(profiles), bindings: Object.freeze(bindings) });
}
export const lifeConfig = readLifeConfig(config);
export function readLifeSave(raw: unknown): LifeSave | undefined {
  if (!record(raw)) return;
  const result: Record<string, LifeState> = {};
  for (const [id, r] of Object.entries(raw).slice(0, 10000)) {
    if (
      !validKey(id) ||
      !record(r) ||
      !only(r, ['hunger', 'energy', 'social', 'duty', 'food', 'day', 'cooldown', 'action', 'progress'])
    )
      continue;
    if (
      !['hunger', 'energy', 'social', 'duty', 'food', 'cooldown', 'progress'].every((k) => {
        const n = r[k];
        return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100;
      }) ||
      !Number.isSafeInteger(r.day) ||
      !Number.isInteger(r.food) ||
      Number(r.food) > 3 ||
      !['work', 'rest', 'eat', 'chat', 'wait', 'safe'].some((v) => v === r.action)
    )
      continue;
    result[id] = Object.freeze({ ...r }) as LifeState;
  }
  return Object.freeze(result);
}
