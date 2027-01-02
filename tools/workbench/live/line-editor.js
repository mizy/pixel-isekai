import { validLineCue, lineCues, lineKinds, readLineCatalog } from '../../../src/data/index.ts';
import { lineWeights, createLinePicker } from '../../../src/dialogue/index.ts';
import { lifeProfile } from '../../../src/characters/index.ts';
const $ = (id) => document.getElementById(id);
const options = (entries) => entries.map(([k, v]) => new Option(v, k));
export async function lineEditor(main, roster, context) {
  const response = await fetch('/line-config');
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  let original = data.config,
    catalog = structuredClone(original);
  let actor,
    selected = 'common',
    cue = 'greet',
    editing = false,
    busy = false;
  const ids = new Set(roster.map((n) => n.id));
  const dirty = () => JSON.stringify(original) !== JSON.stringify(catalog);
  const profile = () => lifeProfile(actor, context().draft);
  const weights = () => lineWeights(actor, profile(), catalog);
  const allowed = () => catalog.banks.filter((b) => !b.owner || b.owner === actor);
  const bank = () => allowed().find((b) => b.key === selected);
  const title = (b) => lineKinds[b.kind] + ' · ' + b.name;
  main.querySelector('.line').insertAdjacentHTML(
    'beforeend',
    `
    <small id="lineStatus" role="status" hidden></small>
    <button id="undoLines" class="push" hidden>撤销文案修改</button>
    <button id="saveLines" class="save" hidden>保存文案资产</button>`,
  );
  $('bind').insertAdjacentHTML('afterend', '<button id="shareLines" hidden></button>');
  main.querySelector('.life-layout').insertAdjacentHTML(
    'beforeend',
    `
    <section id="lineMix" hidden>
      <em id="actorCode"></em><h2 id="actorName"></h2>
      <div class="line"><strong>文案库权重</strong><button class="push" id="autoMix">跟随人格</button></div>
      <p id="mixHelp"></p>
      <div id="lineWeights"></div>
      <p>0 代表未引用。只在当前事件有台词的库中按权重抽取，缺失时尝试通用库。专属文案仅本人可用。</p>
    </section>
    <section id="lineAsset" hidden>
      <div class="line"><strong>文案资产</strong><em class="push" id="lineTotal"></em></div>
      <label>文案库<select id="lineBank"></select></label>
      <details id="newLineBank"><summary>新建文案库</summary>
        <label>类型<select id="lineKind"></select></label>
        <label>名称<input id="lineName" maxlength="32" placeholder="例如 旅途见闻"></label>
        <button id="createLineBank">创建并绑定当前角色</button>
      </details>
      <label>触发事件<select id="lineCue"></select></label>
      <p id="lineUsage"></p>
      <textarea id="lineText" aria-label="台词内容" rows="5" placeholder="每行一句，最多 26 字"></textarea>
      <p>每行一句，最多 26 字。清空可移除当前事件的台词。共享库的修改会影响所有引用者。</p>
      <hr><strong>选句预览</strong>
      <p id="mixDetail"></p><div id="linePreview"></div>
    </section>`,
  );
  $('lineCue').replaceChildren(...options(Object.entries(lineCues)));
  $('lineKind').replaceChildren(...options(Object.entries(lineKinds)));
  $('lineKind').value = 'personal';
  function status(message) {
    $('lineStatus').textContent = message ?? (dirty() ? '文案尚未保存' : '文案已同步');
    $('saveLines').disabled = $('undoLines').disabled = busy || !dirty();
  }
  function selection() {
    $('shareLines').disabled = !context().picked.size;
    $('shareLines').textContent = '复制共享权重到 ' + context().picked.size + ' 人';
  }
  function mode(show) {
    editing = show;
    history.replaceState(null, '', show ? '#lines' : location.pathname);
    for (const name of ['lineMix', 'lineAsset', 'lineStatus', 'undoLines', 'saveLines', 'shareLines'])
      $(name).hidden = !show;
    for (const name of ['lifeForm', 'lifeReplay', 'notice', 'undo', 'save', 'bind']) $(name).hidden = show;
    $('lineMode').setAttribute('aria-pressed', String(show));
    $('lifeMode').setAttribute('aria-pressed', String(!show));
    render();
  }
  $('lineMode').onclick = () => mode(true);
  $('lifeMode').onclick = () => mode(false);
  function preview() {
    const count = catalog.banks.reduce((sum, b) => sum + Object.values(b.lines).flat().length, 0);
    $('lineTotal').textContent = catalog.banks.length + ' 库 · ' + count + ' 句';
    const picker = createLinePicker(catalog);
    const base = {
      again: 'greet',
      busyBefore: 'greet',
      resume: 'greet',
      againReply: 'reply',
      freeNow: 'reply',
      morning: 'idle',
      daylight: 'idle',
      dusk: 'idle',
      night: 'idle',
      rain: 'idle',
      open: 'idle',
      closed: 'idle',
    }[cue];
    const args = [actor, base ?? cue, profile(), base ? [cue] : []];
    const options = picker.candidates(...args);
    const total = options.reduce((sum, o) => sum + o.weight, 0);
    $('mixDetail').textContent = options.length
      ? options.map((b) => b.name + ' ' + ((100 * b.weight) / total).toFixed(1) + '%').join(' ／ ')
      : '没有可用文案，保持沉默。';
    $('linePreview').replaceChildren();
    for (let i = 0; i < 5; i++) {
      const pick = picker.pick(...args);
      if (!pick) break;
      const row = document.createElement('div'),
        source = document.createElement('small');
      row.textContent = pick.text;
      source.textContent = options.find((o) => o.key === pick.bank).name;
      row.append(source);
      $('linePreview').append(row);
    }
  }
  function asset() {
    $('lineBank').replaceChildren(...options(allowed().map((b) => [b.key, title(b)])));
    $('lineBank').value = selected;
    $('lineCue').value = cue;
    const b = bank();
    $('lineUsage').textContent =
      b.key +
      ' · 全库 ' +
      Object.values(b.lines).flat().length +
      ' 句 · ' +
      (b.owner ? '仅本人可用' : '共享资产') +
      ' · 当前事件 ' +
      (b.lines[cue]?.length ?? 0) +
      ' 句';
    const locked = !validLineCue(b.kind, cue);
    $('lineText').disabled = locked;
    $('lineText').placeholder = locked ? '此类型不支持当前事件，请切换文案库或事件' : '每行一句，最多 26 字';
    $('lineText').value = (b.lines[cue] ?? []).join('\n');
    preview();
  }
  function mix() {
    const w = weights();
    $('mixHelp').textContent = catalog.bindings[actor]
      ? '当前使用独立权重。复制时保留目标角色的专属库。'
      : '根据外向、好奇和语气自动分配。调整任意权重切换为独立配置。';
    $('lineWeights').replaceChildren();
    for (const b of allowed().sort((a, b) => Number(!!w[b.key]) - Number(!!w[a.key]))) {
      const row = document.createElement('div'),
        button = document.createElement('button'),
        value = document.createElement('input');
      button.textContent = title(b);
      button.setAttribute('aria-pressed', String(b.key === selected));
      button.onclick = () => {
        selected = b.key;
        if (!b.lines[cue]) cue = Object.keys(b.lines)[0] ?? 'greet';
        mix();
        asset();
      };
      value.type = 'number';
      value.min = 0;
      value.max = 100;
      value.value = w[b.key] ?? 0;
      value.setAttribute('aria-label', b.name + ' 权重');
      value.oninput = () => {
        if (!value.checkValidity()) return;
        const next = { ...weights() };
        if (+value.value) next[b.key] = +value.value;
        else delete next[b.key];
        catalog.bindings[actor] = next;
        $('mixHelp').textContent = '当前使用独立权重。复制时保留目标角色的专属库。';
        status();
        preview();
      };
      value.onchange = () => {
        value.value = weights()[b.key] ?? 0;
      };
      row.append(button, value);
      $('lineWeights').append(row);
    }
  }
  function render() {
    if (!editing) return;
    const { id } = context();
    if (actor !== id) {
      actor = id;
      selected = allowed().find((b) => b.owner === actor)?.key ?? 'common';
      cue = Object.keys(bank().lines)[0] ?? 'greet';
    }
    if (!bank()) selected = 'common';
    $('actorCode').textContent = actor;
    $('actorName').textContent = roster.find((n) => n.id === actor).name;
    mix();
    asset();
    selection();
    status();
  }
  $('lineCue').onchange = () => {
    cue = $('lineCue').value;
    asset();
  };
  $('lineBank').onchange = () => {
    selected = $('lineBank').value;
    if (!bank().lines[cue]) cue = Object.keys(bank().lines)[0] ?? 'greet';
    mix();
    asset();
  };
  $('lineText').oninput = () => {
    const entries = $('lineText')
      .value.split('\n')
      .map((t) => t.trim())
      .filter(Boolean);
    if (entries.length) bank().lines[cue] = entries;
    else delete bank().lines[cue];
    $('lineUsage').textContent = selected + ' · 当前事件 ' + entries.length + ' 句';
    preview();
    status();
  };
  $('autoMix').onclick = () => {
    delete catalog.bindings[actor];
    render();
  };
  $('shareLines').onclick = () => {
    const common = Object.fromEntries(
      Object.entries(weights()).filter(([key]) => !catalog.banks.find((b) => b.key === key).owner),
    );
    if (!Object.keys(common).length) return status('当前没有可复制的共享库');
    for (const id of context().picked) {
      const next = { ...common };
      for (const b of catalog.banks)
        if (b.owner === id && catalog.bindings[id]?.[b.key]) next[b.key] = catalog.bindings[id][b.key];
      catalog.bindings[id] = next;
    }
    render();
  };
  $('createLineBank').onclick = () => {
    const name = $('lineName').value.trim(),
      kind = $('lineKind').value;
    if (!name || catalog.banks.some((b) => b.name === name)) return status('请填写未使用的库名');
    let i = 1;
    while (catalog.banks.some((b) => b.key === 'custom.' + i)) i++;
    selected = 'custom.' + i;
    catalog.banks.push({ key: selected, name, kind, ...(kind === 'personal' ? { owner: actor } : {}), lines: {} });
    catalog.bindings[actor] = { ...weights(), [selected]: 25 };
    if (kind === 'memory') cue = 'witness';
    if (kind === 'environment') cue = 'rain';
    if (!validLineCue(kind, cue)) cue = 'greet';
    $('newLineBank').open = false;
    $('lineName').value = '';
    render();
    $('lineText').focus();
  };
  $('undoLines').onclick = () => {
    catalog = structuredClone(original);
    actor = null;
    render();
  };
  $('saveLines').onclick = async () => {
    busy = true;
    status('正在保存…');
    try {
      const next = readLineCatalog(catalog, ids);
      const sent = JSON.stringify(catalog);
      const response = await fetch('/line-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ previous: original, config: next }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      original = result.config;
      if (sent === JSON.stringify(catalog)) catalog = structuredClone(original);
      busy = false;
      render();
      status(dirty() ? '还有新修改未保存' : '已保存 · 重新加载游戏后生效');
    } catch (e) {
      busy = false;
      status(e.message);
    }
  };
  if (location.hash === '#lines') mode(true);
  return { selection, render, dirty };
}
