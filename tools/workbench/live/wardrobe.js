import { wardrobeSources } from './wardrobe-sources.js';
import { showParts } from './wardrobe-library.js';
import { reviewSurface } from './wardrobe-review.js';
import { label, timeline } from './controls.js';
import { groupControls } from './wardrobe-controls.js';
import { drawPortraitPanel } from './actor-portrait-panel.js';

import { bodyNames, standardView } from './wardrobe-bodies.js';
import { labels } from './resident-preview.js';

const skins = { base: '基础装', look: '换装', original: '正式搭配' };
const faces = ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'];
const portraitViews = { portrait: 'stage', dialog: 'dialog', sheet: 'sheet' };
const dialogueLine = '欢迎来到公会，今天想接哪一份委托？';
export async function wardrobePlayer(ui, directions, preview) {
  const lib = await wardrobeSources(preview);
  const factory = location.pathname === '/actor' && !window.studioFiles;
  const standard = factory && preview.body ? await standardView(preview.body) : null;
  const expressions = { speak: '说话', think: '思考', surprise: '惊讶' };
  const body = factory && ui.select('体型', bodyNames, 'wardrobeBody');
  if (body) body.value = preview.body ?? lib.body;
  const mood =
    factory && ui.select('表情', { neutral: '自然', blink: '眨眼', ...expressions }, 'wardrobeMood');
  const preset = ui.select(
    '预览搭配',
    Object.fromEntries(Object.entries(lib.looks).map(([k, v]) => [k, v.name])),
    'wardrobeSet',
  );
  preset.value = lib.preview.look;
  const outfit = ui.select(
    '视图',
    {
      look: '当前搭配',
      ...(factory && { portrait: '正脸模式', dialog: '对话面板', sheet: '属性面板' }),
      reference: '与正式搭配对照',
      all: '与基础装对照',
      overlay: '半透明叠加',
      diff: '差异高亮',
    },
    'wardrobe',
  );
  const joints = ui.select('骨点', { off: '隐藏', on: '显示' }, 'wardrobeJoints');
  const review = reviewSurface(),
    grid = directions(ui);
  const clips = Object.entries(lib.pack.views.down.frames).map(([id, seq]) => ({
    id,
    name: id === 'reception' ? '接待待机' : (labels[id] ?? id),
    duration: seq.length / 25,
  }));
  if (lib.preview.actor === 'hero-four') {
    for (const [index, duration] of [0.34, 0.36, 0.52].entries()) {
      const id = 'cut' + index;
      if (!clips.some((clip) => clip.id === id)) clips.push({ id, name: labels[id], duration });
    }
  }
  clips.push({ id: 'turn', duration: 8, name: '八向转身', manual: true });
  if (standard) clips.push({ id: 'standard', name: '素体标定图', duration: 1, manual: true });
  for (const [id, name] of Object.entries(expressions))
    clips.push({ id, name, duration: 3.65, manual: true });
  function paint(ctx, id, t, dir, size, skin) {
    const slots = fitting.slots();
    lib.draw(ctx, id, t, dir, size, skin, slots, joints.value === 'on', body?.value, mood?.value);
  }
  const player = timeline(ui, clips, (ctx, clip, t, solo) => {
    const portraitMode = factory ? portraitViews[outfit.value] : undefined;
    if (portraitMode && !solo) {
      const emotion = mood?.value ?? 'neutral';
      drawPortraitPanel(ctx, portraitMode, {
        emotion,
        t,
        info: portraitInfo(),
        face: (x, y, size) => lib.portrait(ctx, emotion, t, fitting.slots(), x, y, size, body?.value),
      });
      return;
    }
    if (clip.id === 'standard') return standard.paint(ctx, direction.value);
    if (Object.hasOwn(expressions, clip.id)) {
      const emotion = mood?.value ?? clip.id;
      const target = body?.value;
      if (solo) return lib.portrait(ctx, emotion, t, fitting.slots(), -55, -112, 110, target);
      if (outfit.value === 'reference' || outfit.value === 'all') {
        lib.portrait(
          ctx,
          emotion,
          t,
          outfit.value === 'all' ? 'base' : lib.preview.actor,
          10,
          44,
          252,
          outfit.value === 'all' ? target : undefined,
        );
        lib.portrait(ctx, emotion, t, fitting.slots(), 278, 44, 252, target);
      } else lib.portrait(ctx, emotion, t, fitting.slots(), 120, 20, 300, target);
      return;
    }
    const turn = clip.id === 'turn',
      id = turn ? 'idle' : clip.id;

    const dir = turn ? faces[Math.floor(t * 8) % 8] : document.getElementById('direction').value;
    const keys =
      outfit.value === 'reference'
        ? ['original', 'look']
        : outfit.value === 'all'
          ? ['base', 'look']
          : [outfit.value];
    if (solo) return paint(ctx, id, t, solo, 0.083, outfit.value === 'base' ? 'base' : 'look');
    const air = ['jump', 'kick', 'dash'].includes(id);
    function pair(face, overview) {
      const size = overview ? (air ? 0.076 : keys.length === 2 ? 0.098 : 0.107) : air ? 0.18 : 0.232;
      if (['overlay', 'diff'].includes(outfit.value)) {
        const iou = review(ctx, outfit.value, size, (c, skin, k) =>
          paint(c, id, turn ? (t * 8) % 1 : t, face, k, skin),
        );
        label(ctx, '轮廓 ' + iou, 0, overview ? 12 : 33, overview ? 10 : 13, '#9deacc');
        return;
      }
      for (const [j, skin] of keys.entries()) {
        const x = (j - (keys.length - 1) / 2) * (overview ? 63 : 260);
        ctx.save();
        ctx.translate(x, 0);
        ctx.fillStyle = '#0b142676';
        ctx.beginPath();
        ctx.ellipse(0, 1, 170 * size, 28 * size, 0, 0, 2 * Math.PI);
        ctx.fill();
        paint(ctx, id, turn ? (t * 8) % 1 : t, face, size, skin);
        ctx.restore();
        if (!overview)
          label(
            ctx,
            skin === 'look' ? fitting.name : skins[skin],
            x,
            32,
            13,
            j === 0 ? '#8cebd2' : '#e2edff',
          );
      }
    }
    if (!dir) return grid(ctx, (face) => pair(face, true));
    ctx.save();
    if (outfit.value === 'look' && mood && mood.value !== 'neutral') {
      lib.portrait(ctx, mood.value, t, fitting.slots(), 8, 8, 109, body.value);
      label(ctx, '正脸 · ' + mood.selectedOptions[0].text, 62, 133, 12, '#9deacc');
    }
    ctx.translate(270, 281);
    pair(dir, false);
    ctx.restore();
  });
  // Keep the action and facing selectors next to the preview on narrow screens.
  const before = preset.parentElement;
  const panel = before.parentNode;
  if (!factory) for (const id of ['clip', 'direction']) before.before(panel.querySelector('#' + id).parentElement);

  const clip = panel.querySelector('#clip'),
    direction = panel.querySelector('#direction');
  let savedClip;
  function syncPortrait() {
    if (!factory) return;
    const on = Object.hasOwn(portraitViews, outfit.value);
    clip.parentElement.hidden = on;
    direction.parentElement.hidden = on;
    if (on) {
      if (savedClip === undefined) savedClip = clip.value;
      clip.value = 'speak';
    } else if (savedClip !== undefined) {
      clip.value = savedClip;
      savedClip = undefined;
    }
  }
  if (factory) {
    clip.oninput = () => {
      if (Object.hasOwn(expressions, clip.value)) mood.value = clip.value;
      if (clip.value === 'standard') {
        body.value = preview.body;
        outfit.value = 'look';
        mood.value = 'neutral';
      }
    };
    for (const control of [body, mood, outfit, joints, preset.parentElement])
      control.addEventListener('input', (e) => {
        const inPortrait = Object.hasOwn(portraitViews, outfit.value);
        if (clip.value === 'standard' && e.target === body && !inPortrait) {
          if (body.value !== preview.body) preview.open('actor-' + body.value + '-base');
          return;
        }
        if (e.target === mood && !direction.value && mood.value !== 'neutral' && outfit.value === 'look')
          direction.value = 'down';
        if (
          clip.value === 'standard' &&
          !inPortrait &&
          (preset.parentElement.contains(e.target) || [mood, outfit, joints].includes(e.target))
        )
          clip.value = 'idle';
        if (e.target === mood && !inPortrait && Object.hasOwn(expressions, clip.value)) {
          if (Object.hasOwn(expressions, mood.value)) clip.value = mood.value;
          else {
            clip.value = 'idle';
            outfit.value = 'portrait';
          }
        }
      });
    outfit.addEventListener('input', syncPortrait);
    syncPortrait();
  }
  function portraitInfo() {
    const byId = (id) => document.getElementById(id);
    const mode = byId('mode')?.textContent ?? '';
    const leaf = document.querySelector('#library button[aria-current="true"]');
    const pending = leaf?.dataset.pending === 'true' || /^待审/.test(mode);
    return {
      name: byId('name')?.textContent || lib.preview.actor || '',
      body: byId('wardrobeBody')?.selectedOptions?.[0]?.textContent ?? lib.body,
      look: fitting.name,
      mood: mood?.selectedOptions?.[0]?.textContent ?? '自然',
      state: pending ? '待审' : /^已入库/.test(mode) || leaf ? '已入库' : '',
      filled: Object.values(fitting.slots()).filter(Boolean).length,
      phrase: dialogueLine,
    };
  }
  const steps = document.createElement('div');
  steps.className = 'line';
  panel.append(steps);
  for (const [title, sign] of [
    ['上一帧', -1],
    ['下一帧', 1],
  ]) {
    const step = ui.button(title, () => {
      const seek = document.getElementById('seek');
      seek.value = String(
        Math.round(((Math.round((Number(seek.value) * player.duration) / 40) + sign) * 40) / player.duration),
      );
      seek.dispatchEvent(new Event('input', { bubbles: true }));
    });
    step.className = 'wardStep';
    steps.append(step);
  }
  const fitting = showParts(panel, lib, preset);
  if (standard) {
    fitting.anatomy = standard.parts.panel;
    standard.parts.refresh = () => {
      lib.setBodyVariant(standard.parts.variant, standard.parts.texture);
      clip.value = 'standard';
      clip.dispatchEvent(new Event('input', { bubbles: true }));
    };
  }
  const legend = document.createElement('small');
  legend.className = 'wardLegend';
  panel.append(legend);
  outfit.oninput = () => {
    legend.textContent = outfit.value === 'diff' ? '蓝色缺失 · 红色多出 · 金色颜色变化' : '';
  };
  if (factory) groupControls(panel, steps, legend);
  return Object.assign(player, {
    fitting,
    pickView: (x) => (clip.value === 'standard' ? standard.pick(x) : undefined),
    practiceClips: clips.filter((clip) => !clip.manual),
    ...(lib.preview.actor === 'hero-four' && { practiceSwordSheets: () => lib.configure(fitting.slots()) }),
    thumbnail(ctx, t, size) {
      const action = clip.value;
      if (action === 'standard') return standard.thumbnail(ctx, size);
      lib.portrait(
        ctx,
        mood?.value ?? (Object.hasOwn(expressions, action) ? action : 'speak'),
        t,
        fitting.slots(),
        0,
        0,
        size,
        body?.value,
      );
    },
    source: '八向实时预览 · ' + (clips.length - 1) + ' 组动作',
  });
}
