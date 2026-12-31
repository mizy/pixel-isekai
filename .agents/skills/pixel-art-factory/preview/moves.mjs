import { createStage } from './crescent.mjs';
import { drill } from './cues.mjs';
import { createAssetLibrary } from '../../../../src/assets/index.ts';
import { drawActor, sampleActorRig, battlePose } from '../../../../src/animation/index.ts';
import {
  WEAPONS,
  WEAPON_BY_ID,
  weaponStage,
  ACTIVE_SKILL_BY_ID,
  ACTION_SAMPLING,
  ACTOR_ATLAS,
} from '../../../../src/data/index.ts';

const $ = (id) => document.querySelector(id);
const weapon = $('#weapon'),
  dir = $('#dir'),
  time = $('#time'),
  nav = $('nav'),
  canvas = $('canvas');
const ctx = canvas.getContext('2d');
const form = $('#form');

const names = {
  sword: ['踏步横斩', '反手上挑', '举剑重劈'],
  spear: ['探步直刺', '回抽挑刺', '转身横扫'],
  staff: ['抡棍上撩', '压棍下扫', '旋身环扫'],
  bow: ['开弓速射', '沉身追射', '满弓劲射'],
  fist: ['踏步刺拳', '拧腰摆拳', '蹬地升拳'],
  relic: ['聚星 · 火球', '落杖 · 冰环'],
};
const lease = createAssetLibrary().acquire();
const { actors } = await lease.ready;
const stageFrame = createStage(ctx, actors);
const query = new URLSearchParams(location.search);
if (Array.from(form.options).some((o) => o.value === query.get('form'))) form.value = query.get('form');
const back = new URLSearchParams(query);
back.delete('form');
back.delete('moves');
back.delete('weapon');
$('header a').href = './index.html?' + back;
weapon.replaceChildren(...WEAPONS.map((w) => new Option(w.name, w.id)), new Option('星辉法杖', 'relic'));
weapon.value = Array.from(weapon.options).some((o) => o.value === query.get('weapon'))
  ? query.get('weapon')
  : 'iron_sword';
let clips = [],
  elapsed = 0,
  span = 0,
  chosen = -1,
  playing = true,
  bones = false,
  raf,
  last = performance.now();
function mode() {
  return weapon.value === 'iron_sword' ? form.value : 'base';
}
function cue(stage) {
  return mode() === 'duel' ? drill[stage] : undefined;
}
function select(stage = -1) {
  form.hidden = weapon.value !== 'iron_sword';
  $('#contact').textContent = mode() === 'duel' ? '命中帧' : '出手帧';
  chosen = stage;
  elapsed = span = 0;
  const def = WEAPON_BY_ID[weapon.value];
  const family = def?.family ?? 'relic';
  const labels = names[family];
  clips = [];
  const buttons = ['连续播放', ...labels].map((name, i) => {
    const b = document.createElement('button');
    b.textContent = name;
    b.setAttribute('aria-pressed', String(i - 1 === chosen));
    b.onclick = () => {
      select(i - 1);
      play(true);
    };
    return b;
  });
  nav.replaceChildren(...buttons);
  labels.forEach((label, i) => {
    if (stage !== -1 && stage !== i) return;
    const key = i ? 'frost' : 'fire';
    const spell = def ? undefined : ACTIVE_SKILL_BY_ID[key];
    const base = def ? weaponStage(def, i) : null;
    const duration = base ? base.dur / def.speed : ACTION_SAMPLING.castSeconds;
    const release = base ? base.hitAt / def.speed : spell.windup;
    const contact = cue(i)?.elapsed ?? release;
    clips.push({ start: span, duration, contact, spell, label, stage: i, button: buttons[i + 1] });
    span += duration;
  });
  time.max = span;
  $('#ticks').replaceChildren(
    ...clips.map((c) => {
      const marker = document.createElement('i');
      marker.style.left = ((c.start + c.contact) / span) * 100 + '%';
      return marker;
    }),
  );
  $('#type').textContent =
    weapon.selectedOptions[0].text +
    '  /  ' +
    (mode() !== 'base' ? form.selectedOptions[0].text : def ? '普攻' : '遗物施法');
  render();
}
function active() {
  return clips.find((m) => elapsed < m.start + m.duration) ?? clips.at(-1);
}
function poseAt({ start, stage, spell, duration, contact }, t) {
  const record = cue(stage);
  const hit = record && t >= record.elapsed ? record : undefined;
  return {
    sheets: actors,
    swordForm: mode() === 'base' ? undefined : 'crescent',
    ...battlePose(
      {
        dir: dir.value,
        phase: 0,
        moving: false,
        animT: 0,
        hurtT: 0,
        flashT: 0,
        attackStage: stage,
        attackT: spell ? 0 : duration - t,
        attackDur: duration,
        attackHitAt: contact,
        attackElapsed: t,
        castT: spell ? duration - t : 0,
      },
      {
        hit,
        time: start + t,
        weapon: spell ? undefined : weapon.value,
        starStaff: spell?.presentation,
        pending: spell && t < contact ? { t: contact - t, windup: contact } : null,
      },
    ),
  };
}
// Tint the complete silhouette once so overlapping limbs don't accumulate opacity.
const shadow = document.createElement('canvas').getContext('2d');
function overlay(clip, t, origin, scale) {
  if (shadow.canvas.width !== canvas.width || shadow.canvas.height !== canvas.height) {
    shadow.canvas.width = canvas.width;
    shadow.canvas.height = canvas.height;
  }
  const { width, height } = canvas;
  shadow.setTransform(ctx.getTransform());
  shadow.imageSmoothingEnabled = false;
  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = 0.38;
  for (const [offset, color] of [
    [-0.05, '#77edff'],
    [0.05, '#ffb960'],
  ]) {
    const sample = t + offset;
    if (sample < 0 || sample >= clip.duration) continue;
    shadow.clearRect(0, 0, width, height);
    drawActor(shadow, 0, origin.x, origin.y, poseAt(clip, sample), scale);
    shadow.save();
    shadow.globalCompositeOperation = 'source-in';
    shadow.fillStyle = color;
    shadow.fillRect(0, 0, width, height);
    shadow.restore();
    ctx.drawImage(shadow.canvas, 0, 0);
  }
  ctx.restore();
}
function render() {
  const clip = active(),
    { start, contact, duration } = clip;
  const local = elapsed - start;
  const t = Math.abs(local - contact) < 1e-8 ? contact : local;
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    r = Math.min(3, devicePixelRatio);
  if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) {
    canvas.width = Math.round(w * r);
    canvas.height = Math.round(h * r);
  }
  ctx.setTransform(r, 0, 0, r, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = false;
  const pose = poseAt(clip, t);
  const duel = mode() === 'duel',
    show = duel || mode() === 'air';
  const vertical = duel && ['up', 'down'].includes(pose.dir);
  const size = Math.min(h * (vertical ? 0.58 : show ? 0.71 : 0.74), w * 0.36);
  const scale = size / (ACTOR_ATLAS.heroWidth * ACTOR_ATLAS.zoomFactor);
  const origin = {
    x: w / 2 + (duel ? ({ right: -1, left: 1 }[pose.dir] ?? 0) * size * 0.32 : 0),
    y: h * (vertical ? (pose.dir === 'up' ? 0.91 : 0.64) : 0.8),
  };
  const finish = show
    ? stageFrame({ w, h, pose, clip, t, origin, scale, unit: size / 96, hit: cue(clip.stage) })
    : null;
  if (!$('#legend').hidden) overlay(clip, t, origin, scale);
  drawActor(ctx, 0, origin.x, origin.y, pose, scale);
  finish?.();
  const live = sampleActorRig(actors, 0, pose, origin, scale)?.live;
  if (bones && live) {
    const j = live.joints;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#82f4e2';
    ctx.fillStyle = '#ffdc9d';
    for (const chain of [
      ['nearFoot', 'nearKnee', 'nearHip', 'farHip', 'farKnee', 'farFoot'],
      ['hips', 'chest', 'head'],
      ['farHand', 'farElbow', 'farShoulder', 'nearShoulder', 'nearElbow', 'nearHand', 'tip'],
    ]) {
      ctx.beginPath();
      for (const k of chain) {
        if (j[k]) ctx.lineTo(j[k].x, j[k].y);
      }
      ctx.stroke();
    }
    for (const pt of Object.values(j)) if (pt) ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
  }
  for (const c of clips) c.button.classList.toggle('active', c === clip);
  clip.button.style.setProperty('--progress', Math.min(100, (100 * t) / duration) + '%');
  const ms = (x) => Math.round(x * 1000);
  $('h1').textContent = clip.label;
  const hit = cue(clip.stage);
  const hold = hit && t >= contact && pose.strike === 0;
  $('#phase').textContent = duel
    ? hold
      ? '命中'
      : t < contact
        ? '起势'
        : '收势'
    : Math.abs(t - contact) < 1 / 120
      ? '出手'
      : t < contact
        ? '起势'
        : '收势';
  $('aside').innerText = (duel ? '命中 ' : '出手 ') + ms(contact) + ' ms\n全招 ' + ms(duration) + ' ms';
  $('output').value = Math.round(elapsed * 60) + ' / ' + Math.ceil(span * 60);
  time.value = elapsed;
  canvas.dataset.rig = live ? 'live' : 'fallback';
}
function play(value) {
  playing = value;
  last = performance.now();
  $('#play').textContent = value ? '暂停' : '播放';
}
function seek(t) {
  play(false);
  elapsed = Math.min(span, Math.max(0, t));
  render();
}
$('#play').onclick = () => play(!playing);
$('#step').onclick = () => seek(elapsed + 1 / 60);
$('#prev').onclick = () => seek(elapsed - 1 / 60);
$('#contact').onclick = () => {
  const c = active();
  seek(c.start + c.contact);
};
$('#ghost').onclick = () => {
  const legend = $('#legend');
  legend.hidden = !legend.hidden;
  $('#ghost').setAttribute('aria-pressed', String(!legend.hidden));
  render();
};
$('#bones').onclick = (e) => {
  bones = !bones;
  e.target.setAttribute('aria-pressed', String(bones));
  render();
};
time.oninput = () => seek(Number(time.value));
form.onchange = () => {
  const previous = elapsed;
  select(chosen);
  elapsed = previous;
  last = performance.now();
  render();
};
dir.onchange = render;
weapon.onchange = () => {
  select();
  play(true);
};
window.addEventListener('resize', render);
function animate(now) {
  if (playing) {
    elapsed = (elapsed + (Math.min(80, now - last) * Number($('#speed').value)) / 1000) % span;
    render();
  }
  last = now;
  raf = requestAnimationFrame(animate);
}
window.addEventListener('pagehide', (e) => {
  if (!e.persisted) {
    cancelAnimationFrame(raf);
    lease.release();
  }
});
select();
document.body.dataset.ready = '1';
raf = requestAnimationFrame(animate);
