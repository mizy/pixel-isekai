import { createWorldQuery } from '../../../src/world/index.ts';
import { label, surface } from './controls.js';
const mint = '#8ef3cf',
  gold = '#ffd187';
function map(d, ui) {
  const layout = ui.select(
    '布局',
    Object.fromEntries([...new Set(d.segments.map((s) => s.layout))].map((x) => [x, x])),
  );
  layout.value = 'full';
  const collision = ui.select('碰撞层', ['显示', '隐藏']);
  let path, previous, ground;
  function refresh() {
    const list = d.segments.filter((s) => s.layout === layout.value);
    const points = [list[0].from, ...list.map((s) => s.to)];
    const xs = points.map((p) => p.x),
      ys = points.map((p) => p.y);
    const scale = Math.max(
      (Math.max(...xs) - Math.min(...xs)) / 410,
      (Math.max(...ys) - Math.min(...ys)) / 230,
      0.65,
    );
    const ox = (Math.min(...xs) + Math.max(...xs)) / 2 - 270 * scale,
      oy = (Math.min(...ys) + Math.max(...ys)) / 2 - 170 * scale;
    const world = createWorldQuery(layout.value);
    ground = surface(540, 340);
    ground.fillStyle = '#485679';
    for (let x = 0; x < 540; x += 4)
      for (let y = 0; y < 340; y += 4)
        if (world.circleBlocked(ox + x * scale, oy + y * scale, 4)) ground.fillRect(x, y, 3, 3);
    path = points.map((p) => [(p.x - ox) / scale, (p.y - oy) / scale]);
    previous = layout.value;
  }
  return {
    duration: 6,
    paint(ctx, t) {
      if (previous !== layout.value) refresh();
      if (collision.value === '0') ctx.drawImage(ground.canvas, 0, 0);
      ctx.beginPath();
      ctx.strokeStyle = mint;
      ctx.lineWidth = 3;
      for (const pt of path) ctx.lineTo(...pt);
      ctx.stroke();
      path.forEach(([x, y], i) => {
        ctx.fillStyle = gold;
        ctx.fillRect(x - 4, y - 4, 8, 8);
        label(ctx, String(i + 1), x, y - 10);
      });
      const f = (1 - Math.abs(t * 2 - 1)) * (path.length - 1),
        i = Math.min(path.length - 2, Math.floor(f));
      const [x, y] = path[i].map((a, j) => a + (path[i + 1][j] - a) * (f - i));
      ctx.fillStyle = mint;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, 7);
      ctx.fill();
      return '路段 ' + (i + 1);
    },
  };
}
function quest(d, ui) {
  let mask = 0;
  const buttons = d.steps.map((step) => {
    const flag = step.before ^ step.after;
    return ui.button(step.label, () => (mask ^= flag));
  });
  ui.button('重新开始', () => (mask = 0));
  return {
    source: '点击切换持有状态',
    point(x, y) {
      const i = Math.floor((y - 68) / 60);
      if (i >= 0 && i < 3) buttons[i].click();
    },
    paint(ctx) {
      const state = d.states[mask];
      label(ctx, state.title, 270, 42, 22);
      d.steps.forEach((step, i) => {
        const done = !!(mask & (step.before ^ step.after));
        buttons[i].setAttribute('aria-pressed', String(done));
        ctx.fillStyle = done ? '#194342' : '#243653';
        ctx.fillRect(28, 68 + i * 60, 484, 50);
        label(ctx, (done ? '✓   ' : '○   ') + step.hint, 52, 100 + i * 60, 18, done ? mint : gold, 'left');
      });
      state.lines
        .join('\n')
        .split('\n')
        .forEach((s, i) => label(ctx, s, 270, 267 + 21 * i, 14));
    },
  };
}
function balance(d, ui) {
  const stage = ui.select('伤害', ['三段合计', '横斩', '反挑', '蓄力下劈']);
  const field = ui.select('口径', { mean: '期望', lo: '下限', hi: '上限' });
  return {
    source: '零强化 · 同级对照',
    paint(ctx) {
      const scores = d.rows.map((row) =>
        row.hits.reduce(
          (sum, hit, i) => sum + (+stage.value === 0 || i === +stage.value - 1 ? hit[field.value] : 0),
          0,
        ),
      );
      label(ctx, d.rows[0].name, 165, 36, 18, mint);
      label(ctx, d.rows[3].name, 375, 36, 18, gold);
      scores.forEach((v, i) => {
        const y = 69 + (i % 3) * 88 + (i >= 3 ? 31 : 0),
          w = (v / Math.max(...scores)) * 320;
        if (i < 3) label(ctx, 'Lv.' + d.rows[i].level, 53, y + 30);
        ctx.fillStyle = i < 3 ? mint : gold;
        ctx.fillRect(98, y, w, 19);
        label(ctx, v.toFixed(1), 108 + w, y + 16, 15, 'white', 'left');
      });
    },
  };
}
function arena(d, ui) {
  const camera = ui.select('镜头', ['跟随双方', '固定', '主角视角']);
  const zoom = ui.range('缩放', 50, 220, 100);
  const tracks = ui.select('轨迹', ['显示', '隐藏']);
  return {
    source: '仿真坐标 · 实时绘制',
    duration: d.positions.length / d.hz,
    paint(ctx, t) {
      const i = Math.min(d.positions.length - 1, Math.floor(t * d.positions.length)),
        p = d.positions[i];
      const mid = [(p[0][0] + p[1][0]) / 2, 250, p[0][0]][+camera.value];
      const xy = ([x, y]) => [270 + ((x - mid) * zoom.value) / 50, 185 + ((y - 160) * zoom.value) / 100];
      ctx.fillStyle = '#415373';
      for (let x = 0; x < 540; x += 36) ctx.fillRect(x, 93, 1, 173);
      for (let y = 93; y < 267; y += 36) ctx.fillRect(0, y, 540, 1);
      p.forEach((point, k) => {
        const color = k ? gold : mint,
          x = 22 + k * 264,
          hp = Math.max(0, point[2]);
        label(ctx, (k ? '石像守护者' : '铁剑主角') + '   ' + hp, x, 40, 17, color, 'left');
        ctx.fillStyle = '#43506b';
        ctx.fillRect(x, 56, 228, 9);
        ctx.fillStyle = color;
        ctx.fillRect(x, 56, (228 * hp) / d.positions[0][k][2], 9);
        if (tracks.value === '0') {
          ctx.strokeStyle = color;
          ctx.beginPath();
          for (let tick = 0; tick <= i; tick++) ctx.lineTo(...xy(d.positions[tick][k]));
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(...xy(point), k ? 18 : 11, 0, 7);
        ctx.fill();
      });
      label(ctx, '种子 ' + d.value + '　·　' + i + ' / ' + d.result.ticks + ' tick', 270, 310, 16);
      return '第 ' + i + ' tick';
    },
  };
}
export const labs = { map, quest, balance, arena };
