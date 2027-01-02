import source from './resident-lines.json';
export const lineCues = Object.freeze({
  greet: '问候',
  reply: '回应',
  refuse: '婉拒',
  eat: '进食',
  rest: '休息',
  safe: '警告',
  rain: '下雨',
  open: '营业',
  closed: '打烊',
  idle: '招呼',
  morning: '清晨',
  daylight: '日间',
  dusk: '黄昏',
  night: '夜晚',
  again: '重逢问候',
  againReply: '重逢回应',
  busyBefore: '上次对方忙',
  freeNow: '上次自己忙',
  resume: '交谈中断后重逢',
  witness: '药园目击',
});
export const lineKinds = Object.freeze({
  common: '通用',
  personality: '人格',
  job: '职业',
  personal: '专属',
  environment: '环境',
  memory: '记忆',
});
export type LineCue = keyof typeof lineCues;
export type LineBank = Readonly<{
  key: string;
  name: string;
  kind: keyof typeof lineKinds;
  owner?: string;
  lines: Readonly<Partial<Record<LineCue, readonly string[]>>>;
}>;
export type LineWeights = Readonly<Record<string, number>>;
export type LineCatalog = Readonly<{
  version: 1;
  banks: readonly LineBank[];
  bindings: Readonly<Record<string, LineWeights>>;
}>;
export function validLineCue(kind: LineBank['kind'], cue: LineCue) {
  const memory = ['witness', 'again', 'againReply', 'busyBefore', 'freeNow', 'resume'].includes(cue);
  if (memory || kind === 'memory') return memory && kind === 'memory';
  const period = ['morning', 'daylight', 'dusk', 'night'].includes(cue);
  if (kind === 'environment') return period || cue === 'rain';
  return !period && !(kind === 'common' && ['open', 'closed', 'idle'].includes(cue));
}
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const key = (x: unknown): x is string =>
  typeof x === 'string' && /^[a-z][a-z0-9_.-]{0,63}$/.test(x) && !Object.hasOwn(Object.prototype, x);
export function readLineCatalog(raw: unknown, ids?: ReadonlySet<string>): LineCatalog {
  if (
    !object(raw) ||
    raw.version !== 1 ||
    !Array.isArray(raw.banks) ||
    !object(raw.bindings) ||
    Object.keys(raw).length !== 3
  )
    throw Error('文案资产版本或结构无效');
  const banks = new Map<string, LineBank>();
  const known = (n: unknown): n is string => key(n) && (!ids || ids.has(n));
  for (const b of raw.banks) {
    if (
      !object(b) ||
      !key(b.key) ||
      banks.has(b.key) ||
      typeof b.name !== 'string' ||
      !b.name.trim() ||
      b.name.length > 32 ||
      typeof b.kind !== 'string' ||
      !Object.hasOwn(lineKinds, b.kind) ||
      !object(b.lines) ||
      Object.keys(b).some((k) => !['key', 'name', 'kind', 'owner', 'lines'].includes(k))
    )
      throw Error('文案库名称、类型或编号无效');
    if (b.kind === 'personal' ? !known(b.owner) : b.owner !== undefined) throw Error(b.name + ' 的专属角色无效');
    const lines: Partial<Record<LineCue, readonly string[]>> = {};
    for (const [cue, entries] of Object.entries(b.lines)) {
      if (
        !Object.hasOwn(lineCues, cue) ||
        !Array.isArray(entries) ||
        !entries.length ||
        entries.some(
          (t) => typeof t !== 'string' || !t.trim() || t !== t.trim() || t.length > 26 || /[\r\n]/.test(t),
        ) ||
        new Set(entries).size !== entries.length
      )
        throw Error(b.name + ' / ' + cue + ' 的文案为空、重复或超过 26 字');
      if (!validLineCue(b.kind as LineBank['kind'], cue as LineCue)) throw Error(b.name + ' 不支持事件 ' + cue);
      lines[cue as LineCue] = Object.freeze([...entries]);
    }
    if (!Object.keys(lines).length) throw Error(b.name + ' 至少保留一句文案');
    banks.set(b.key, Object.freeze({ ...b, lines: Object.freeze(lines) }) as LineBank);
  }
  if (banks.get('memory')?.kind !== 'memory' || !banks.get('memory')?.lines.witness?.length)
    throw Error('请保留药园目击转述文案');
  for (const k of ['common', 'brief', 'plain', 'warm', 'curious']) {
    if (banks.get(k)?.kind !== (k === 'common' ? 'common' : 'personality')) throw Error('缺少基础文案库 ' + k);
  }
  for (const cue of ['greet', 'reply', 'refuse', 'safe'] as const)
    if (!banks.get('common')!.lines[cue]?.length) throw Error('请保留通用' + lineCues[cue]);
  const bindings: Record<string, LineWeights> = {};
  for (const [id, weights] of Object.entries(raw.bindings)) {
    if (!known(id) || !object(weights) || !Object.keys(weights).length) throw Error(id + ' 的文案引用无效');
    for (const [k, w] of Object.entries(weights)) {
      const b = banks.get(k);
      if (!b || (b.owner && b.owner !== id) || typeof w !== 'number' || !Number.isInteger(w) || w <= 0 || w > 100)
        throw Error(id + ' 无法绑定 ' + k + '，请检查归属和权重');
    }
    bindings[id] = Object.freeze({ ...weights }) as LineWeights;
  }
  return Object.freeze({
    version: 1,
    banks: Object.freeze([...banks.values()]),
    bindings: Object.freeze(bindings),
  });
}
export const residentLines = readLineCatalog(source);
