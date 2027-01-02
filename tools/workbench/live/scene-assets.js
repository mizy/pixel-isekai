import { data, image } from './controls.js';

const levels = { atom: '原子资产', module: '组合模块', assets: '场景成品' };
const uses = { house: '建筑', terrain: '自然地貌', room: '室内家具', yard: '庭院', both: '通用物件' };
const assetPath = (id) => '/scene-data/assets/' + id;
const prefix = 'scene-batch/';
export function batchMenu(batches, requested, title, choose) {
  const select = document.getElementById('sceneBatch') ?? document.createElement('select');
  if (!batches.length) {
    select.remove();
    return;
  }
  const id = [requested, select.value].find((k) => batches.some((b) => b.id === k)) ?? batches[0].id;
  select.id = 'sceneBatch';
  select.setAttribute('aria-label', title);
  select.style.cssText = 'width:100%;margin:8px 0;font-size:13px';
  select.replaceChildren(...batches.map((b) => new Option(b.id.slice(0, 8) + ' · ' + b.label, b.id)));
  select.value = id;
  select.onchange = () => choose(select.value);
  document.getElementById('library').before(select);
  return id;
}
export async function sceneAssets(key, refresh) {
  const [batches, layouts] = await Promise.all([data('/scene-data/assets'), data('/scene-data/layouts')]);
  const [requested, level, chosen] = (key ?? '').replace(/^scene-batch\//, '').split('/');
  const id = batchMenu(batches, requested, '场景资产批次', (k) => refresh(prefix + k + '/assets'));
  if (!id) return [];
  const record = await data(assetPath(id) + '/index.json');
  const linked = layouts.find((l) => l.batch === id);
  const rows = [...(record.pieces ?? []), ...record.assets].map((asset) => {
    const layer = asset.level === 'atom' || asset.level === 'module' ? asset.level : 'assets';
    const group = asset.group ?? uses[asset.use];
    const name =
      asset.label +
      (asset.variant && record.assets.some((v) => v.type === asset.type && v.variant !== asset.variant)
        ? ' · ' + asset.variant
        : '');
    return {
      id: 'scene',
      value: 'batch-' + asset.id,
      run: prefix + id + '/' + layer + '/' + asset.id,
      builtin: true,
      ok: true,
      name,
      category: levels[layer] + ' · ' + group,
      layer,
      sceneAsset: asset,
      batch: record,
      layout: linked?.id,
    };
  });
  if (requested === id) {
    const first =
      rows.find((r) => r.sceneAsset.id === chosen) ??
      rows.find((r) => r.layer === level && r.sceneAsset.type === 'lodge') ??
      rows.find((r) => r.layer === level) ??
      rows.find((r) => r.sceneAsset.type === 'lodge') ??
      rows[0];
    if (first) first.openRequested = true;
  }
  return rows;
}

export function sceneBranch(library, groups, folded, row, search, active) {
  const label = levels[row.layer],
    group = row.category;
  const branch = (parent, key, title, opened) => {
    if (groups.has(key)) return groups.get(key);
    const block = document.createElement('details'),
      heading = document.createElement('summary');
    heading.textContent = title;
    block.open = search || (!folded.has(key) && (opened || folded.has('open/' + key)));
    heading.onclick = () => {
      if (block.open) {
        folded.add(key);
        folded.delete('open/' + key);
      } else {
        folded.delete(key);
        folded.add('open/' + key);
      }
    };
    block.append(heading);
    parent.append(block);
    groups.set(key, block);
    return block;
  };
  const parent = branch(library, label, label, active?.layer === row.layer);
  return branch(parent, group, row.sceneAsset.group ?? uses[row.sceneAsset.use], active?.category === group);
}

export function sceneLeaf(leaf, row) {
  const img = new Image();
  img.src = assetPath(row.batch.id) + '/' + row.sceneAsset.id + '.png';
  img.loading = 'lazy';
  img.width = 34;
  img.height = 32;
  img.alt = '';
  img.style.objectFit = 'contain';
  leaf.style.cssText = 'display:flex;align-items:center;gap:8px;width:100%';
  leaf.prepend(img);
  leaf.dataset.source = 'batch';
}

function element(tag, text, parent) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}
export async function scenePlayer(row, ui, panel, invalidate) {
  const v = row.sceneAsset,
    base = assetPath(row.batch.id),
    src = base + '/' + v.id + '.png';
  let pic = await image(src);
  const size = ui.range('缩放', 25, 250, 100);
  const night = ui.button('夜色', () =>
    night.setAttribute('aria-pressed', String(night.getAttribute('aria-pressed') !== 'true')),
  );
  ui.button('原尺寸', () => {
    size.value = String(Math.min(250, Math.round(100 / Math.min(1000 / pic.width, 620 / pic.height, 5))));
  });
  const png = element('a', '下载 PNG', panel);
  png.href = src;
  png.download = v.id + '.png';
  png.id = 'scenePng';
  const json = element('a', '批次清单', panel);
  json.href = base + '/index.json';
  json.download = row.batch.id + '.json';
  if (row.layout) element('a', '室内外布局', panel).href = '/map#layout/' + row.layout + '/street';
  const meta = [
    row.category,
    pic.width + ' × ' + pic.height + ' px',
    v.w ? v.w + ' × ' + v.h + ' 格' : null,
    v.door ? '门前 ' + v.door.join(', ') : null,
    v.material,
    v.slot,
    v.anchor ? '锚点 ' + v.anchor.join(', ') : null,
    v.logicalAnchor ? '逻辑锚点 ' + v.logicalAnchor.join(', ') : null,
    v.sortPoint ? '排序点 ' + v.sortPoint.join(', ') : null,
    v.assembly?.footprint ? '占地 ' + v.assembly.footprint.join(', ') : null,
    v.mask !== undefined ? '连接掩码 ' + v.mask : null,
    v.light ? v.light + '光' : null,
    v.coverage ? '有效像素 ' + v.coverage + '%' : null,
  ];
  if (v.level === 'atom') meta.push(v.source ?? '程序生成');
  if (v.level === 'module' || v.level === 'prefab') {
    inspectKit(v, row.batch, base, panel, (result) => {
      pic = result;
      png.href = pic.toDataURL();
      invalidate();
    });
  }
  return {
    source: '场景资产',
    summary: meta.filter(Boolean).join(' · '),
    paint(ctx) {
      const k = (Math.min(1000 / pic.width, 620 / pic.height, 5) * Number(size.value)) / 200;
      ctx.drawImage(pic, 270 - (pic.width * k) / 2, 170 - (pic.height * k) / 2, pic.width * k, pic.height * k);
      if (night.getAttribute('aria-pressed') === 'true') {
        ctx.fillStyle = 'rgba(13,23,78,.52)';
        ctx.fillRect(0, 0, 540, 340);
      }
    },
  };
}
function inspectKit(v, data, base, controls, apply) {
  const panel = element('div', '', controls);
  panel.id = 'sceneLayers';
  panel.style.cssText = 'width:100%;overflow-wrap:anywhere';
  const el = (tag, text, parent = panel) => element(tag, text, parent);
  const byKey = new Map(data.pieces.map((p) => [p.key, p]));
  const initial = data.plan.kit.replace ?? {};
  const changes = { ...initial },
    hidden = new Set(),
    sources = new Map();
  let pass = 0;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const candidate = (component, a, node, depth) => {
    if (a?.slot !== component?.slot || a?.level !== component?.level) return false;
    if (!component.assembly && !a.assembly) return true;
    if (!component.assembly || !a.assembly) return false;
    if (component.level !== 'atom') return same(component.assembly, a.assembly);
    const p = component.assembly, q = a.assembly;
    const definition = (data.plan.kit.modules ?? []).find((m) => m.id === node.key);
    const mount = definition?.parts?.[depth]?.mount;
    if (!mount || !mount.acceptedIds?.includes(q.id)) return false;
    return p.family === q.family && p.support === q.support && p.facing === q.facing
      && mount.family === q.family && mount.support === q.support && mount.facing === q.facing
      && same(p.logicalSize, q.logicalSize) && same(p.plug, q.plug) && same(p.footprint, q.footprint)
      && q.logicalSize.every((v,i)=>v<=mount.maxSize[i]) && q.footprint.every((v,i)=>v<=mount.maxFootprint[i]);
  };
  const candidates = (component, node, depth) => data.pieces.filter((a) => candidate(component, a, node, depth));
  const reroll = el('button', '重新组合'),
    reset = el('button', '复原');
  const download = el('a', '下载生产配方');
  download.download = v.key + '-plan.json';
  el('p', '勾选控制预览。替换共享模块会影响引用它的成品。');
  const block = el('details', '');
  el('summary', '分层审核', block);
  const tree = el('div', '', block);
  const error = (e) => {
    if (tree.isConnected) el('p', e.message);
  };
  async function compose(node) {
    if (!node.layers) {
      if (!sources.has(node.key)) {
        const img = new Image();
        img.src = base + '/' + node.id + '.png';
        sources.set(
          node.key,
          img.decode().then(() => img),
        );
      }
      return sources.get(node.key);
    }
    const c = document.createElement('canvas');
    [c.width, c.height] = node.pixels;
    const context = c.getContext('2d');
    const layers = await Promise.all(
      node.layers.map(async ({ depth, ref, box, swap }) => {
        const path = node.key + '/' + depth;
        if (hidden.has(path)) return;
        const selected = byKey.get(changes[path] ?? ref);
        if (Object.hasOwn(changes,path) && (!swap || !candidate(byKey.get(ref),selected,node,depth))) throw Error('不兼容的替换 ' + path);
        const img = await compose(selected);
        return [img, ...box];
      }),
    );
    for (const args of layers) if (args) context.drawImage(...args);
    return c;
  }
  async function update() {
    const token = ++pass;
    const plan = structuredClone(data.plan);
    plan.kit.replace = { ...changes };
    download.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(plan, null, 2));
    const result = await compose(v);
    if (token !== pass || !tree.isConnected) return;
    apply(result);
  }
  const inputs = new Map();
  function branch(node, parent) {
    for (const { ref, depth, swap } of [...node.layers].reverse()) {
      const path = node.key + '/' + depth,
        source = byKey.get(ref);
      const row = el('label', '', parent);
      row.style.margin = '6px 0';
      const box = el('input', '', row);
      box.type = 'checkbox';
      box.checked = !hidden.has(path);
      box.setAttribute('aria-label', source.label);
      box.onchange = () => {
        if (box.checked) hidden.delete(path);
        else hidden.add(path);
        renderTree();
        update().catch(error);
      };
      const thumb = new Image();
      thumb.src = base + '/' + byKey.get(changes[path] ?? ref).id + '.png';
      thumb.width = 38;
      thumb.height = 34;
      thumb.style.objectFit = 'contain';
      row.append(thumb);
      if (swap && candidates(source,node,depth).length > 1) {
        const select = el('select', '', row);
        select.setAttribute('aria-label', '替换' + source.label);
        for (const a of candidates(source,node,depth)) select.add(new Option(a.label, a.key));
        select.value = changes[path] ?? ref;
        select.onchange = () => {
          changes[path] = select.value;
          renderTree();
          update().catch(error);
        };
        inputs.set(path, select);
      } else el('span', source.label, row);
      const child = byKey.get(changes[path] ?? ref);
      if (child.layers) {
        const details = el('details', '', parent);
        details.style.marginLeft = '16px';
        details.dataset.path = path;
        el('summary', '展开 ' + child.layers.length + ' 层', details);
        branch(child, details);
      }
    }
  }
  function renderTree() {
    const open = Array.from(tree.querySelectorAll('details[open]'), (d) => d.dataset.path);
    inputs.clear();
    tree.replaceChildren();
    branch(v, tree);
    for (const details of tree.querySelectorAll('details')) details.open = open.includes(details.dataset.path);
    reroll.disabled = inputs.size === 0;
  }
  reroll.onclick = () => {
    for (const [path, sel] of inputs) {
      changes[path] = sel.options[(sel.selectedIndex + 1) % sel.options.length].value;
    }
    renderTree();
    update().catch(error);
  };
  reset.onclick = () => {
    hidden.clear();
    for (const k of Object.keys(changes)) delete changes[k];
    Object.assign(changes, initial);
    renderTree();
    update().catch(error);
  };
  renderTree();
  update().catch(error);
}
