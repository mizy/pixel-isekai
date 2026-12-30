import { actionFrame, exchanges } from './framing.mjs';
import { FIELD_BOSSES, ACTIVE_SKILL_BY_ID } from '../../src/data/index.ts';
import { replayAudio, battleCues } from './sound.mjs';
import { createAssetLibrary } from '../../src/assets/index.ts';
import { decode, sampler, followView } from './decoder.mjs';
import { painter } from './paint.mjs';
const $ = (id) => document.getElementById(id);
const canvas = document.querySelector('canvas'),
  clock = document.querySelector('time');
const bar = $('bar'),
  play = $('play'),
  camera = $('camera'),
  status = $('status');
// Keep the bundle alive for the reusable monster lighting surfaces during playback.
const sound = replayAudio($('sound'));
let cues, exchange;
const bundle = createAssetLibrary().acquire();
const assets = bundle.ready;
window.addEventListener('pagehide', (event) => {
  pause();
  if (!event.persisted) {
    bundle.release();
    sound.dispose();
  }
});
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    pause();
    bundle.release();
    sound.dispose();
  });
const teamName = (id) => (id === 'blue' ? '蓝' : id === 'red' ? '红' : id);
const colors = ['#7cdeff', '#ff9281', '#f8d675', '#a8ee94', '#d2a7ff'];
let data,
  sample,
  draw,
  tick = 0,
  playing = false,
  finishing = false,
  origin = 0,
  position = 0,
  revision = 0,
  pan;
let view = {};
function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}
function render(n = position, elapsed = 0) {
  if (!data) return;
  // The final fall owns only visual time. Never seek a nonexistent combat
  // tick, emit final combat cues twice, or change the recorded duration.
  position = Math.max(0, Math.min(data.result.ticks + draw.tail, n));
  const step = Math.min(data.result.ticks, position);
  const previous = tick;
  tick = Math.floor(step);
  const narrow = canvas.clientWidth < 700;
  const units = sample(step),
    live = units.filter((m) => m.hp > 0);
  const focus = units[Number(camera.value)];
  const { width, height } = data.map;
  const fit = Math.min(canvas.clientWidth / width, canvas.clientHeight / height);
  if (camera.value !== 'free') {
    const points = live.length ? live : units;
    const target = focus
      ? { scale: Math.max(2, fit * 1.5), x: focus.x, y: focus.y - 14, follow: focus.id }
      : camera.value === 'all'
        ? { scale: fit, x: width / 2, y: height / 2 }
        : actionFrame(points, exchange(tick), canvas.clientWidth, canvas.clientHeight);
    view = followView(view, target, elapsed);
  }
  draw(step, units, view, position - step);
  const complete = position >= data.result.ticks + draw.tail;
  if (elapsed && previous === tick && !complete) return;
  if (elapsed && playing && previous < tick) cues(previous, tick, sound.play, parseFloat($('rate').value));
  bar.value = tick;
  const time = (i) => (i / data.hz).toFixed(2);
  clock.textContent = time(tick) + ' / ' + time(data.result.ticks) + 's\n' + tick + ' f';
  const decision = data.events.findLast(
    (e) => e.kind === 'decision' && e.actor === (focus?.id ?? 0) && e.tick <= tick,
  );
  const labels = {
    kick: '踢石头',
    throw: '投掷',
    evade: '避险',
    wait: '观望',
    search: '搜索',
    retreat: '拉开距离',
    approach: '接近',
    attack: '普攻',
    hold: '举盾',
    brace: '戒备',
    jump: '起跳',
    bait: '等盾反结束',
    ...Object.fromEntries(Object.entries(ACTIVE_SKILL_BY_ID).map(([id, def]) => [id, def.short])),
  };
  const profiles = { human: '普通', expert: '熟练', novice: '新手' };
  const tracked = focus ?? units[0];
  const action = decision?.value;
  const feedback = data.events.findLast(
    (e) =>
      e.actor === tracked?.id &&
      e.tick <= tick &&
      tick - e.tick <= 16 &&
      ['parry', 'guard', 'release', 'swing', 'jump_attack'].includes(e.kind),
  );
  const tactic = data.events.findLast(
    (e) => e.actor === tracked?.id && e.kind === 'tactic' && e.tick <= tick && tick - e.tick <= 30,
  );
  const maneuvers = {
    flank: '侧翼包抄',
    regroup: '回撤求援',
    space: '避开连攻',
    drawGuard: '诱盾',
    withdraw: '脱离',
    pursue: '追击',
  };
  const strategy = { ...maneuvers, focus: '集火', cover: '掩护', punish: '反击', chain: '追击' }[
    tactic?.value
  ];
  const acting =
    feedback?.kind === 'jump_attack' && tracked?.leap != null
      ? '空中普攻'
      : tracked?.shield === 'guard'
        ? '举盾'
        : feedback?.kind === 'parry'
          ? '盾反成功'
          : feedback?.kind === 'release'
            ? ACTIVE_SKILL_BY_ID[feedback.value]?.short
            : tracked?.attackT > 0 && tracked?.attackStage != null
              ? '普攻 ' + (tracked.attackStage + 1) + '/3'
              : null;
  const reaction = action
    ? (acting ?? strategy ?? maneuvers[action.action] ?? labels[action.action] ?? '观察') +
      ' · ' +
      Math.round((action.delay * 1000) / data.hz) +
      ' ms'
    : '观察中';
  setText(
    $('focus'),
    Object.hasOwn(profiles, tracked?.policy)
      ? tracked.name + ' · ' + profiles[tracked.policy] + ' · ' + (tracked.hp > 0 ? reaction : '已倒下')
      : focus
        ? focus.name + '   ' + focus.hp + ' / ' + focus.maxHp + ' HP   ·   ' + focus.policy
        : '',
  );
  for (const item of $('teams').children) {
    const team = item.dataset.team;
    const members = live.filter((m) => m.team === team);
    const hp = members.reduce((n, m) => n + m.hp, 0);
    setText(
      item,
      narrow
        ? teamName(team) + ' ' + (members.length > 1 ? members.length + '人 ' : '') + hp + 'HP'
        : teamName(team) + '  ' + members.length + '人 · ' + hp + ' HP',
    );
  }

  const end = tick === data.result.ticks;
  status.classList.toggle('result', end);
  status.textContent = end
    ? data.result.winner
      ? teamName(data.result.winner) + ' 队胜利'
      : data.result.reason === 'draw'
        ? '平局'
        : '时间到'
    : '';
  if (end) {
    // The result is final. Allow an immediate replay even while the
    // detached actors finish fading, with no second stream of cues.
    finishing = (playing || finishing) && !complete;
    playing = false;
    play.textContent = '▶';
  }
}
function pause() {
  cancelAnimationFrame(animation);
  finishing = false;
  sound.stop();
  playing = false;
  play.textContent = '▶';
}
function scrub(n) {
  if (!data) return;
  pause();
  render(Math.min(n, data.result.ticks));
}
function reset() {
  origin = performance.now();
}
function loop(now) {
  if (!playing && !finishing) return;
  const elapsed = Math.min(80, now - origin);
  if (elapsed > 0) {
    origin = now;
    render(position + (elapsed * parseFloat($('rate').value) * data.hz) / 1000, elapsed);
  }
  if (playing || finishing) animation = requestAnimationFrame(loop);
}
let animation;
function toggle() {
  if (!data) return;
  if (playing) {
    pause();
    return;
  }
  if (tick === data.result.ticks) {
    pause();
    render(0);
  }
  sound.resume();
  if (position === 0) cues(-1, 0, sound.play, parseFloat($('rate').value));
  playing = true;
  play.textContent = 'Ⅱ';
  reset();
  cancelAnimationFrame(animation);
  animation = requestAnimationFrame(loop);
}
async function open(source) {
  const id = ++revision;
  pause();
  try {
    const next = JSON.parse(await source);
    const decoded = decode(next);
    if (
      next.roster.some(
        (m) => m.fieldBoss && !Object.hasOwn(FIELD_BOSSES, m.fieldBoss),
      )
    )
      throw Error('Unknown boss');
    const ids = [...new Set(next.roster.map((m) => m.team))];
    if (ids.length === 2 && ids.includes('blue') && ids.includes('red')) ids.sort();
    const teams = new Map(ids.map((t, i) => [t, colors[i] ?? 'hsl(' + i * 137 + ' 80% 75%)']));
    const paint = painter(canvas, await assets, next, teams, decoded.fork());
    if (id !== revision) return;
    data = next;
    exchange = exchanges(next);
    cues = battleCues(next, decoded.fork());
    sample = sampler(decoded);
    draw = paint;
    $('teams').replaceChildren(
      ...[...teams].map(([team, color]) => {
        const span = document.createElement('span');
        span.dataset.team = team;
        span.style.color = color;
        return span;
      }),
    );
    camera.replaceChildren(
      new Option('战斗跟随', 'action'),
      new Option('全局', 'all'),
      new Option('自由', 'free'),
      ...data.roster.map((m) => new Option(teamName(m.team) + ' · ' + m.name + ' #' + m.id, m.id)),
    );
    bar.max = data.result.ticks;
    render(0);
  } catch (e) {
    if (id === revision) {
      status.classList.remove('result');
      status.textContent = '请打开有效的 .replay.json 文件';
    }
  }
}
play.onclick = toggle;
$('prev').onclick = () => scrub(tick - 1);
$('next').onclick = () => scrub(tick + 1);
$('back').onclick = () => scrub(0);
bar.oninput = () => scrub(+bar.value);
$('rate').onchange = reset;
camera.onchange = () => render();
$('file').onchange = (e) => {
  const file = e.target.files[0];
  if (file) open(file.text());
  e.target.value = '';
};
window.onkeydown = (e) => {
  if (e.target.matches('input,select,button')) return;
  if (e.key === ' ') toggle();
  else if (e.key === 'ArrowRight') scrub(tick + 1);
  else if (e.key === 'ArrowLeft') scrub(tick - 1);
  else return;
  e.preventDefault();
};
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  pan = { x: e.clientX, y: e.clientY, view };
};
canvas.onpointerup = canvas.onpointercancel = () => (pan = null);
canvas.onpointermove = (e) => {
  if (!pan || !data) return;
  const dx = e.clientX - pan.x,
    dy = e.clientY - pan.y;
  if (Math.hypot(dx, dy) < 3) return;
  camera.value = 'free';
  view = { scale: pan.view.scale, x: pan.view.x - dx / pan.view.scale, y: pan.view.y - dy / pan.view.scale };
  render();
};
canvas.onwheel = (e) => {
  e.preventDefault();
  camera.value = 'free';
  view.scale = Math.max(0.05, Math.min(8, view.scale * Math.exp(-e.deltaY * 0.002)));
  render();
};
canvas.ondblclick = () => {
  camera.value = 'action';
  render();
};
new ResizeObserver(() => render()).observe(canvas);
const example = new URLSearchParams(location.search).get('example');
const cases = ['novice', 'human', 'expert'];
const path = example === 'latest' ? '/.verify/arena/latest.replay.json' : cases.includes(example)
  ? '/.verify/simulation/reaction/00' + cases.indexOf(example) + '.replay.json'
  : ['formation', 'squad', 'bosses', 'physics', 'stone', 'hammer', 'knight'].includes(example)
    ? '/.verify/simulation/' + example + '/000.replay.json'
    : '/.verify/simulation/000.replay.json';
open(fetch(path).then((r) => r.text()));
