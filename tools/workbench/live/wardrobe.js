import { wardrobeSources } from './wardrobe-sources.js';
import { showParts } from './wardrobe-library.js';
import { reviewSurface } from './wardrobe-review.js';
import { label, timeline } from './controls.js';

import { labels } from './resident-preview.js';

const skins = { base: '基础装', look: '换装', original: '正式搭配' };
const faces = ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'];
export async function wardrobePlayer(ui, directions, preview) {
  const lib = await wardrobeSources(preview);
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
  const clips = Object.entries(lib.pack.views.down.frames)
    .map(([id, seq]) => ({ id, name: id === 'reception' ? '接待待机' : labels[id]??id, duration: seq.length / 25 }));
  if (lib.preview.actor === 'hero-four') {
    for (const [index, duration] of [.34, .36, .52].entries()) {
      const id = 'cut' + index;
      if (!clips.some(clip => clip.id === id)) clips.push({ id, name: labels[id], duration });
    }
  }
  clips.push({ id: 'turn', duration: 8, name: '八向转身', manual: true });
  const expressions={speak:'说话',think:'思考',surprise:'惊讶'};
  for(const [id,name] of Object.entries(expressions)) clips.push({id,name,duration:3.65,manual:true});
  function paint(ctx, id, t, dir, size, skin) {
    const slots = fitting.slots();
    lib.draw(ctx, id, t, dir, size, skin, slots, joints.value === 'on');
  }
  const player = timeline(ui, clips, (ctx, clip, t, solo) => {
    if(Object.hasOwn(expressions,clip.id)){
      if(solo)return lib.portrait(ctx,clip.id,t,fitting.slots(),-55,-112,110);
      if(outfit.value==='reference'||outfit.value==='all'){
        lib.portrait(ctx,clip.id,t,outfit.value==='all'?'base':lib.preview.actor,10,44,252);
        lib.portrait(ctx,clip.id,t,fitting.slots(),278,44,252);
      }else lib.portrait(ctx,clip.id,t,fitting.slots());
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
    ctx.translate(270, 281);
    pair(dir, false);
    ctx.restore();
  });
  // Keep the action and facing selectors next to the preview on narrow screens.
  const before = preset.parentElement;
  const panel = before.parentNode;
  for (const id of ['clip', 'direction']) before.before(panel.querySelector('#' + id).parentElement);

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
  const legend = document.createElement('small');
  panel.append(legend);
  outfit.oninput = () => {
    legend.textContent = outfit.value === 'diff' ? '蓝色缺失 · 红色多出 · 金色颜色变化' : '';
  };
  return Object.assign(player, {
    practiceClips: clips.filter(clip => !clip.manual),
    ...(lib.preview.actor === 'hero-four' && { practiceSwordSheets: () => lib.configure(fitting.slots()) }),
    thumbnail(ctx,t,size){
      const action=document.getElementById('clip').value;
      lib.portrait(ctx,Object.hasOwn(expressions,action)?action:'speak',t,fitting.slots(),0,0,size);
    },
    source: '八向实时预览 · ' + (clips.length - 1) + ' 组动作' });
}
