import { createCanvas, loadImage } from '@napi-rs/canvas';
import { sources } from './atoms.mjs';
import { modules, part } from './components.mjs';
import { prefabs } from './prefabs.mjs';
import { surfaces, paintSurface } from './tiles.mjs';
import { pixelAnchor, checkPart, verifyLegacySwap, checkMount, attachPart } from './assembly-contract.mjs';

const unit = 48;
const name = /^[a-z][a-z0-9-]{0,33}$/;
function check(ok, msg) {
  if (!ok) throw Error(msg);
}
function checkSize(w, h) {
  return [w, h].every((n) => Number.isInteger(n) && n >= 1 && n <= 32);
}
function meta(id, label, group, slot, level, pixels, assembly) {
  return {
    id: 'kit-' + id,
    key: id,
    label,
    group,
    slot,
    level,
    pixels,
    anchor: [Math.floor(pixels[0] / 2), pixels[1]],
    ...(assembly ? { ...pixelAnchor(assembly, pixels), assembly } : {}),
    light: '左上',
  };
}
export function verifyPart(def, item, box) {
  check(
    item && Array.isArray(box) && box.length === 4 && box.every(Number.isFinite),
    '构件未知或尺寸错误 ' + def.id,
  );
  const [x, y, w, h] = box;
  check(
    x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= def.w + 0.0001 && y + h <= def.h + 0.0001,
    '构件越界 ' + def.id + ' ' + item.key,
  );
}
export async function buildKit(plan, images, assets) {
  check(
    plan &&
      typeof plan === 'object' &&
      !Array.isArray(plan) &&
      Object.keys(plan).every((key) => ['sources', 'replace', 'modules', 'prefabs'].includes(key)),
    '构件配方字段错误',
  );
  const cache = new Map(),
    parts = new Map(),
    renders = new Map();
  async function source(path) {
    if (!cache.has(path)) cache.set(path, await loadImage(path));
    return cache.get(path);
  }
  function save(record, canvas) {
    check(!parts.has(record.key) && !images.has(record.id), '构件重复 ' + record.key);
    const { width, height } = canvas;
    const rgba = canvas.getContext('2d').getImageData(0, 0, width, height).data;
    let visible = 0;
    for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 32) visible++;
    check(visible > width * height * 0.01, '空白构件 ' + record.key);
    record.coverage = Math.round((visible * 1000) / (width * height)) / 10;
    parts.set(record.key, record);
    renders.set(record.key, canvas);
    images.set(record.id, canvas.toBuffer('image/png'));
  }
  const custom = plan.sources ?? [];
  check(Array.isArray(custom) && custom.length <= 64, '自定义分件过多');
  for (const def of [...sources(), ...custom, ...surfaces()]) {
    const { id, label, group, slot, material, mask } = def;
    check(
      [id, slot].every((s) => typeof s === 'string' && name.test(s)) &&
        [label, group, material].every((s) => typeof s === 'string' && s.length > 0),
      '分件属性错误 ' + id,
    );
    const surface = mask !== undefined;
    if (custom.includes(def)) {
      check(
        !surface &&
          typeof def.source === 'string' &&
          /^(art-source\/scene-kit-v1|public\/assets\/ai)\/[a-zA-Z0-9_/-]+\.(png|webp)$/.test(def.source),
        '分件来源错误',
      );
    }
    const img = surface ? null : await source(def.source);
    const rect = def.rect ?? [0, 0, img?.width ?? 48, img?.height ?? 48];
    check(Array.isArray(rect) && rect.length === 4 && rect.every(Number.isInteger), '切片格式错误 ' + id);
    const [x, y, w, h] = rect;
    check(
      x >= 0 &&
        y >= 0 &&
        w > 0 &&
        h > 0 &&
        w <= 2048 &&
        h <= 2048 &&
        (!img || (x + w <= img.width && y + h <= img.height)),
      '切片越界 ' + id,
    );
    const canvas = createCanvas(w, h),
      ctx = canvas.getContext('2d');
    if (surface) paintSurface(ctx, def, (key) => renders.get(key));
    else ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
    if (def.assembly) { checkPart(def.assembly); check(def.assembly.id === id && JSON.stringify(def.assembly.anchor) === JSON.stringify(def.assembly.plug), '原子挂点与anchor须统一'); }
    save({ ...meta(id, label, group, slot, 'atom', [w, h], def.assembly), material, source: def.source, rect, mask }, canvas);
  }
  const overrides = plan.replace ?? {},
    seen = new Set();
  function assemble(def, level) {
    const { id, w, h, label, group, slot = id, parts: layers } = def;
    check(
      typeof id === 'string' &&
        name.test(id) &&
        checkSize(w, h) &&
        typeof label === 'string' &&
        label &&
        Array.isArray(layers) &&
        layers.length &&
        layers.length <= 128,
      '组合定义错误 ' + id,
    );
    const canvas = createCanvas(w * unit, h * unit),
      ctx = canvas.getContext('2d');
    const nodes = layers.map(({ ref, box, swap, mount, phase }, i) => {
      const key = id + '/' + i,
        replace = Object.hasOwn(overrides, key);
      const original = parts.get(ref),
        a = replace ? parts.get(overrides[key]) : original;
      verifyPart(def, original, box);
      check(original.level !== 'prefab', '成品不可嵌入成品 ' + key);
      if (replace) {
        check(swap && a?.slot === original.slot && a.level === original.level, '不兼容的替换 ' + key);
        if (original.assembly || a.assembly) {
          if (original.level === 'atom') verifyLegacySwap(original, a);
          else { check(original.assembly && a.assembly && JSON.stringify(original.assembly) === JSON.stringify(a.assembly), '不兼容的模块替换 ' + key); }
        }
        seen.add(key);
      }
      if (mount) {
        check(['behind', 'split', 'front'].includes(phase), '挂点缺少遮挡层级 ' + key);
        check(def.assembly && a?.assembly, '挂点缺少装配协议 ' + key);
        checkMount(mount, def.assembly.logicalSize);
        const placement = attachPart(mount, a.assembly, def.assembly.logicalSize);
        const scale = canvas.width / def.assembly.logicalSize[0] / unit;
        check(placement.box.every((n, j) => Math.abs(n * scale - box[j]) < 1e-8), '挂点与盒位不一致 ' + key);
      } else if (swap && original.assembly && original.level === 'atom') check(false, '可替换原子缺少显式挂点 ' + key);
      const dest = box.map((n) => Math.round(n * unit));
      check(dest[2] && dest[3], '图层不足一像素');
      ctx.drawImage(renders.get(a.key), ...dest);
      return { ref: a.key, box: dest, swap: !!swap, depth: i, ...(mount ? { mount: mount.id, phase } : {}) };
    });
    const record = { ...meta(id, label, group, slot, level, [canvas.width, canvas.height], def.assembly), layers: nodes };
    save(record, canvas);
    return record;
  }
  const extra = plan.modules ?? [],
    more = plan.prefabs ?? [];
  check(
    [extra, more].every((v) => Array.isArray(v) && v.length <= 48),
    '组合过多',
  );
  for (const m of [...modules(), ...extra]) assemble(m, 'module');
  const all = prefabs();
  for (const [kind, label] of [
    ['path', '道路转角'],
    ['stream', '河流弯道'],
  ]) {
    all.push({
      id: kind + '-bend',
      label,
      use: 'terrain',
      w: 3,
      h: 3,
      parts: [
        part('grass', 0, 0, 3, 3),
        part(kind + '-5', 1, 0, 1, 1),
        part(kind + '-3', 1, 1, 1, 1),
        part(kind + '-10', 2, 1, 1, 1),
      ],
      ...(kind === 'path' ? { walkable: true } : {}),
    });
  }
  for (const def of [...all, ...more]) {
    const { id, label, use, w, h, door, passage, walkable } = def;
    check(
      ['house', 'terrain', 'yard', 'room', 'both'].includes(use) && !assets.some((a) => a.type === id),
      '成品用途或编号错误 ' + id,
    );
    check(
      use === 'house'
        ? door?.length === 2 && Number.isInteger(door[0]) && door[0] >= 0 && door[0] < w && door[1] === h
        : !door,
      '成品门位错误 ' + id,
    );
    if (passage)
      check(
        use === 'terrain' &&
          Array.isArray(passage) &&
          passage.length === 2 &&
          passage.every(Number.isInteger) &&
          passage[0] >= 0 &&
          passage[1] <= w &&
          passage[1] > passage[0],
        '通道错误',
      );
    if (walkable !== undefined) check(use === 'terrain' && walkable === true, '通行属性错误');
    const record = assemble(def, 'prefab');
    assets.push({ ...record, label, use, w, h, door, passage, walkable, type: id, variant: 1 });
  }
  for (const key of Object.keys(overrides)) check(seen.has(key), '替换路径不存在 ' + key);
  return Array.from(parts.values()).filter((p) => p.level !== 'prefab');
}
