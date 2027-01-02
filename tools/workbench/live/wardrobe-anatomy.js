import { bodyVariants } from '../../../src/assets/index.ts';
import { data, image } from './controls.js';

const groups = { legs: '腿型', arms: '手臂', torso: '躯干', head: '头型' };
export const views = ['down', 'se', 'right', 'ne', 'up'];

function group(name) {
  if (name.endsWith('Shorts')) return 'shorts';
  if (name === 'head') return 'head';
  if (/Arm|Forearm|Hand/.test(name)) return 'arms';
  if (/^(far|near)/.test(name)) return 'legs';
  return 'torso';
}
const side = (name) => name.match(/^(near|far)/)?.[0] ?? '';
const joint = (view, key) => view.bones[key].xy;
const span = (view, key) => joint(view, 'near' + key)[0] - joint(view, 'far' + key)[0];

// F0 uses a single leg and a combined forearm/hand. Keep each donor chain
// intact, then match its two endpoints in the target's paint order.
function place(ctx, source, target, part, which) {
  const limb = which !== '';
  const [start, end] = {
    legs: ['Hip', 'Sole'],
    shorts: ['Hip', 'Knee'],
    arms: ['Shoulder', 'Grip'],
    head: ['neck', 'crown'],
    torso: ['neck', 'root'],
  }[part];
  const opposite = limb && span(source, start) * span(target, start) < 0;
  const donor = opposite ? (which === 'near' ? 'far' : 'near') : which;
  const [x, y] = joint(source, donor + start),
    [u, v] = joint(source, donor + end);
  const [a, b] = joint(target, which + start),
    [c, d] = joint(target, which + end);
  const sy = (d - b) / (v - y);
  let sx = sy;
  if (part === 'torso' && Math.abs(span(source, 'Shoulder')) > 1)
    sx = Math.abs(span(target, 'Shoulder') / span(source, 'Shoulder'));
  ctx.translate(a, b);
  ctx.transform(sx, 0, (c - a - (u - x) * sx) / (v - y), sy, 0, 0);
  ctx.translate(-x, -y);
  return donor;
}
function compose(dir, host, selected) {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const target = host.views[dir],
    seen = new Set();
  function draw(part, which, donor) {
    const source = donor.views[dir];
    ctx.save();
    const origin = donor === host ? which : place(ctx, source, target, part, which);
    for (const l of source.layers) {
      if (l.overlay || group(l.name) !== part || side(l.name) !== origin) continue;
      ctx.drawImage(donor.images[dir], ...l.uv, ...l.origin, l.uv[2], l.uv[3]);
    }
    ctx.restore();
  }
  for (const layer of target.layers) {
    const part = group(layer.name),
      which = side(layer.name);
    if (layer.overlay || part === 'shorts' || seen.has(which + part)) continue;
    seen.add(which + part);
    draw(part, which, selected[part] ?? host);
    // Shorts belong with the pelvis. Swapping legs must not change underwear.
    if (part === 'legs') draw('shorts', which, selected.torso ?? host);
  }
  if (selected.head && !seen.has('head')) draw('head', '', selected.head);
  return canvas;
}

export async function anatomy(id, byId, names) {
  const choice = bodyVariants[id];
  const cache = new Map();
  function load(key) {
    if (!cache.has(key)) {
      const path = '/actor-body/' + (key === choice?.reference ? key : byId[key].reference) + '/';
      cache.set(
        key,
        Promise.all([data(path + 'rig.json'), ...views.map((d) => image(path + d + '.png'))])
          .then(([rig, ...pages]) => ({
            views: rig.views,
            images: Object.fromEntries(views.map((d, i) => [d, pages[i]])),
          }))
          .catch((e) => {
            cache.delete(key);
            throw e;
          }),
      );
    }
    return cache.get(key);
  }
  const host = await load(id);
  const original = views.map((dir) => compose(dir, host, {}));
  const panel = document.createElement('details');
  panel.open = true;
  panel.className = 'bodyParts';
  const heading = document.createElement('summary');
  heading.textContent = choice ? '素体底模 · 整套与分件' : '素体底模 · 五向静态';
  panel.append(heading);
  const variant = document.createElement('select');
  variant.add(new Option(byId[id].reference + ' · 原版', id));
  if (choice) {
    const label = document.createElement('label');
    variant.add(new Option(choice.label, choice.reference));
    variant.dataset.bodyVariant = id;
    label.append('整套底模', variant);
    panel.append(label);
  }
  const controls = {},
    status = document.createElement('small');
  status.setAttribute('role', 'status');
  const actions = document.createElement('div');
  const reset = document.createElement('button'),
    compare = document.createElement('button');
  reset.textContent = '全部还原';
  const result = { panel, frames: original, changed: false };
  let generation = 0,
    current = original,
    active = null,
    texture = null;
  function show(frames) {
    result.frames = frames;
    result.changed = frames !== original;
    result.variant = result.changed ? active : null;
    result.texture = result.variant ? texture : null;
    compare.textContent = result.changed ? '查看原型' : '查看替换';
    compare.disabled = current === original;
    result.refresh?.();
  }
  async function update() {
    const request = ++generation;
    const baseId = choice ? variant.value : id;
    const changes = Object.entries(controls).filter(([key, el]) =>
      el.value !== baseId || (key === 'head' && choice?.retainHead && baseId !== id));
    status.textContent = '正在加载部件…';
    try {
      const ref = baseId === id ? null : baseId;
      const [base, page] = await Promise.all([
        load(baseId),
        ref ? texture ?? image('/assets/' + choice.texture) : null,
      ]);
      const selected = Object.fromEntries(
        await Promise.all(changes.map(async ([key, el]) => [key, await load(el.value)])),
      );
      if (request !== generation) return;
      current = changes.length || base !== host ? views.map((dir) => compose(dir, base, selected)) : original;
      active = ref;
      if (page) texture = page;
      status.textContent = '保留骨点 · 动作和换装使用整套底模';
      show(current);
    } catch {
      if (request === generation) {
        variant.value = active ?? id;
        status.textContent = '底模资源加载失败，已保留上次画面。请重新选择或全部还原。';
      }
    }
  }
  for (const [key, title] of Object.entries(groups)) {
    const label = document.createElement('label'),
      select = document.createElement('select');
    select.dataset.anatomy = key;
    for (const [value, name] of Object.entries(names))
      if (byId[value]) select.add(new Option(byId[value].reference + ' · ' + name, value));
    if (choice && !(choice.retainHead && key === 'head')) select.add(new Option(choice.label, choice.reference));
    select.value = id;
    select.onchange = update;
    controls[key] = select;
    label.append(title, select);
    panel.append(label);
  }
  variant.onchange = () => {
    for (const [key, el] of Object.entries(controls)) {
      if (key === 'head' && choice.retainHead) continue;
      el.value = variant.value;
    }
    void update();
  };
  compare.onclick = () => show(result.changed ? original : current);
  reset.onclick = () => {
    if (choice) {
      controls.head.value = id;
      variant.value = id;
      variant.onchange();
    } else {
      for (const el of Object.values(controls)) el.value = id;
      void update();
    }
  };
  actions.append(compare, reset);
  panel.append(actions, status);
  await update();
  return result;
}
