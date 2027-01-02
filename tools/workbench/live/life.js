import {lineEditor} from './line-editor.js';
import { lifeActivities, lifeTraits, readLifeConfig } from '../../../src/data/index.ts';
import { lifeVariant, createLife } from '../../../src/characters/index.ts';
const traits = ['外向', '勤奋', '谨慎', '勇敢', '好奇', '善良'];
const actions = { work: '工作', rest: '休息', chat: '交谈', safe: '避险', eat: '进食', wait: '等待' };
const result = { started: '开始', completed: '完成', refused: '被拒绝', interrupted: '打断' };
const plain = () => ({ profile: 'town', voice: 'plain', shift: 'day', overrides: {} });
const $ = (id) => document.getElementById(id);
function option(value, text) {
  return new Option(text, value);
}
function simulate(config, id, hour, barrier) {
  const sim = createLife(config);
  const pair = [
    { id, x: 0, y: 0 },
    { id: '~guest', x: 24, y: 0 },
  ];
  const history = [];
  let first;
  for (let tick = 1; tick <= 120; tick++) {
    const updates = sim.step(pair, 0.5, { day: 1, hour, blocked: () => barrier, danger: () => false });
    first ??= sim.explain(id);
    for (const f of updates) if (f.id === id) history.push({ time: tick / 2, ...f });
  }
  return { first, history };
}
export async function lifeStudio() {
  document.title = '智能 AI 工厂 · Pixel Studio';
  const res = await fetch('/life-config');
  const { config, roster, error } = await res.json();
  if (!res.ok) throw Error(error);
  let saved = config,
    draft = structuredClone(saved),
    id = roster[0].id,
    shared = false,
    busy = false;
  const picked = new Set();
  const main = document.querySelector('main');
  main.className = 'life';
  main.innerHTML = `
    <div class="line"><h1>智能 AI 工厂</h1><button id="lifeMode" aria-pressed="true">人格与行为</button><button id="lineMode">文案资产</button><small id="notice" role="status"></small>
    <button id="undo" class="push">撤销未保存</button><button class="save" id="save">保存到游戏</button></div>
    <div class="life-layout">
      <section><div class="line"><strong>角色绑定</strong><em class="push" id="count"></em></div>
      <input type="search" id="search" placeholder="搜索 NPC 或人格" aria-label="搜索 NPC 或人格">
      <div id="people"></div>
      <div class="line"><button id="pick">全选筛选结果</button><button id="clear">清空</button></div>
      <button id="bind">复制当前组合</button></section>
      <section id="lifeForm"><em id="identity"></em><h2 id="who"></h2>
      <label>共享人格<select id="preset"></select></label>
      <div class="line"><button id="copy">另存为新人格</button><button id="reset">恢复已存绑定</button></div>
      <fieldset id="edit"><label>作息<select id="shift"><option value="day">日班 · 07–20</option><option value="night">夜班 · 20–07</option><option value="always">全天轮值</option></select></label>
      <label>语气<select id="voice"><option value="plain">自然</option><option value="warm">热情</option><option value="brief">简短</option></select></label>
      <div class="line" id="choices"></div>
      <small>行为按角色组合。避险始终保留。</small>
      <hr><div class="line"><button id="private">个体微调</button><button id="common">共享模板</button></div>
      <p id="scope"></p><div id="meta"><label>人格名称<input id="nickname" maxlength="32"></label>
      <label>种子<input id="seed" type="number" min="0" max="2147483647"></label></div>
      <div id="traits"></div><button id="inherit">清除个体覆盖</button>
      </fieldset></section>
      <section id="lifeReplay"><div class="line"><strong>生活回放</strong><em class="push">60 秒 · 只读仿真</em></div>
      <p>与镇民相距 24 像素。调整参数后自动重跑同一场景。</p>
      <label>时段<select id="hour"><option value="10">上午 10 时</option><option value="22">夜间 22 时</option></select></label>
      <label>视线<select id="wall"><option value="open">无遮挡</option><option value="wall">隔墙</option></select></label>
      <h2 id="chosen"></h2><div id="scores"></div>
      <details id="compare"><summary>单变量对照 · 外向 20 / 90</summary><p id="pair"></p></details>
      <div id="events"></div><hr><strong>批量生成</strong>
      <p>按稳定角色 ID 和种子生成个体差异，保留各自的模板、作息和语气。</p>
      <label>变动幅度 ±<input id="spread" type="number" value="15" min="0" max="100"></label>
      <button id="generate">为勾选角色生成</button><p id="summary"></p></section>
    </div>`;
  const editor=await lineEditor(main,roster,()=>({id,draft,picked}));
  const binding = (key) => draft.bindings[key] ?? plain();
  const current = () => (draft.bindings[id] ??= plain());
  const template = () => draft.profiles.find((p) => p.key === binding(id).profile);
  const dirty = () => JSON.stringify(saved) !== JSON.stringify(draft);
  function status(message) {
    $('notice').textContent = message ?? (dirty() ? '更改尚未保存' : '配置已同步');
    $('undo').disabled = $('save').disabled = busy || !dirty();
  }
  const name = (key) => draft.profiles.find((p) => p.key === binding(key).profile)?.name ?? '原有行为';
  const filtered = () =>
    roster.filter((n) =>
      (n.name + n.id + name(n.id)).toLowerCase().includes($('search').value.trim().toLowerCase()),
    );
  function list() {
    const top = $('people').scrollTop;
    $('people').replaceChildren();
    for (const n of filtered()) {
      const row = document.createElement('div'),
        box = document.createElement('input'),
        button = document.createElement('button');
      box.type = 'checkbox';
      box.checked = picked.has(n.id);
      box.setAttribute('aria-label', '勾选' + n.name);
      box.onchange = () => {
        if (box.checked) picked.add(n.id);
        else picked.delete(n.id);
        selection();
      };
      button.textContent = n.name;
      const label = document.createElement('small');
      label.textContent = name(n.id) + (Object.keys(binding(n.id).overrides ?? {}).length ? ' · 微调' : '');
      button.append(label);
      button.setAttribute('aria-current', String(id === n.id));
      button.onclick = () => {
        id = n.id;
        shared = false;
        render();
      };
      row.append(box, button);
      $('people').append(row);
    }
    $('people').scrollTop = top;
    selection();
  }
  function selection() {
    $('count').textContent = picked.size + ' / ' + roster.length;
    $('bind').textContent = '复制当前组合到 ' + picked.size + ' 人';
    $('bind').disabled = $('generate').disabled = !picked.size;
    $('summary').textContent = '';
    editor.selection();
  }
  function preview() {
    const { first, history } = simulate(draft, id, +$('hour').value, $('wall').value === 'wall');
    $('chosen').textContent = first ? '首次选择 · ' + actions[first.chosen] : '沿用原有行为';
    $('scores').replaceChildren();
    for (const { score, action, reason } of first?.rows ?? []) {
      const row = document.createElement('div'),
        bar = document.createElement('meter');
      bar.min = 0;
      bar.max = 100;
      bar.value = reason ? 0 : score;
      row.append(actions[action], bar, reason || String(score));
      $('scores').append(row);
    }
    $('compare').hidden = !first;
    if (first && $('compare').open) {
      const results = [20, 90].map((value) => {
        const b = binding(id);
        const variant = {
          ...draft,
          bindings: { ...draft.bindings, [id]: { ...b, overrides: { ...b.overrides, sociability: value } } },
        };
        return simulate(variant, id, +$('hour').value, $('wall').value === 'wall');
      });
      const difference = results[0].history.findIndex(
        (h, i) => JSON.stringify(h) !== JSON.stringify(results[1].history[i]),
      );
      const firstChange = difference < 0 ? Math.min(...results.map((r) => r.history.length)) : difference;
      const detail = results
        .map((r) => r.history[firstChange])
        .map((h) => (h ? h.time + 's ' + actions[h.action] + result[h.result] : '无后续动作'));
      $('pair').textContent =
        detail[0] === detail[1] ? '60 秒内两组行动一致。' : '首次差异　' + detail.join(' ／ ');
    }
    $('events').replaceChildren();
    for (const h of history) {
      const line = document.createElement('div');
      line.textContent = h.time + 's　' + actions[h.action] + ' · ' + result[h.result];
      $('events').append(line);
    }
  }
  function render() {
    editor.render();
    list();
    status();
    const b = binding(id),
      p = template();
    $('identity').textContent = id;
    $('who').textContent = roster.find((n) => n.id === id).name;
    $('preset').replaceChildren(
      ...draft.profiles.map((p) => option(p.key, p.name)),
      option('off', '解除绑定 · 原有行为'),
    );
    $('preset').value = b.profile;
    $('shift').value = b.shift;
    $('voice').value = b.voice;
    $('edit').hidden = !p;
    $('copy').disabled = !p;
    if (p) {
      $('choices').replaceChildren();
      for (const action of lifeActivities) {
        const label = document.createElement('label'),
          input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = (b.activities ?? lifeActivities).includes(action);
        input.onchange = () => {
          const allowed = new Set(current().activities ?? lifeActivities);
          if (input.checked) allowed.add(action);
          else allowed.delete(action);
          current().activities = lifeActivities.filter((k) => allowed.has(k));
          status();
          preview();
        };
        label.append(input, actions[action]);
        $('choices').append(label);
      }
      $('common').setAttribute('aria-pressed', String(shared));
      $('private').setAttribute('aria-pressed', String(!shared));
      $('scope').textContent = shared
        ? '共享修改影响 ' + roster.filter((n) => binding(n.id).profile === p.key).length + ' 人，个体覆盖优先。'
        : '仅修改当前角色。带 ◆ 的数值已覆盖模板。';
      $('meta').hidden = !shared;
      $('inherit').hidden = shared;
      $('nickname').value = p.name;
      $('seed').value = p.seed;
      $('traits').replaceChildren();
      lifeTraits.forEach((k, i) => {
        const line = document.createElement('label'),
          input = document.createElement('input'),
          value = document.createElement('output');
        input.type = 'range';
        input.min = 0;
        input.max = 100;
        input.setAttribute('aria-label', traits[i]);
        input.value = shared ? p[k] : (b.overrides?.[k] ?? p[k]);
        value.textContent = (!shared && b.overrides?.[k] != null ? '◆ ' : '') + input.value;
        input.oninput = () => {
          if (shared) p[k] = +input.value;
          else (current().overrides ??= {})[k] = +input.value;
          value.textContent = (shared ? '' : '◆ ') + input.value;
          status();
          preview();
          list();
        };
        line.append(traits[i], input, value);
        $('traits').append(line);
      });
    }
    preview();
  }
  $('compare').ontoggle = preview;
  $('search').oninput = list;
  $('preset').onchange = () => {
    current().profile = $('preset').value;
    current().overrides = {};
    shared = false;
    render();
  };
  for (const key of ['shift', 'voice'])
    $(key).onchange = () => {
      current()[key] = $(key).value;
      render();
    };
  $('seed').onchange = () => {
    if (!$('seed').value || !$('seed').checkValidity()) {
      render();
      return;
    }
    template().seed = +$('seed').value;
    render();
  };
  $('nickname').onchange = () => {
    template().name = $('nickname').value.trim() || template().name;
    render();
  };
  $('copy').onclick = () => {
    if (draft.profiles.length >= 256) return status('共享人格已达上限');
    let i = 1;
    while (draft.profiles.some((p) => p.key === 'custom' + i)) i++;
    const p = { ...template(), ...binding(id).overrides, key: 'custom' + i, name: '自定义人格 ' + i };
    draft.profiles.push(p);
    current().profile = p.key;
    current().overrides = {};
    shared = true;
    render();
    $('nickname').select();
  };
  $('private').onclick = () => {
    shared = false;
    render();
  };
  $('common').onclick = () => {
    shared = true;
    render();
  };
  $('inherit').onclick = () => {
    current().overrides = {};
    render();
  };
  $('reset').onclick = () => {
    if (saved.bindings[id]) draft.bindings[id] = structuredClone(saved.bindings[id]);
    else delete draft.bindings[id];
    shared = false;
    render();
  };
  $('wall').onchange = $('hour').onchange = preview;
  $('pick').onclick = () => {
    for (const n of filtered()) picked.add(n.id);
    list();
  };
  $('clear').onclick = () => {
    picked.clear();
    list();
  };
  $('bind').onclick = () => {
    for (const key of picked) draft.bindings[key] = structuredClone(binding(id));
    render();
  };
  $('generate').onclick = () => {
    if (!$('spread').value || !$('spread').checkValidity()) return status('幅度必须为 0–100 的整数');
    const counts = {};
    for (const key of picked) {
      const b = binding(key),
        p = draft.profiles.find((p) => p.key === b.profile);
      if (!p) continue;
      const v = lifeVariant(p, key, +$('spread').value);
      draft.bindings[key] = { ...b, overrides: Object.fromEntries(lifeTraits.map((k) => [k, v[k]])) };
      const first = simulate(draft, key, +$('hour').value, $('wall').value === 'wall').first.chosen;
      counts[first] = (counts[first] ?? 0) + 1;
    }
    shared = false;
    render();
    $('summary').textContent =
      '首选行为　' +
      Object.entries(counts)
        .map(([k, v]) => actions[k] + ' ' + v + ' 人')
        .join(' · ');
  };
  $('undo').onclick = () => {
    draft = structuredClone(saved);
    shared = false;
    render();
  };
  $('save').onclick = async () => {
    busy = true;
    status('正在保存…');
    try {
      const next = readLifeConfig(draft, new Set(roster.map((n) => n.id)));
      const payload = JSON.stringify(draft);
      const response = await fetch('/life-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: next, previous: saved }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      saved = data.config;
      if (payload === JSON.stringify(draft)) draft = structuredClone(saved);
      busy = false;
      render();
      status(dirty() ? '还有新修改未保存' : '已保存 · 重新加载游戏后生效');
    } catch (e) {
      busy = false;
      status(e.message);
    }
  };
  window.addEventListener('beforeunload', (e) => {
    if (dirty()||editor.dirty()) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  render();
}
