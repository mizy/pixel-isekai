import { previewTarget } from './creatures.mjs';
import { paintCreature, drawActor, sampleActorRig } from '../../../../src/animation/index.ts';
import { openLibrary, poseOf, replayView, audit } from './library.mjs';
const $ = (s) => document.querySelector(s);
const canvas = $('canvas'),
  ctx = canvas.getContext('2d'),
  asset = $('#asset'),
  clip = $('#clip'),
  liveClip = $('#live-clip'),
  time = $('#time'),
  duel = $('#duel'),
  bones = $('#bones');
const args = new URLSearchParams(location.search);
const lib = await openLibrary(args.get('batch') ?? 'sample');
let item,
  seconds = 0,
  hz = 12,
  frames = 12,
  playing = true,
  game = false,
  skeleton = false,
  rate = 1,
  last = 0;
let fight;
const dirs = ['left', 'down', 'right', 'up'];
function setup() {
  seconds = 0;
  const source = item.source ?? item.creature,
    replay = item.duel ?? lib.replay;
  const motion = source?.clips.find((m) => m.id === clip.value);
  hz = game ? replay.hz : (motion?.fps ?? 6);
  frames = game ? replay.frames.length : (motion?.frames ?? item.sheet.cols);
  time.max = frames - 1;
  time.value = 0;
  $('output').value = '';
  duel.setAttribute('aria-pressed', game);
  bones.disabled = game || !source;
  clip.disabled = game || !source;
  clip.hidden = game;
  liveClip.hidden = !game || !item.skin;
  $('#status').textContent = game
    ? '模拟战 · 仅替换显示角色'
    : item.creature
      ? '异形骨骼 · ' + item.creature.views.right.length + ' 关节'
      : item.source
        ? '实时骨骼 · ' + item.source.bones.length + ' 骨骼'
        : item.type === 'legacy'
          ? '兼容图集'
          : item.type === 'texture'
            ? '原始纹理 · ' + item.density + '×'
            : item.type === 'district'
              ? '道路布局样板'
              : '正交转台 · 8 向';
}
function select() {
  item = lib.items[asset.selectedIndex];
  const review = new URLSearchParams(args);
  review.set('asset', item.id);
  review.delete('fight');
  review.delete('audit');
  $('header a').href = './moves.html?' + review;
  game = false;
  duel.disabled = !item.duel && !item.source?.resident;
  fight = duel.disabled ? null : replayView(canvas, { ...lib, replay: item.duel ?? lib.replay }, item.skin);
  skeleton = false;
  bones.setAttribute('aria-pressed', 'false');
  clip.replaceChildren(
    ...(item.actions ?? ['预览']).map(
      (a) =>
        new Option(
          {
            strike1: '斜斩',
            strike2: '反撩',
            strike3: '重劈',
            attack: '出击',
            hurt: '受击',
            windup: '蓄力',
            idle: '待机',
            walk: '行走',
            run: '奔跑',
            cast: '施法',
            jump: '跳跃',
            dash: '冲刺',
            guard: '举盾',
            dodge: '闪避',
            beacon: '举灯',
          }[a] ?? a,
          a,
        ),
    ),
  );
  if (item.focus) clip.value = item.focus;
  setup();
}
function draw(f) {
  const dpr = Math.min(devicePixelRatio, 3),
    w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  if (game) {
    const active = fight(item, seconds);
    if (active && active !== liveClip.textContent) liveClip.textContent = active;
    return;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (item.creature) {
    const scale = Math.min(w / 201, (h - 30) / 55);
    dirs.forEach((dir, i) => {
      const x = ((i + 0.5) * w) / 4,
        y = h * 0.57;
      ctx.fillStyle = '#9bbbbf';
      ctx.textAlign = 'center';
      ctx.fillText(['左', '正', '右', '背'][i], x, h - 10);
      const target = previewTarget(dir, item.creature.reach);
      paintCreature(
        ctx,
        item.skin,
        {
          clip: clip.value,
          dir,
          frame: item.creature.clips.find((c) => c.id === clip.value).loop
            ? seconds * hz
            : Math.min(frames - 1, seconds * hz),
          target,
        },
        x,
        y,
        scale,
        skeleton,
      );
    });
  } else if (item.source) {
    const scale = Math.min(w / 151, (h - 22) / 35);
    dirs.forEach((dir, i) => {
      const pose = poseOf(dir, clip.value, seconds),
        x = ((i + 0.5) * w) / 4,
        y = h * 0.785;
      ctx.fillStyle = '#9bbbbf';
      ctx.textAlign = 'center';
      ctx.fillText(['左', '正', '右', '背'][i], x, h - 12);
      drawActor(ctx, item.cell, x, y, { ...pose, sheets: lib.assets.actors }, scale);
      if (!skeleton) return;
      const { joints } = sampleActorRig(lib.assets.actors, item.cell, pose, { x, y }, scale).live;
      for (const [key, p] of Object.entries(joints))
        if (p) {
          ctx.fillStyle = key.endsWith('Hand') ? '#ffc248' : '#83fff3';
          ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
        }
    });
  } else {
    const { cols, rows, w: sw, h: sh } = item.sheet;
    const n = rows;
    const scale = Math.min(w / (n * sw), (h - 20) / sh);
    ctx.imageSmoothingEnabled = item.type !== 'legacy';
    for (let i = 0; i < n; i++)
      ctx.drawImage(
        item.image,
        (f % cols) * sw,
        i * sh,
        sw,
        sh,
        ((i + 0.5) * w) / n - (sw * scale) / 2,
        (h - sh * scale) / 2 + 8,
        sw * scale,
        sh * scale,
      );
  }
}
function pause() {
  playing = false;
  $('#play').textContent = '播放';
}
asset.onchange = select;
clip.onchange = setup;
duel.onclick = () => {
  game = !game;
  setup();
};
bones.onclick = () => {
  skeleton = !skeleton;
  bones.setAttribute('aria-pressed', skeleton);
};
$('#play').onclick = () => {
  if (playing) pause();
  else {
    playing = true;
    $('#play').textContent = '暂停';
  }
};
$('#speed').onclick = (e) => {
  rate = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1;
  e.target.textContent = rate + '×';
};
time.oninput = () => {
  pause();
  seconds = Number(time.value) / hz;
};
$('#step').onclick = () => {
  pause();
  seconds = ((Math.floor(seconds * hz + 0.00001) + 1) % frames) / hz;
};
asset.replaceChildren(...lib.items.map((it) => new Option(it.name ?? it.id, it.id)));
if (args.has('asset') && lib.items.some((i) => i.id === args.get('asset'))) asset.value = args.get('asset');
select();
if (args.has('fight') && fight) duel.click();
let raf;
function update(now) {
  if (playing) seconds = (seconds + (Math.min(80, now - last) * rate) / 1000) % (frames / hz);
  last = now;
  // A counter is an acknowledgement that this frame really finished drawing.
  const f = Math.floor(seconds * hz + 1e-7) % frames;
  draw(f);
  time.value = f;
  $('output').value = f + 1 + ' / ' + frames;
  raf = requestAnimationFrame(update);
}
window.addEventListener('pagehide', (e) => {
  if (!e.persisted) {
    cancelAnimationFrame(raf);
    lib.release();
  }
});
if (args.has('audit')) window.report = audit(lib);
update(performance.now());
document.body.dataset.ready = '1';
