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
  $('run').parentElement.hidden = $('refresh').hidden = true;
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
const assetTitle = (f, row) => (f.id === 'actor' ? asset(row).name : title(f, row.value));
const match = (text) => text.toLowerCase().includes($('filter').value.trim().toLowerCase());
function home() {
  $('grid').replaceChildren();
  for (const f of factories) {
    const records = rows.filter((r) => r.id === f.id && r.ok);
    if (!match([f.label, f.title, ...f.labels, ...records.map((r) => r.run)].join(' '))) continue;
    const a = link($('grid'), '/' + f.id, '');
    a.className = 'tile';
    const em = document.createElement('em'),
      name = document.createElement('strong'),
      desc = document.createElement('span');
    em.textContent =
      new Set(records.map((r) => asset(r).key)).size + ' 项资产　' + records.length + ' 个版本';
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
  const versions = rows.filter((r) =>
    match(
      [r.run, asset(r).name, asset(r).group, title(factory, r.value), r.value, r.summary, r.error].join(' '),
    ),
  );
  const groups = new Map();
  for (const row of versions.filter((r) => r.ok)) {
    const key = asset(row).key;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const active = current && asset(current).key;
  for (const [key, group] of groups) {
    const preferred = group.find((r) => r.value === 'hero-four') ?? group[0];
    const types = new Set(group.map((r) => r.value));
    actions(
      library,
      assetTitle(factory, preferred),
      (id === 'actor' ? types.size + ' 组动作 · ' : '') + group.length + ' 个版本',
      () => show(preferred),
      key === active,
    );
  }
  if (!library.children.length) library.textContent = '没有匹配的资产';
  const selected = rows.filter((r) => id !== 'actor' || asset(r).key === active);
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
  for (const r of versions.filter((r) => selected.includes(r))) {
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
  $('value').value = row.value;
  $('history').value = row.run;
  $('info').textContent = row.check || row.error;
  $('description').textContent = row.summary || '生成失败';
  $('save').href = '/result/' + row.run;
  $('recipe').href = '/source/' + row.run + '/recipe.json';
  $('recipe').hidden = $('save').hidden = !row.ok;
  $('transport').hidden = true;
  if (!offline) history.replaceState(null, '', '#' + row.run);
  list();
  if (!row.ok) {
    $('hint').textContent = '生成失败，请查看右侧记录';
    return;
  }
  try {
    const d = await data('/source/' + row.run + '/recipe.json');
    if (offline) {
      $('save').hidden = true;
      $('recipe').href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(d));
    }
    const panel = document.createDocumentFragment();
    const ui = controls(panel);
    const instance = await (labs[id] ?? visual)(d, ui, rows);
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
$('value').onchange = () => {
  const r = rows.find((r) => r.ok && r.value === $('value').value);
  $('status').textContent = r ? '' : '尚未生成，当前预览保持不变';
  if (r) show(r);
};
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
  $('total').textContent =
    (id === 'actor' ? new Set(ok.map((r) => asset(r).key)).size + ' 个角色 · ' : '') +
    ok.length +
    ' 个版本 · ' +
    (rows.length - ok.length) +
    ' 条失败记录';
  if (!factory) return home();
  const row =
    rows.find((r) => r.run === key) ??
    (key === 'practice' ? ok.find((r) => r.value === 'hero-sword') : undefined) ??
    ok.find((r) => r.value === 'hero-four') ??
    ok[0] ??
    rows[0];
  if (row) await show(row);
  else {
    $('hint').textContent = '选择配方生成第一项资产';
    list();
  }
}
$('filter').oninput = () => (factory ? list() : home());
$('refresh').onclick = () => refresh(current?.run);
$('run').onclick = async () => {
  $('run').disabled = true;
  $('status').textContent = '正在生成并检查…';
  try {
    const r = await (
      await fetch('/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, value: $('value').value }),
      })
    ).json();
    if (r.run) await refresh(r.run);
    $('status').textContent = r.error ?? '已生成独立候选';
  } catch (e) {
    $('status').textContent = e.message;
  } finally {
    $('run').disabled = false;
  }
};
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
    $('value').replaceChildren(...factory.labels.map((s, i) => new Option(s, factory.values[i])));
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
