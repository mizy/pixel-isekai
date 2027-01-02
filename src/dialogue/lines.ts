import {
  residentLines,
  type LineCatalog,
  type LineCue,
  type LineWeights,
  type LifeBinding,
  type LifeProfile,
} from '../data';

type Speaker = Pick<LifeProfile, 'seed' | 'sociability' | 'curiosity'> & Pick<LifeBinding, 'voice'>;
export function lineWeights(id: string, p?: Speaker, catalog: LineCatalog = residentLines): LineWeights {
  if (catalog.bindings[id]) return catalog.bindings[id];
  const voice = p?.voice ?? 'plain';
  const weights: Record<string, number> = {
    common: 25,
    plain: 10,
    warm: Math.round((p?.sociability ?? 50) * 0.35),
    brief: Math.round((100 - (p?.sociability ?? 50)) * 0.35),
    curious: Math.round((p?.curiosity ?? 50) * 0.3),
  };
  for (const key of ['weather', 'memory']) if (catalog.banks.some((b) => b.key === key)) weights[key] = 10;
  weights[voice] += 25;
  return Object.freeze(Object.fromEntries(Object.entries(weights).filter(([, w]) => w > 0)));
}
function random(key: string) {
  let n = 2166136261;
  for (const c of key) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function createLinePicker(catalog: LineCatalog = residentLines) {
  const index = new Map(catalog.banks.map((b) => [b.key, b]));
  const recent = new Map<string, string[]>();
  const counts = new Map<string, number>();
  function candidates(id: string, cue: LineCue, p?: Speaker, context: readonly LineCue[] = []) {
    const options: { cue: LineCue; key: string; name: string; weight: number; lines: readonly string[] }[] = [];
    for (const [key, weight] of Object.entries(lineWeights(id, p, catalog))) {
      const b = index.get(key);
      if (!b || weight <= 0 || (b.owner && b.owner !== id)) continue;
      const selected = context.find((c) => b.lines[c]?.length) ?? cue;
      const lines =
        selected !== cue && b.lines[cue]?.length ? [...b.lines[selected]!, ...b.lines[cue]!] : b.lines[selected];
      if (lines?.length) options.push({ cue: selected, key, name: b.name, weight, lines });
    }
    if (!options.length) {
      const b = index.get(cue === 'witness' ? 'memory' : 'common');
      if (b?.lines[cue]?.length) options.push({ cue, key: b.key, name: b.name, weight: 1, lines: b.lines[cue] });
    }
    return options.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  }
  function pick(id: string, cue: LineCue, p?: Speaker, context: readonly LineCue[] = []) {
    const options = candidates(id, cue, p, context);
    if (!options.length) return;
    const seq = id + '/' + cue;
    const tick = counts.get(seq) ?? 0;
    counts.set(seq, tick + 1);
    const seed = [p?.seed ?? 0, seq, tick].join('/');
    const history = recent.get(id) ?? [];
    const fresh = options.map((o) => ({ ...o, lines: o.lines.filter((text) => !history.includes(text)) }));
    // Prefer new lines within each bank, then relax the oldest exclusion.
    for (const [i, option] of fresh.entries()) {
      if (option.lines.length) continue;
      const original = options[i].lines;
      const oldest = history.find((text) => original.includes(text));
      if (oldest) option.lines = [oldest];
    }
    const pool = fresh.some((o) => o.lines.some((t) => t !== history.at(-1)))
      ? fresh.filter((o) => o.lines.some((t) => t !== history.at(-1)))
      : fresh;
    let target = random(seed + '/bank') * pool.reduce((s, b) => s + b.weight, 0);
    const bank = pool.find((b) => (target -= b.weight) < 0) ?? pool[pool.length - 1];
    const phrases = new Set(history.flatMap((t) => t.split(/[，。？！]/)).filter((t) => t.length >= 4));
    const varied = bank.lines.filter((t) => !t.split(/[，。？！]/).some((part) => phrases.has(part)));
    const lines = varied.length ? varied : bank.lines;
    const text = lines[Math.floor(random(seed + '/line') * lines.length)];
    recent.set(id, [...history.filter((t) => t !== text).slice(-7), text]);
    const actual = index.get(bank.key)!.lines[bank.cue]?.includes(text) ? bank.cue : cue;
    return Object.freeze({ text, bank: bank.key, cue: actual });
  }
  return Object.freeze({
    pick,
    candidates,
    reset() {
      recent.clear();
      counts.clear();
    },
  });
}
