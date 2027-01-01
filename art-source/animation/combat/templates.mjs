import { breakthrough } from './sword/breakthrough.mjs';
import { starfall } from './sword/starfall.mjs';
import { pursuit } from './sword/pursuit.mjs';

// Vite uses this same manifest for the offline compiler and Studio's timing controls.
export function registerForms(batch) {
  const forms = { breakthrough, pursuit, starfall };
  for (const [file, form] of Object.entries(batch)) {
    const id = file.split('/').at(-1).slice(0, -5);
    if (
      !/^[a-z][a-z0-9_-]*$/.test(id) ||
      ['base', 'heavy', 'neutral', 'fire', 'frost'].includes(id) ||
      Object.hasOwn(forms, id)
    )
      throw Error('招式 ID 重复或非法 ' + id);
    if (!form.name || !Array.isArray(form.steps) || !form.steps.length) throw Error('空招式 ' + id);
    for (const { name, keys, dur, hitAt, trait, distance } of form.steps) {
      if (
        !name ||
        !Number.isFinite(dur) ||
        !(hitAt > 0 && hitAt < dur) ||
        !Number.isFinite(distance) ||
        !Number.isFinite(trait?.hold) ||
        trait.hold < 0 ||
        keys?.[0]?.[0] !== -1 ||
        keys.at(-1)[0] !== 1 ||
        !keys.some((k) => k[0] === 0) ||
        keys.some((k, i) => k.length !== 15 || !k.every(Number.isFinite) || (i && k[0] <= keys[i - 1][0]))
      )
        throw Error('招式关键帧或时序不完整 ' + id);
    }
    forms[id] = form;
  }
  return Object.freeze(forms);
}
export const templates = registerForms(
  import.meta.glob('./sword/*.json', { eager: true, import: 'default' }),
);
