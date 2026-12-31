import { sword } from './visual.js';
import { controls } from './controls.js';
import { asset } from '../catalog.mjs';

const octants = ['right', 'se', 'down', 'sw', 'left', 'nw', 'up', 'ne'];
const labels = {
  idle: '待机',
  walk: '行走',
  run: '奔跑',
  attack: '攻击',
  windup: '蓄力',
  hurt: '受击',
  death: '倒地',
  crash_stop: '撞停',
  miss: '挥空',
  parried: '被格挡',
  front_guard: '正面格挡',
  rear_hit: '背后受击',
};
const names = ['右', '右下', '下', '左下', '左', '左上', '上', '右上'];

export function practice($, selected) {
  let stop;
  function close() {
    stop?.();
    stop = undefined;
    $('arena').hidden = true;
    document.body.classList.remove('playing');
    $('practice').textContent = '动作试玩';
  }
  $('practice').onclick = async () => {
    if (stop) return close();
    const { current, player } = selected();
    if (!player) return;
    $('practice').disabled = true;
    try {
      const blade =
        current.preview ? null : current.value === 'hero-sword'
          ? player
          : current.value === 'hero-four'
            ? await sword({ id: 'actor', value: 'hero-sword' }, controls(document.createDocumentFragment()))
            : null;
      if (selected().player !== player) return;
      stop = mount($, current, player, blade, close);
      $('arena').hidden = false;
      document.body.classList.add('playing');
      $('practice').textContent = '返回预览';
      $('practice').blur();
    } catch (e) {
      $('status').textContent = e.message;
    } finally {
      if (selected().player === player) $('practice').disabled = false;
    }
  };
}
function mount($, row, model, blade, close) {
  const events = new AbortController();
  const on = (target, event, fn) => target.addEventListener(event, fn, { signal: events.signal });
  const canvas = $('stageCanvas'),
    ctx = canvas.getContext('2d');
  const options = $('move'),
    stick = $('stick'),
    pad = stick.firstElementChild;
  const keys = new Set(),
    held = new Map();
  const directions = $('direction')?.dataset.views.split(',') ?? [row.value === 'stride' ? 'right' : 'down'];
  const clips = [
    ...(model.clips ?? [{ id: 'walk', duration: row.value === 'stride' ? 0.8 : model.duration }]),
  ];
  if (blade && model !== blade) clips.push(...blade.clips);
  if (model === blade) clips.push({ id: 'jump', name: '跳跃', duration: 0.96 });
  const find = (id) => clips.find((c) => c.id === id);
  const title = (clip) => labels[clip.id] ?? clip.name;
  const onlyWalk = !!model.drawWalk;
  const selected = find($('clip')?.value);
  options.replaceChildren(
    ...clips.map((c) => new Option(c.id === 'attack' && blade ? '直拳' : title(c), c.id)),
  );
  options.value = selected?.id ?? (blade ? 'cut0' : find('attack') ? 'attack' : find('walk') ? 'walk' : clips[0].id);
  const name = row.name ?? asset(row).name;
  const initial = $('direction')?.value || directions[0];
  let facing, x, y, time, step, active, age, queue, combo, comboLeft, pointer, dx, dy, request, previous;
  function release() {
    keys.clear();
    held.clear();
    pointer = null;
    dx = dy = 0;
    pad.style.transform = '';
    for (const b of $('keys').children) b.classList.remove('held');
  }
  function reset() {
    release();
    facing = initial;
    x = 320;
    y = 238;
    time = step = age = queue = combo = comboLeft = 0;
    active = null;
  }
  reset();
  const down = (key) => keys.has(key) || [...held.values()].includes(key);
  function play(clip) {
    if (!clip) return;
    active = clip;
    age = 0;
    combo = clip.stage === undefined ? 0 : (clip.stage + 1) % 3;
    comboLeft = 0.46;
  }
  function press(key) {
    if (key === 'j') {
      if (active?.stage !== undefined) {
        queue = Math.min(2 - active.stage, queue + 1);
        return;
      }
      play(blade ? find('cut' + combo) : (find('attack') ?? find(options.value) ?? find('walk')));
    } else if (key === 'k' || key === ' ') {
      queue = 0;
      play(find('jump') ?? find('windup'));
    }
  }
  const commands = $('keys');
  commands.replaceChildren();
  function button(text, key) {
    const b = document.createElement('button');
    b.textContent = text;
    b.dataset.key = key;
    on(b, 'pointerdown', (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      held.set(e.pointerId, key);
      b.classList.add('held');
      press(key);
    });
    on(b, 'lostpointercapture', (e) => {
      held.delete(e.pointerId);
      b.classList.remove('held');
    });
    commands.append(b);
  }
  if (blade) button('格挡', 'l');
  if (find('jump') || find('windup') || blade) button(blade ? '跳跃' : '蓄力', 'k');
  button(blade ? '挥剑' : onlyWalk ? '迈步' : find('attack') ? '攻击' : '动作', 'j');
  $('help').textContent = onlyWalk
    ? 'WASD 移动 · 当前仅有' + (row.value === 'stride' ? '长腿侧向' : '正面') + '步态'
    : blade
      ? 'WASD 跑步 · Shift 慢走 · J 连斩 · K 跳跃 · L 格挡'
      : find('attack') ? 'WASD 移动 · J 攻击 · K 蓄力' : 'WASD 移动 · J 播放所选动作';
  on($('once'), 'click', () => {
    queue = 0;
    play(find(options.value));
  });
  on($('reset'), 'click', reset);
  on(window, 'keydown', (e) => {
    if (e.key === 'Escape') return close();
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const key = e.key.toLowerCase();
    if (!['w', 'a', 's', 'd', 'j', 'k', 'l', 'shift', ' '].includes(key)) return;
    e.preventDefault();
    keys.add(key);
    press(key);
  });
  on(window, 'keyup', (e) => keys.delete(e.key.toLowerCase()));
  on(window, 'blur', release);
  on(document, 'visibilitychange', release);
  function steer(e) {
    if (e.pointerId !== pointer) return;
    const b = stick.getBoundingClientRect(),
      r = b.width * 0.34;
    const u = (e.clientX - b.x - b.width / 2) / r,
      v = (e.clientY - b.y - b.height / 2) / r;
    const length = Math.max(1, Math.hypot(u, v));
    dx = u / length;
    dy = v / length;
    pad.style.transform = 'translate(' + dx * r + 'px,' + dy * r + 'px)';
  }
  on(stick, 'pointerdown', (e) => {
    if (pointer != null) return;
    pointer = e.pointerId;
    stick.setPointerCapture(pointer);
    steer(e);
  });
  on(stick, 'pointermove', steer);
  on(stick, 'lostpointercapture', (e) => {
    if (e.pointerId === pointer) {
      pointer = null;
      dx = dy = 0;
      pad.style.transform = '';
    }
  });
  function update(now) {
    const dt = previous ? Math.min(0.08, (now - previous) / 1000) : 0;
    previous = now;
    const vx = dx + Number(down('d')) - Number(down('a')),
      vy = dy + Number(down('s')) - Number(down('w'));
    const length = Math.hypot(vx, vy);
    if (active) {
      age += dt;
      if (age >= active.duration) {
        active = null;
        if (queue) {
          queue--;
          play(find('cut' + combo));
        }
      }
    } else if ((comboLeft -= dt) <= 0) combo = 0;
    const guard = !active && blade && down('l');
    const moving = length > 0.16 && !active && !guard;
    const run = moving && !down('shift') && !!(blade || find('run'));
    if (moving || (active && age === dt && length > 0.16)) {
      const oct = (Math.round((Math.atan2(vy, vx) * 4) / Math.PI) + 8) % 8;
      const dir = octants[oct];
      facing = directions.includes(dir)
        ? dir
        : directions.length === 1
          ? directions[0]
          : vx < 0
            ? (directions.includes('left')?'left':directions[0])
            : (directions.includes('right')?'right':directions[0]);
    }
    if (moving) {
      const speed = ((run ? 200 : 112) * dt) / length;
      x = Math.max(72, Math.min(568, x + vx * speed));
      y = Math.max(153, Math.min(329, y + vy * speed));
      step = (step + dt / (run ? 0.56 : 0.8)) % 1;
    }
    time += dt;
    const id = active?.id ?? (guard ? 'guard' : run ? 'run' : moving ? 'walk' : 'idle');
    const clip = active ?? find(id) ?? (model !== blade ? find('idle') ?? clips[0] : undefined);
    const t = active
      ? age / active.duration
      : guard
        ? 0.4
        : moving
          ? step
          : clip
            ? (time / clip.duration) % 1
            : 0;
    const direction = names[octants.indexOf(facing)];
    const action = active
      ? active.id === 'attack' && blade
        ? '直拳'
        : title(active)
      : guard
        ? '格挡'
        : labels[id];
    $('motion').textContent = name + '　/　' + direction + ' · ' + action;
    canvas.dataset.action = id;
    canvas.dataset.direction = facing;
    canvas.dataset.actor = asset(row).key;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 640, 360);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#060d1f70';
    ctx.beginPath();
    ctx.ellipse(0, 1, 47, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    if (id === 'jump') ctx.translate(0, -32 * Math.sin(Math.PI * t));
    ctx.scale(1.27, 1.27);
    if (onlyWalk) model.drawWalk(ctx, t);
    else if (clip?.stage !== undefined) blade.drawClip(ctx, clip, t, facing);
    else if (clip && model !== blade) model.drawClip(ctx, clip, t, facing);
    else
      blade.drawBase(ctx, facing, {
        time,
        moving,
        sprint: !!run,
        stride: step,
        defense: guard ? { kind: 'guard', progress: 1 } : undefined,
        jump: id === 'jump' ? t : undefined,
      });
    ctx.restore();
    request = requestAnimationFrame(update);
  }
  request = requestAnimationFrame(update);
  return () => {
    events.abort();
    cancelAnimationFrame(request);
    release();
    commands.replaceChildren();
  };
}
