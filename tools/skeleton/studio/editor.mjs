import {
  rigView as canonicalView,
  rigBinding as viewBinding,
  sampleRigKey as sampleKey,
} from '../../../src/animation/index.ts';
import { hierarchy, timeline } from './tracks.mjs';
import { applyCommands, createProject, validateProject } from './project.mjs';
import { createRenderer } from './render.mjs';
import { createStage } from './stage.mjs';
import { importParts, makeKit, saveKit, saveFile } from './art-kit.mjs';
import { zipFiles } from './pack.mjs';

const $ = (id) => document.getElementById(id);
async function startStudio() {
  const dialog = document.querySelector('dialog');
  const slot = 'pixel-rig-studio-v1';
  let project = createProject(),
    bone = 'near-glove',
    clipId = 'strike1',
    frame = 5;
  let zoom = 1,
    rest = false,
    directional = false,
    rotate = false,
    overlay = true,
    ghost = false,
    timer,
    notice,
    epoch = 0;
  const past = [],
    future = [];
  const clip = () => project.clips.find((c) => c.id === clipId);
  const selected = () => project.bones.find((b) => b.id === bone);
  const view = () => (directional ? canonicalView(project.dir) : undefined);
  const binding = () =>
    directional ? { x: 0, y: 0, angle: 0, pivotX: 0, pivotY: 0, ...selected().views?.[view()] } : selected();
  const values = () => (rest ? binding() : sampleKey(clip(), bone, frame, view()));
  const patchBone = (id, patch) =>
    directional ? { op: 'setView', id, view: view(), ...patch } : { op: 'updateBone', id, ...patch };
  const isKey = () => clip().keys.some((k) => k.bone === bone && k.frame === frame && k.view === view());
  const address = () => ({ bone, clip: clipId, frame, ...(directional ? { view: view() } : {}) });
  const toggle = (id, active) => $(id).classList.toggle('on', active);
  function toast(text) {
    clearTimeout(notice);
    $('toast').hidden = false;
    $('toast').textContent = text;
    notice = setTimeout(() => ($('toast').hidden = true), 4200);
  }
  function safe(fn) {
    return async (...args) => {
      try {
        await fn(...args);
      } catch (e) {
        toast(e.message);
        refresh();
      }
    };
  }
  const click = (id, fn) => ($(id).onclick = safe(fn));
  const options = (id, entries) =>
    $(id).replaceChildren(...entries.map(([value, label]) => new Option(label, value)));
  const renderer = await createRenderer();
  async function checked(input) {
    validateProject(input);
    for (const b of input.bones) if (b.image) await renderer.imageFor(b.image);
    return input;
  }
  try {
    if (localStorage.getItem(slot)) {
      project = await checked(JSON.parse(localStorage.getItem(slot)));
      clipId = localStorage.getItem(slot + '-clip') || clipId;
      frame = 0;
    }
  } catch {
    toast('本地草稿无法读取，请打开备份');
  }
  function pause() {
    clearInterval(timer);
    timer = null;
    $('play').textContent = '▶';
  }
  function save() {
    try {
      localStorage.setItem(slot, JSON.stringify(project));
      localStorage.setItem(slot + '-clip', clipId);
      $('status').textContent = '● 本地已保存';
    } catch {
      $('status').textContent = '请手动保存 JSON';
    }
  }
  function commit(next, previous = project) {
    pause();
    past.push(previous);
    if (past.length > 40) past.shift();
    future.length = 0;
    project = next;
    save();
    refresh();
  }
  function apply(op) {
    commit(applyCommands(project, [op]));
  }
  function historyStep(from, to) {
    if (!from.length) return;
    pause();
    to.push(project);
    project = from.pop();
    save();
    refresh();
  }
  click('undo', () => historyStep(past, future));
  click('redo', () => historyStep(future, past));
  function update(patch) {
    if (rest) return patchBone(bone, patch);
    return { op: 'setKey', ...address(), ...values(), ...patch };
  }
  function choose(id) {
    pause();
    bone = id;
    refresh();
  }
  const paint = createStage(
    $('stage'),
    choose,
    () => ({ project, ...values() }),
    (start, x, y, angle) => {
      const patch = rotate ? { angle: start.angle + angle } : { x: start.x + x, y: start.y + y };
      project = applyCommands(start.project, [update(patch)]);
      draw();
      inspect();
    },
    (start) => {
      if (project !== start.project) commit(project, start.project);
    },
  );
  async function draw() {
    const token = ++epoch;
    const data = await renderer.sample(project, clipId, frame);
    if (token !== epoch) return;
    const prev = ghost && frame ? await renderer.sample(project, clipId, frame - 1) : null;
    if (token === epoch) paint(data, prev, project, bone, zoom, overlay);
  }
  new ResizeObserver(() => draw()).observe($('stage'));
  function fields(id, names, labels, fn) {
    $(id).replaceChildren(
      ...names.map((key, i) => {
        const label = document.createElement('label'),
          input = document.createElement('input');
        label.className = 'delta';
        input.type = 'number';
        input.id = key;
        input.step = 'any';
        label.append(labels[i], input);
        input.onchange = safe(() => apply(fn({ [key]: input.valueAsNumber })));
        return label;
      }),
    );
  }
  fields('values', ['x', 'y', 'angle'], ['X', 'Y', '旋转 °'], update);
  fields('pivots', ['pivotX', 'pivotY'], ['轴心 X', '轴心 Y'], (patch) => patchBone(bone, patch));
  $('order').onchange = safe(() => apply(patchBone(bone, { order: $('order').value })));
  for (const id of ['common', 'local'])
    click(id, () => {
      pause();
      directional = id === 'local';
      refresh();
    });
  function inspect() {
    const item = selected(),
      pose = values();
    document.querySelector('.right').classList.toggle('directional', directional);
    toggle('common', !directional);
    toggle('local', directional);
    $('local').textContent = { down: '正面', right: '侧面', up: '背面' }[canonicalView(project.dir)] + '微调';
    $('order').value = (directional ? viewBinding(item, project.dir) : item).order ?? 'auto';
    $('boneName').textContent = item.label;
    $('boneId').textContent = item.id;
    $('dropBone').disabled = createProject().bones.some((b) => b.id === bone);
    $('asset').textContent = item.image ? '自定义' : '默认';
    $('clear').disabled = !item.image;
    $('pivots').hidden = !item.image;
    $('pivots').style.display = item.image ? 'flex' : 'none';
    for (const key of ['x', 'y', 'angle', 'pivotX', 'pivotY'])
      $(key).value = +(pose[key] ?? binding()[key]).toFixed(2);
    toggle('key', !rest);
    toggle('rest', rest);
    $('insert').textContent = isKey() ? '◆ 删除当前关键帧' : '◇ 添加关键帧';
    if (rest) $('insert').textContent = directional ? '重置当前视角绑定' : '共用绑定 · 影响全部动作';
    $('insert').disabled = rest && !(directional && item.views?.[view()]);
  }
  function scrub(n) {
    frame = n;
    document.querySelector('output').textContent = String(n + 1).padStart(2, '0') + ' / ' + clip().frames;
    $('info').textContent =
      clip().name + '   ·   ' + selected().label + '   ·   ' + (rotate ? '横拖旋转' : '拖动关节');
    const track = $('track');
    Array.from(track.children).forEach((item, i) => item.classList.toggle('on', i === n));
    const current = track.children[n];
    if (current) {
      const right = current.offsetLeft + current.offsetWidth;
      if (current.offsetLeft < track.scrollLeft) track.scrollLeft = current.offsetLeft;
      if (right > track.scrollLeft + track.clientWidth) track.scrollLeft = right - track.clientWidth;
    }
    inspect();
    draw();
  }
  function refresh() {
    if (!selected()) bone = 'torso';
    if (!clip()) clipId = project.clips[0].id;
    frame = Math.min(frame, clip().frames - 1);
    $('undo').disabled = !past.length;
    $('redo').disabled = !future.length;
    $('count').textContent = project.bones.length;
    for (const name of ['name', 'cell', 'weapon']) $(name).value = project[name];
    for (const el of document.querySelectorAll('[data-dir]'))
      el.classList.toggle('on', el.dataset.dir === project.dir);
    options(
      'clip',
      project.clips.map((c) => [c.id, c.name]),
    );
    $('clip').value = clipId;
    $('fps').value = clip().fps;
    $('frames').value = clip().frames;
    toggle('loop', clip().loop);
    hierarchy(document.querySelector('nav'), project, bone, view(), choose, (id, patch) =>
      apply(patchBone(id, patch)),
    );
    timeline($('track'), project, clip(), view(), renderer, (n) => {
      pause();
      scrub(n);
    });
    scrub(frame);
  }
  options('cell', [
    [0, '剑士 A'],
    [1, '剑士 B'],
    ...['米拉', '罗兰', '格伦', '露娜', '罗莎', '艾拉', '巴洛', '莉莉',
      '薇拉', '芬', '托姆', '老皮', '妮可', '贝恩'].map((label, index) => [index + 2, label]),
  ]);
  options('weapon', [
    ['none', '徒手'],
    ['apprentice_sword', '学徒剑'],
    ['iron_sword', '铁剑'],
    ['gale_dualblade', '疾风双刃'],
  ]);
  options(
    'base',
    createProject().clips.map((c) => [c.id, c.name]),
  );
  for (const name of ['name', 'cell', 'weapon'])
    $(name).onchange = safe(() =>
      apply({ op: 'character', [name]: name === 'cell' ? +$('cell').value : $(name).value }),
    );
  for (const el of document.querySelectorAll('[data-dir]'))
    el.onclick = () => apply({ op: 'character', dir: el.dataset.dir });
  for (const prop of ['frames', 'fps'])
    $(prop).onchange = safe(() => apply({ op: 'updateClip', id: clipId, [prop]: $(prop).valueAsNumber }));
  $('clip').onchange = () => {
    pause();
    clipId = $('clip').value;
    save();
    frame = 0;
    refresh();
  };
  click('loop', () => apply({ op: 'updateClip', id: clipId, loop: !clip().loop }));
  click('insert', () =>
    apply(
      rest
        ? { op: 'clearView', id: bone, view: view() }
        : isKey()
          ? { op: 'removeKey', ...address() }
          : update({}),
    ),
  );
  click('dropBone', () => apply({ op: 'removeBone', id: bone }));
  click('clear', () => apply({ op: 'bindImage', id: bone, image: null }));
  for (const id of ['rest', 'key'])
    click(id, () => {
      rest = id === 'rest';
      inspect();
    });
  for (const id of ['move', 'rotate'])
    click(id, () => {
      rotate = id === 'rotate';
      toggle('move', !rotate);
      toggle('rotate', rotate);
      scrub(frame);
    });
  click('ghost', () => {
    toggle('ghost', (ghost = !ghost));
    draw();
  });
  click('bones', () => {
    toggle('bones', (overlay = !overlay));
    draw();
  });
  for (const id of ['less', 'more', 'zoom'])
    click(id, () => {
      zoom = id === 'zoom' ? 1 : Math.min(3, Math.max(0.5, zoom + (id === 'less' ? -0.25 : 0.25)));
      $('zoom').textContent = zoom * 100 + '%';
      draw();
    });
  function step(n) {
    scrub((frame + n + clip().frames) % clip().frames);
  }
  click('prev', () => {
    pause();
    step(-1);
  });
  click('next', () => {
    pause();
    step(1);
  });
  click('play', () => {
    if (timer) return pause();
    if (frame === clip().frames - 1) scrub(0);
    $('play').textContent = 'Ⅱ';
    timer = setInterval(
      () => (frame === clip().frames - 1 && !clip().loop ? pause() : step(1)),
      1000 / clip().fps,
    );
  });
  document.onkeydown = (e) => {
    if (dialog.open || $('actorPack').open || e.target.matches('input,select')) return;
    const action =
      (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'
        ? e.shiftKey
          ? 'redo'
          : 'undo'
        : { Space: 'play', ArrowLeft: 'prev', ArrowRight: 'next' }[e.code];
    if (action) {
      e.preventDefault();
      $(action).click();
    }
  };
  $('close').onclick = () => dialog.close();
  function modal(title, preview = false) {
    pause();
    $('title').textContent = title;
    $('prompt').hidden = $('ok').hidden = preview;
    $('preview').hidden = !preview;
    $('previewControls').hidden = true;
    dialog.showModal();
  }
  for (const type of ['addClip', 'addBone'])
    click(type, () => {
      const action = type === 'addClip';
      $('label').value = $('code').value = '';
      $('base').value = clip().base;
      $('preset').hidden = !action;
      $('preset').style.display = action ? 'block' : 'none';
      modal(action ? '新建动作' : '添加子骨骼 · ' + selected().label);
      dialog.querySelector('form').onsubmit = (e) => {
        e.preventDefault();
        try {
          const id = $('code').value,
            name = $('label').value;
          const next = applyCommands(project, [
            action
              ? { op: type, id, name, base: $('base').value }
              : { op: type, id, label: name, parent: bone },
          ]);
          if (action) {
            clipId = id;
            frame = 0;
          } else bone = id;
          dialog.close();
          commit(next);
        } catch (error) {
          $('title').textContent = error.message;
        }
      };
    });
  function pick(id, accept, fn) {
    click(id, () => {
      pause();
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.onchange = safe(() => fn(input.files[0]));
      input.click();
    });
  }
  function openProject(next) {
    directional = false;
    rest = false;
    clipId = next.clips.at(-1).id;
    frame = 0;
    bone = 'near-glove';
    commit(next);
  }
  click('new', () => {
    directional = false;
    rest = false;
    const next = createProject();
    next.name = '新角色';
    clipId = 'idle';
    bone = 'torso';
    frame = 0;
    commit(next);
    $('name').select();
  });
  pick('open', '.json', async (f) => openProject(await checked(JSON.parse(await f.text()))));
  pick('ops', '.json', async (f) =>
    commit(await checked(applyCommands(project, JSON.parse(await f.text())))),
  );
  pick('parts', 'image/png', async (f) => {
    const image = await createImageBitmap(f);
    try {
      commit(await importParts(project, image));
    } finally {
      image.close();
    }
  });
  pick('bind', 'image/png,image/webp', async (f) => {
    const reader = new FileReader();
    const image = await new Promise((ok, fail) => {
      reader.onload = () => ok(reader.result);
      reader.onerror = () => fail(reader.error);
      reader.readAsDataURL(f);
    });
    const decoded = await renderer.imageFor(image);
    apply({
      op: 'bindImage',
      id: bone,
      image,
      pivotX: decoded.width === 192 && decoded.height === 64 ? 32 : Math.floor(decoded.width / 2),
      pivotY: Math.floor(decoded.height / 2),
    });
  });
  click('demo', async () => {
    const { default: demo } = await import('./courier.json');
    openProject(await checked(structuredClone(demo)));
  });
  click('save', () =>
    saveFile(
      new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
      project.name + '.json',
    ),
  );
  click('kit', async () => saveKit(await makeKit(renderer, project)));
  click('pack', async () => {
    pause();
    const { openActorPack } = await import('./actor-pack.mjs');
    openActorPack($('actorPack'), renderer, project, commit);
  });
  click('export', async () => {
    pause();
    const { bundle } = await import('./bundle.mjs');
    const id = clipId;
    const { files } = await bundle(renderer, project, id);
    saveFile(zipFiles(files), id + '.zip');
  });
  async function preview(physics) {
    pause();
    const p = project,
      c = clip(),
      at = frame;
    const { showPreview } = await import('./preview.mjs');
    if (dialog.open) return;
    modal((physics ? '布娃娃骨架预览' : '游戏试播') + ' / ' + c.name, true);
    await showPreview({
      renderer,
      dialog,
      canvas: $('preview'),
      controls: $('previewControls'),
      project: p,
      clip: c,
      frame: at,
      physics,
    });
  }
  click('physics', () => preview(true));
  click('game', () => preview(false));
  refresh();
  save();
}

startStudio().catch((error) => {
  $('status').textContent = '工坊启动失败，请刷新重试';
  console.error(error);
});
