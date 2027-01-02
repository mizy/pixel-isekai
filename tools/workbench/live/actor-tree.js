import { bodyRows } from './wardrobe-bodies.js';
import { data } from './controls.js';
import { names, thumbnail } from './wardrobe-library.js';
import { identityCard, outfitSummary } from './actor-summary.js';
import { createWorldQuery } from '../../../src/world/index.ts';
import { WEAPONS } from '../../../src/data/index.ts';

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(text, click) {
  const b = el('button', text);
  b.type = 'button';
  b.onclick = click;
  return b;
}
const bodyNames = { male: '成年男性', female: '成年女性', child: '儿童', sturdy: '壮硕男性', tall: '高挑女性' };
const anatomy = {
  body: '躯干',
  neck: '颈部',
  head: '头部',
  pelvis: '骨盆',
  Arm: '上臂',
  Forearm: '前臂',
  Hand: '手部',
  Thigh: '大腿',
  Foot: '脚',
  Shin: '小腿',
  Shorts: '短裤',
  Sleeve: '袖子',
  shirt: '上衣',
  skirt: '下装',
  Shoe: '鞋',
  hair: '头发',
  hat: '帽子',
  back: '后层',
};
function readable(row) {
  if (row.group === '武器与副手') return WEAPONS.find((w) => w.id === row.id)?.name ?? row.name;
  if (row.group === '体型') return row.name;
  if (row.group === '标杆部件') {
    const labels = {
      lining: '内衬',
      pants: '长裤',
      coat: '上衣',
      scarf: '围巾',
      collarBack: '后领',
      tunic: '内衫',
      skirt0: '裙摆',
    };
    const label = row.id.split('/')[1].replace('modern-', '现代 · ').replace('guild-', '公会 · ');
    return (
      row.name.split(' · ')[0] +
      ' · ' +
      label
        .split(' · ')
        .map(
          (k) =>
            labels[k] ??
            anatomy[k] ??
            k
              .replace('near', '近侧')
              .replace('far', '远侧')
              .replace('Shoe', '鞋')
              .replace('Glove', '手套')
              .replace('Sleeve', '袖子'),
        )
        .join(' · ')
    );
  }
  return row.name
    .split(' · ')
    .map((k) => {
      if (bodyNames[k]) return bodyNames[k];
      if (/^(far|near)/.test(k))
        return (
          (k.startsWith('near') ? '近侧' : '远侧') +
          (anatomy[k.slice(k.startsWith('near') ? 4 : 3)] ?? (k.replace(/^(near|far)/, '') || '腿部'))
        );
      return anatomy[k] ?? k;
    })
    .join(' · ');
}
const gender = (item) =>
  item.genderTags.length === 2 ? '通用' : item.genderTags[0] === 'male' ? '男' : '女';
const age = (item) =>
  item.ageGroups.length === 2 ? '全年龄' : item.ageGroups[0] === 'child' ? '儿童' : '成人';
export function matches(item, query, filter, words = '') {
  const tag = gender(item);
  if (filter === '已穿戴' && !item.active) return false;
  if (filter === '儿童' && !item.ageGroups.includes('child')) return false;
  if (['男', '女', '通用'].includes(filter) && tag !== filter) return false;
  const text = [
    item.key,
    item.name,
    item.id,
    item.group,
    tag,
    age(item),
    item.source,
    item.actors?.join(' '),
    item.gear?.join(' '),
    item.trials?.join(' '),
    words,
  ]
    .join(' ')
    .toLowerCase();
  return query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((w) => text.includes(w));
}
function navigation(node) {
  node.addEventListener('keydown', (e) => {
    if (
      !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key) ||
      e.target.matches('input,select')
    )
      return;
    const children = [...node.querySelectorAll('summary,button:enabled')].filter(
      (n) => n.getClientRects().length,
    );
    const i = children.indexOf(e.target);
    if (i < 0) return;
    e.preventDefault();
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (step) children[i + step]?.focus();
    else if (e.target.matches('summary')) e.target.parentNode.open = e.key === 'ArrowRight';
    else if (e.key === 'ArrowLeft') e.target.closest('details')?.querySelector('summary').focus();
  });
}

export function actorWorkspace() {
  const byId = (id) => document.getElementById(id);
  const space = byId('space'),
    side = space.querySelector('aside'),
    filter = byId('filter'),
    lib = byId('library');
  const world = new Map(createWorldQuery().npcSpawns.map((n) => [n.id, n.name]));
  document.body.classList.add('actorStudio');
  side.firstElementChild.querySelector('b').textContent = '角色目录';
  filter.placeholder = '搜索 NPC、ID 或版本';
  filter.setAttribute('aria-label', '搜索角色');
  lib.before(filter);
  const identity = identityCard(byId);
  filter.before(identity.node);
  navigation(lib);
  const rack = el('section', undefined, 'actorRack');
  rack.setAttribute('aria-label', '人物部件库');
  space.append(rack);
  const top = el('div', undefined, 'rackHeading'),
    count = el('small');
  const undo = button('撤销', () => {
    fit?.undo();
    if (drawer) toggle(drawer);
  });
  undo.hidden = true;
  undo.title = '撤销上次试装';
  top.append(el('b', '人物部件'), count, undo);
  const search = el('input'),
    select = el('select');
  search.type = 'search';
  search.placeholder = '搜索名称、标签、ID';
  search.setAttribute('aria-label', '搜索部件');
  select.setAttribute('aria-label', '筛选部件');
  for (const name of ['全部', '男', '女', '通用', '儿童', '已穿戴']) select.add(new Option(name, name));
  const fields = el('div', undefined, 'rackFields');
  fields.append(search, select);
  const tree = el('div', undefined, 'wardSlots'),
    message = el('small');
  message.setAttribute('role', 'status');
  navigation(tree);
  const summary = outfitSummary();
  rack.append(top, fields, summary.node, tree, message);
  const open = new Set(['hair']);
  const scroll = new Map();
  let fit,
    inventory,
    generation = 0,
    drawer;
  const left = button('角色目录', () => toggle('cast')),
    right = button('人物部件', () => toggle('parts'));
  left.className = right.className = 'actorDrawer';
  const bases = el('select', undefined, 'actorBases');
  bases.setAttribute('aria-label', '切换素体与底模部件');
  bases.add(new Option('切换素体与底模…', ''));
  bases.options[0].disabled = true;
  for (const row of bodyRows()) bases.add(new Option(row.name, row.run));
  byId('total').after(left, bases, right);
  const menu = el('select', undefined, 'actorMenu');
  menu.setAttribute('aria-label', '切换工厂');
  menu.add(new Option('工厂', ''));
  menu.add(new Option('工厂首页', '/'));
  queueMicrotask(() => {
    for (const link of document.querySelectorAll('header nav a'))
      menu.add(new Option(link.textContent, link.href));
  });
  menu.onchange = () => {
    if (menu.value) location.assign(menu.value);
  };
  byId('title').before(menu);
  const compact = matchMedia('(max-width:1150px),(max-height:660px)');
  compact.onchange = () => {
    if (!compact.matches && drawer) toggle('');
  };
  let pendingBase;
  function revealBase() {
    pendingBase = undefined;
    const clip = byId('clip');
    if (clip && clip.value !== 'standard') {
      clip.value = 'standard';
      clip.dispatchEvent(new Event('input', { bubbles: true }));
    }
    fit.anatomy.open = true;
    tree.scrollTop = 0;
    if (right.getClientRects().length && drawer !== 'parts') toggle('parts');
    fit.anatomy.querySelector('select').focus({ preventScroll: true });
  }
  bases.onchange = () => {
    const run = bases.value;
    bases.value = '';
    filter.value = '';
    filter.dispatchEvent(new Event('input'));
    lib.scrollTop = 0;
    if (fit?.anatomy && location.hash === '#' + run) revealBase();
    else {
      pendingBase = run;
      location.hash = run;
    }
  };
  function toggle(key) {
    drawer = drawer === key ? '' : key;
    space.dataset.drawer = drawer;
    left.setAttribute('aria-expanded', String(drawer === 'cast'));
    right.setAttribute('aria-expanded', String(drawer === 'parts'));
    if (drawer) (drawer === 'parts' ? search : filter).focus({ preventScroll: true });
    if (drawer === 'parts')
      for (const pane of tree.querySelectorAll('details[open]:not(.bodyParts)')) {
        const k = pane.querySelector('summary').dataset.slot;
        if (!search.value.trim() && select.value === '全部')
          pane.querySelector('.wardPicker').scrollTop = scroll.get(k) ?? 0;
      }
    if (!drawer && key) (key === 'parts' ? right : left).focus({ preventScroll: true });
  }
  for (const [node, key] of [
    [side, 'cast'],
    [rack, 'parts'],
  ]) {
    const close = button('关闭', () => toggle(key));
    close.className = 'actorDrawer';
    node.firstElementChild.append(close);
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer) toggle(drawer);
  });
  function tryOn(slot, id) {
    fit.apply(slot, id);
    if (drawer) toggle(drawer);
    else tree.querySelector('[data-slot="' + slot + '"]')?.focus({ preventScroll: true });
  }
  function draw() {
    undo.hidden = !fit?.canUndo;
    identity.sync(lib);
    summary.update(fit);
    const version = ++generation;
    const previous = tree.scrollTop;
    tree.replaceChildren();
    if (fit?.anatomy) tree.append(fit.anatomy);
    if (!inventory) return;
    tree.classList.toggle('searching', Boolean(search.value.trim()));
    const current = fit?.slots() ?? {};
    const entries = new Map(fit?.lib.entries.map((e) => [e.slot + '/' + e.id, e]));
    let shown = 0;
    function group(key, name, items, editable) {
      const rows = items.filter((item) =>
        matches(
          item,
          search.value,
          select.value,
          [name, readable(item), ...(item.actors ?? []).map((a) => world.get(a))].join(' '),
        ),
      );
      if (!rows.length) return;
      shown += rows.length;
      const details = el('details'),
        summary = el('summary'),
        picker = el('div', undefined, 'wardPicker');
      const active = inventory.index[key + '/' + current[key]];
      summary.append(
        el('strong', name),
        el('span', active?.name ?? (current[key] === 'none' ? '无' : '')),
        el('small', rows.length),
      );
      if (editable) summary.dataset.slot = key;
      details.append(summary, picker);
      tree.append(details);
      let loaded = false;
      function populate() {
        if (loaded || !details.open || version !== generation) return;
        loaded = true;
        if (editable && fit && !search.value.trim()) {
          const row = el('div', undefined, 'rackActions');
          row.append(
            button('恢复原装', () => tryOn(key, fit.lib.recipe.slots[key])),
            button('体型默认', () => tryOn(key, undefined)),
          );
          if (['hat', 'socks'].includes(key)) row.append(button('无', () => tryOn(key, 'none')));
          picker.append(row);
        }
        for (const item of rows) {
          const entry = entries.get(item.key),
            name = editable ? item.name : readable(item);
          const enabled = !!entry;
          const title = el('div');
          title.append(el('strong', name), el('small', editable ? item.key : item.status + ' · ' + item.id));
          const tile = enabled
            ? button('', () => {
                if (version !== generation) return;
                tryOn(key, entry.id);
              })
            : el('div');
          tile.className = 'rackItem';
          tile.title = [
            item.source,
            item.evidence,
            item.status,
            editable && !fit ? '选择主角或 NPC 试装' : '',
          ]
            .filter(Boolean)
            .join(' · ');
          tile.dataset.part = item.key ?? item.group + '/' + item.id;
          tile.append(title, el('span', (age(item) === '儿童' ? '儿童 · ' : '') + gender(item), 'rackTag'));
          picker.append(tile);
          if (!enabled) {
            if (editable && fit) title.append(el('small', '未打包'));
            continue;
          }
          tile.disabled = true;
          tile.setAttribute('aria-label', name);
          tile.setAttribute('aria-pressed', String(item.active));
          fit.lib
            .loadPart(entry)
            .then((ready) => {
              if (version !== generation) return;
              if (!ready || !entry.texture) throw Error('缺件');
              tile.prepend(thumbnail(entry));
              tile.disabled = false;
            })
            .catch(() => {
              if (version === generation) title.append(el('small', '素材不可用'));
            });
        }
      }
      picker.onscroll = () => {
        if (version === generation && !search.value.trim() && select.value === '全部')
          scroll.set(key, picker.scrollTop);
      };
      details.open = !!search.value.trim() || select.value === '已穿戴' || open.has(key);
      details.ontoggle = () => {
        if (version !== generation) return;
        if (!search.value.trim() && select.value !== '已穿戴')
          details.open ? open.add(key) : open.delete(key);
        populate();
      };
      populate();
      if (!search.value.trim() && select.value === '全部') picker.scrollTop = scroll.get(key) ?? 0;
    }
    const parts = Object.values(inventory.index);
    for (const [slot, label] of Object.entries(names)) {
      const items = parts
        .filter((a) => a.key.startsWith(slot + '/'))
        .map((a) => ({ ...a, active: slot + '/' + current[slot] === a.key }));
      group(slot, label, items, true);
    }
    for (const key of new Set(inventory.extra.map((a) => a.group)))
      group(
        key,
        key,
        inventory.extra.filter((a) => a.group === key),
        false,
      );
    if (!shown) tree.append(el('p', '没有匹配的部件'));
    count.textContent = search.value || select.value !== '全部' ? shown + ' 项' : parts.length + ' 件可试装';
    message.textContent = fit ? '点击试装 · 标签仅作推荐，灰色条目供查阅' : '当前只读 · 选择主角或 NPC 试装';
    tree.scrollTop = previous;
  }
  search.oninput = select.onchange = () => {
    tree.scrollTop = 0;
    draw();
  };
  return {
    async load() {
      try {
        inventory = await data('/actor-inventory');
      } catch (e) {
        inventory = null;
        tree.replaceChildren();
        message.textContent = '部件索引不可用，请检查标注后刷新';
        count.textContent = '';
        return;
      }
      byId('total').textContent =
        world.size + ' 位 NPC · ' + Object.keys(inventory.index).length + ' 件可试装';
      draw();
    },
    mount(value) {
      fit = value;
      if (drawer) toggle('');
      if (fit) fit.refresh = draw;
      if (fit?.anatomy) {
        tree.scrollTop = 0;
        if (innerWidth <= 1040 && innerHeight <= 510) fit.anatomy.open = false;
      }
      draw();
      requestAnimationFrame(() => identity.sync(lib));
      if (fit?.anatomy && location.hash === '#' + pendingBase) revealBase();
      if (fit) pendingBase = undefined;
    },
    order(visible) {
      const rank = (r) => (r.value === 'hero-four' ? 0 : r.category === '素体与换装' ? 1 : world.has(r.value) ? 2 : 3);
      return visible.sort((a, b) => rank(a) - rank(b));
    },
    decorate() {
      for (const leaf of lib.querySelectorAll('button')) {
        const key = leaf.dataset.key;
        if (world.has(key)) {
          leaf.dataset.npc = key;
          leaf.title = key;
        }
      }
      if (!lib.querySelector('button[aria-current=true]')) return;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const active = lib.querySelector('button[aria-current=true]');
          if (!active) return;
          const box = lib.getBoundingClientRect(), item = active.getBoundingClientRect();
          if (item.top < box.top) lib.scrollTop -= box.top - item.top;
          else if (item.bottom > box.bottom) lib.scrollTop += item.bottom - box.bottom;
        }),
      );
    },
  };
}
