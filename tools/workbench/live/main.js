import { entries, keyOf, category, assetTitle, looks } from './library.js';
import { catalog, asset } from '../catalog.mjs';
import { data, controls } from './controls.js';
import { visual } from './visual.js';
import { labs } from './labs.js';
import { practice } from './practice.js';
const $ = (id) => document.getElementById(id);
const offline = !!window.studioFiles;
const id = offline ? location.hash.slice(1) : location.pathname.slice(1);
if (offline) {
  window.addEventListener('hashchange', () => location.reload());
  $('logo').href = $('close').href = '#';
  $('refresh').hidden = true;
}
const factory = catalog.find((f) => f.id === id);
const hash = location.hash.slice(1);
const nav = document.querySelector('nav');
const factories = offline
  ? catalog.filter((f) => window.studioFiles['/history'].some((r) => r.id === f.id))
  : catalog;
function link(parent, href, text) {
  const a = document.createElement('a');
  a.href = offline ? '#' + href.slice(1) : href;
  a.textContent = text;
  parent.append(a);
  return a;
}
for (const f of factories) link(nav, '/' + f.id, f.label).setAttribute('aria-current', String(id === f.id));
nav.querySelector('[aria-current=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
let rows = [],
  current,
  serial = 0,
  player,
  paused = false,
  seconds = 0,
  dirty = false;
function actions(parent, text, detail, fn, selected) {
  const button = document.createElement('button'),
    sub = document.createElement('small');
  sub.textContent = detail;
  button.append(text, sub);
  button.onclick = fn;
  button.setAttribute('aria-current', String(selected));
  parent.append(button);
}
const title = (f, value) => f.labels[f.values.indexOf(value)] ?? value;
const outfit = {};
const folded = new Set();
const match = (text) => text.toLowerCase().includes($('filter').value.trim().toLowerCase());
function home() {
  $('grid').replaceChildren();
  for (const f of factories) {
    const records = entries(f, rows);
    if (!match([f.label, f.title, ...f.labels, ...records.map((r) => assetTitle(f, r))].join(' '))) continue;
    const a = link($('grid'), '/' + f.id, '');
    a.className = 'tile';
    const em = document.createElement('em'),
      name = document.createElement('strong'),
      desc = document.createElement('span');
    em.textContent = records.length + ' 项资产';
    name.textContent = f.label + '工厂　↗';
    desc.textContent = [...new Set(records.map((r) => assetTitle(f, r)))].join(' · ') || f.title;
    a.append(em, name, desc);
  }
}
function list() {
  const library = $('library'),
    runs = $('runs');
  library.replaceChildren();
  runs.replaceChildren();
  const active = current && keyOf(current);
  const groups = new Map();
  for (const row of entries(factory, rows)) {
    const key = keyOf(row),
      group = category(factory, row),
      name = assetTitle(factory, row);
    const records = rows.filter((r) => keyOf(r) === key);
    if (!match([group, name, key, ...records.flatMap((r) => [r.run, r.value, asset(r).group])].join(' ')))
      continue;
    if (!groups.has(group)) {
      const branch = document.createElement('details'),
        heading = document.createElement('summary');
      heading.textContent = group;
      branch.open = !folded.has(group) || !!$('filter').value;
      heading.onclick = () => (branch.open ? folded.add(group) : folded.delete(group));
      branch.append(heading);
      library.append(branch);
      groups.set(group, branch);
    }
    const leaf = document.createElement('button');
    leaf.textContent = name;
    leaf.dataset.key = key;
    leaf.setAttribute('aria-current', String(active === key));
    leaf.onclick = () => show(row);
    groups.get(group).append(leaf);
  }
  if (!library.children.length) library.textContent = '没有匹配的资产';
  const selected = rows.filter((r) => keyOf(r) === active);
  $('versions').hidden = !selected.length;
  $('history').replaceChildren(
    ...selected.map(
      (r) =>
        new Option(
          (r.ok ? '' : '失败 · ') +
            (id === 'actor' ? asset(r).group : title(factory, r.value)) +
            ' · ' +
            r.run,
          r.run,
        ),
    ),
  );
  if (current) $('history').value = current.run;
  if (id === 'actor' && active) {
    const types = [...new Set(selected.filter((r) => r.ok).map((r) => r.value))];
    $('groups').replaceChildren(...types.map((v) => new Option(asset({ id, value: v }).group, v)));
    $('groups').value = current.value;
    $('groups').hidden = types.length < 2;
  }
  for (const r of selected) {
    const date = new Date(r.time).toLocaleString('zh-CN', { hour12: false });
    actions(
      runs,
      (r.ok ? '' : '失败 · ') + title(factory, r.value),
      date + '　' + r.run,
      () => show(r),
      r.run === current?.run,
    );
  }
}
function pause(value) {
  paused = value;
  $('pause').textContent = paused ? '继续' : '暂停';
}
const ctx = $('big').getContext('2d');
function error(e) {
  player = undefined;
  $('hint').textContent = e.message;
  delete $('big').dataset.ready;
}
async function show(row) {
  const request = ++serial;
  current = row;
  player = undefined;
  seconds = 0;
  pause(false);
  delete $('big').dataset.ready;
  ctx.clearRect(0, 0, 1080, 680);
  $('tip').hidden = true;
  $('controls').replaceChildren();
  $('hint').textContent = '正在读取资产…';
  $('name').textContent = assetTitle(factory, row);
  $('practice').disabled = true;

  $('history').value = row.run;
  $('info').textContent = row.check || row.error || '';
  $('description').textContent = row.summary || '暂无资料';
  $('save').href = '/result/' + row.run;
  $('recipe').href = '/source/' + row.run + '/recipe.json';
  $('recipe').hidden = $('save').hidden = !row.ok || row.builtin;
  $('transport').hidden = true;
  if (!offline) history.replaceState(null, '', '#' + row.run);
  list();
  if (!row.ok) {
    $('hint').textContent = '该版本不可用，请切换版本';
    return;
  }
  try {
    const d = row.builtin ? row : await data('/source/' + row.run + '/recipe.json');
    if (offline) {
      $('save').hidden = true;
      $('recipe').href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(d));
    }
    const panel = document.createDocumentFragment();
    const ui = controls(panel);
    if (request !== serial) return;
    if (id === 'dress') {
      if (!row.slot || row.slot === 'coat') outfit.coat = row.value;
      if (!row.slot || row.slot === 'trousers') outfit.trousers = row.value;
      if (row.slot) $('name').textContent = looks[outfit.coat] + '上衣 · ' + looks[outfit.trousers] + '长裤';
    }
    const instance = await (labs[id] ?? visual)(d, ui, rows, outfit);
    if (serial !== request) return;
    $('controls').replaceChildren(panel);
    $('hint').textContent = '';
    $('mode').textContent = instance.source ?? '实时渲染';
    $('tip').hidden = !$('direction');
    $('transport').hidden = !instance.duration;
    player = instance;
    $('practice').disabled = false;
    dirty = true;
  } catch (e) {
    if (request === serial) error(e);
  }
}
let last = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (player && !document.body.classList.contains('playing') && (dirty || (!paused && player.duration))) {
    try {
      const duration = player.duration;
      if (!paused && duration) seconds = (seconds + dt * Number($('speed').value)) % duration;
      const t = duration ? Math.min(1, seconds / duration) : 0;
      ctx.save();
      ctx.clearRect(0, 0, 1080, 680);
      ctx.scale(2, 2);
      const caption = player.paint(ctx, t);
      $('count').textContent = (caption ?? '') + '　' + seconds.toFixed(2) + ' s';
      $('seek').value = Math.round(t * 1000);
      $('big').dataset.ready = current.run;
      dirty = false;
    } catch (e) {
      error(e);
    } finally {
      ctx.restore();
    }
  }
  requestAnimationFrame(frame);
}
$('pause').onclick = () => pause(!paused);
$('seek').oninput = () => {
  if (player) {
    pause(true);
    seconds = (player.duration * $('seek').value) / 1000;
    dirty = true;
  }
};
$('controls').oninput = (e) => {
  dirty = true;
  if (e.target.tagName === 'SELECT' && e.target.id !== 'direction') seconds = 0;
};
$('controls').onclick = () => (dirty = true);
$('big').onpointerdown = (e) => {
  if (!player) return;
  const b = e.target.getBoundingClientRect(),
    x = (e.clientX - b.left) / b.width,
    y = (e.clientY - b.top) / b.height;
  const pick = $('direction');
  if (pick) {
    const keys = pick.dataset.views.split(',');
    pick.value = pick.value
      ? ''
      : (keys[(Math.floor(y * 2) * keys.length) / 2 + Math.floor((x * keys.length) / 2)] ?? '');
  } else player.point?.(x * 540, y * 340);
  dirty = true;
};
$('groups').onchange = () => show(rows.find((r) => r.ok && r.value === $('groups').value));
$('history').onchange = () => show(rows.find((r) => r.run === $('history').value));
const held = new Set();
window.addEventListener('blur', () => held.clear());
window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
window.addEventListener('keydown', (e) => {
  const pick = $('direction'),
    key = e.key.toLowerCase();
  if (
    !pick ||
    e.repeat ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.target.tagName === 'INPUT' ||
    document.body.classList.contains('playing')
  )
    return;
  if (!['w', 'a', 's', 'd'].includes(key)) return;
  held.add(key);
  const x = Number(held.has('d')) - Number(held.has('a')),
    y = Number(held.has('s')) - Number(held.has('w'));
  if (!x && !y) return;
  const dir = (y < 0 ? ['nw', 'up', 'ne'] : y > 0 ? ['sw', 'down', 'se'] : ['left', '', 'right'])[x + 1];
  const keys = pick.dataset.views.split(',');
  pick.value = keys.includes(dir) ? dir : x < 0 ? 'left' : 'right';
  dirty = true;
});
async function refresh(key) {
  rows = (await data('/history')).filter((r) => !factory || r.id === id);
  const ok = rows.filter((r) => r.ok);
  if (!factory) return home();
  const items = entries(factory, rows);
  $('total').textContent = items.length + (id === 'actor' ? ' 个角色' : ' 项资产');
  const row =
    rows.find((r) => r.run === key) ??
    items.find((r) => r.run === key) ??
    (key === 'practice' ? ok.find((r) => r.value === 'hero-sword') : undefined) ??
    items.find((r) => r.value === 'hero-four' || (id === 'weapon' && r.value === 'iron_sword')) ??
    items[0];
  if (row) await show(row);
  else {
    $('hint').textContent = '暂无可预览资产';
    list();
  }
}
$('filter').oninput = () => (factory ? list() : home());
$('refresh').onclick = () => refresh(current?.run);
async function init() {
  if (!offline && !factory && (hash === 'practice' || catalog.some((f) => f.id === hash))) {
    location.replace(hash === 'practice' ? '/actor#practice' : '/' + hash);
    return;
  }
  if (factory) {
    $('space').hidden = false;
    $('grid').hidden = true;
    $('title').textContent = factory.label + '工厂';
    document.title = factory.label + '工厂 · Pixel Studio';
    $('practice').hidden = id !== 'actor';
    if (id === 'actor') {
      practice($, () => ({ player, current }));
    }
    requestAnimationFrame(frame);
  }
  await refresh(hash);
  if (id === 'actor' && hash === 'practice') $('practice').click();
}
init().catch(error);
