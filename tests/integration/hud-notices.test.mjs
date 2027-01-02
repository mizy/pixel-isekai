import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './load.mjs';

const { hudNotices, drawHudNotices } = await load('ui');
const measure = (line, size) => Array.from(line).length * size;
const toast = (text, t = 2, color = 'white') => Object.freeze({ text, t, color });
const banner = Object.freeze({ title: '首次踏足 · 农田', sub: '发现点 0/15 · 区域 3/11', alpha: 1 });
const story = '魔物倒下后会在 17 秒后，于原地一格一格重新拼合……';
const map = Object.freeze({
  scene: 'map', touch: false, hero: Object.freeze({ x: 240, y: 135 }),
  banner, toasts: Object.freeze([toast(banner.title), toast(story), toast('清剿魔物 1/3')]),
});
const view = (facts) => hudNotices(facts, measure);
const content = (item) => item.rows.map((row) => row.text).join('');
const rect = (x, y, w, h) => ({ x, y, w, h });
function separate(a, b) {
  assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y,
    JSON.stringify([a, b]));
}
function safe(items, blocked) {
  for (const [i, item] of items.entries()) {
    assert.ok(item.x >= 0 && item.x + item.w <= 480 && item.y >= 0);
    for (const other of [...items.slice(i + 1), ...blocked]) separate(item, other);
    for (const row of item.rows) assert.ok(measure(row.text, row.size) <= item.w - 20);
  }
}

test('首次踏足、重生说明和进度各出现一次，避开状态、支线、任务栏、主角与技能', () => {
  const items = view(map);
  assert.deepEqual(items.map(content), [banner.title + banner.sub, story, '清剿魔物 1/3']);
  safe(items, [
    rect(6, 6, 176, 108), rect(188, 10, 148, 22), rect(342, 6, 132, 250),
    rect(166, 94, 172, 86), rect(6, 184, 140, 58), rect(0, 246, 480, 24),
  ]);
});

test('心声和提示去重只匹配完整文本，过期项不占位，重复反馈采用最新颜色', () => {
  const thought = Object.freeze({ text: '我怎么没被刷回去？', t: 0.2 });
  const prompt = '调查';
  const items = view({ scene: 'map', touch: false, thought, prompt, toasts: [
    toast(thought.text), toast('调 查'), toast('调查水井'), toast('失效', 0), toast('调查水井', 1, 'gold'),
  ] });
  assert.deepEqual(items.map(content), [thought.text, '调查水井']);
  assert.equal(items[0].alpha, 0.5);
  assert.equal(items[1].rows[0].color, 'gold');
  safe(items, [rect(0, 200, 480, 28), rect(166, 94, 172, 86)]);
});

test('触屏首领留出顶部预警和小地图，告警先于拾取，屏幕边缘角色也受保护', () => {
  const warningShown = '首领！镇北 · 10秒';
  const warning = '首领！镇北 · 9秒';
  const items = view({ scene: 'map', touch: true, visibleText: [warningShown], hero: { x: 78, y: 92 },
    toasts: [toast(warningShown), toast(warning), ...Array.from({ length: 6 }, (_, i) => toast('凝胶 +' + i))] });
  assert.equal(content(items[0]), warning);
  assert.ok(!items.map(content).includes(warningShown));
  safe(items, [rect(0, 0, 480, 44), rect(378, 6, 96, 112), rect(46, 52, 64, 64),
    rect(166, 94, 172, 86), rect(0, 180, 480, 90)]);
});

test('地牢 Boss 阶段和招式去重，保留不同的攻击预警，地图与地牢互不串扰', () => {
  const hint = '碎石弹幕 · 召唤亲卫';
  const warning = 'Boss 即将重砸，请离开红圈';
  const dungeon = { scene: 'dungeon', touch: false, boss: { name: '哥布林王', phase: 2 },
    toasts: [toast('哥布林王 · 第 2 阶段'), toast(hint), toast(warning), toast('墨 +1')] };
  const before = view(map);
  const items = view(dungeon);
  assert.deepEqual(items.map(content), [warning, '墨 +1']);
  safe(items, [rect(0, 0, 480, 44), rect(6, 6, 176, 60), rect(166, 94, 172, 86)]);
  assert.ok(view({ ...dungeon, boss: null }).map(content).includes(hint));
  assert.deepEqual(view(map), before);
  assert.deepEqual(view({ ...map, banner: null, toasts: [] }), []);
});

test('竖屏地图与地牢按 HUD 偏移留出中心和触控区，长句可完整折行', () => {
  for (const scene of ['map', 'dungeon']) {
    const text = '剧情提示，回到渡口找格伦听渡口旧事。'.repeat(5);
    const items = view({ scene, touch: true, portrait: { height: 1040, hudTop: 60 },
      hero: { x: 240, y: 460 }, toasts: [toast(text)] });
    assert.equal(content(items[0]), text);
    assert.ok(items[0].rows.length > 2);
    safe(items, [rect(0, 0, 480, scene === 'map' ? 73 : 44), rect(0, 356, 480, 624)]);
  }
});

test('极长剧情按场景时间分页，末页可读，调用方无须推进新计时器', () => {
  const text = '剧情' + '甲'.repeat(70) + '终';
  const facts = Object.freeze({ scene: 'map', touch: false, prompt: '进入', toasts: [toast(text)] });
  const first = view(facts);
  const second = view({ ...facts, time: 1.3 });
  assert.equal(content(first[0]) + content(second[0]), text);
  assert.deepEqual(view(facts), first);
  for (const items of [first, second]) safe(items, [rect(166, 94, 172, 86), rect(0, 200, 480, 28)]);
});

test('实际画布调用仅绘制布局中的行一次，保留上层透明度', () => {
  const painted = [];
  const ctx = {
    globalAlpha: 0.7, drawImage() {}, fillRect() {}, strokeText() {},
    measureText(s) { return { width: measure(s, Number(this.font.match(/(\d+)px/)[1])) }; },
    fillText(text, x, y) { painted.push({ text, x, y }); },
  };
  drawHudNotices(ctx, { panel: {} }, map);
  const items = view(map);
  assert.deepEqual(painted.map((p) => p.text), items.flatMap((item) => item.rows.map((r) => r.text)));
  for (const { x, y } of painted)
    assert.equal(items.filter((i) => x >= i.x && x < i.x + i.w && y >= i.y && y < i.y + i.h).length, 1);
  assert.equal(ctx.globalAlpha, 0.7);
});

test('Boss 蓄力时首次探索横幅避让预警，远处攻击不改变排版',()=>{
  const warning=rect(186,42,108,124);
  const touch={...map,touch:true};
  const shifted=view({...touch,warning});
  assert.ok(shifted.some(n=>n.kind==='banner'));
  safe(shifted,[warning]);
  assert.deepEqual(view({...touch,warning:rect(600,0,100,120)}),view(touch));
});
