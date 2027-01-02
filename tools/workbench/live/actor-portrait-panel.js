const GOLD = '#ffcf86';
const SUB = '#9db3d0';
const INK = '#e9f2ff';
const DIM = '#6f86a4';

function round(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function box(ctx, x, y, w, h, r, fill, stroke) {
  round(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}
function text(ctx, str, x, y, size, color, weight = 600, align = 'left') {
  ctx.font = `${weight} ${size}px system-ui`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}
function wrap(ctx, str, x, y, maxW, lineH, size, color) {
  ctx.font = `500 ${size}px system-ui`;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  let line = '';
  let row = y;
  for (const ch of str) {
    if (ctx.measureText(line + ch).width > maxW && line) {
      ctx.fillText(line, x, row);
      line = ch;
      row += lineH;
    } else line += ch;
  }
  if (line) ctx.fillText(line, x, row);
}

function dialog(ctx, { face, t, info }) {
  box(ctx, 10, 10, 520, 320, 16, '#0d182b', '#33496a');
  face(170, 2, 208);
  box(ctx, 24, 222, 492, 98, 14, '#12233d', '#3d5677');
  ctx.font = '600 16px system-ui';
  const plate = Math.max(118, ctx.measureText(info.name).width + 56);
  box(ctx, 36, 206, plate, 32, 9, '#1b3152', GOLD);
  text(ctx, info.name, 52, 228, 16, GOLD, 600);
  wrap(ctx, info.phrase, 48, 262, 440, 26, 18, INK);
  text(ctx, '对话面板模拟 · 表情 ' + info.mood, 48, 302, 12, SUB, 500);
  const pulse = 0.35 + 0.5 * Math.abs(Math.sin(t * Math.PI * 4));
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(478, 290);
  ctx.lineTo(494, 290);
  ctx.lineTo(486, 299);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function sheet(ctx, { face, info }) {
  box(ctx, 10, 10, 520, 320, 16, '#0d182b', '#33496a');
  face(34, 78, 190);
  box(ctx, 244, 32, 268, 276, 14, '#122136', '#33496a');
  text(ctx, info.name, 262, 76, 22, GOLD, 600);
  text(ctx, (info.body || '—') + '体型', 262, 100, 13, SUB, 500);
  ctx.strokeStyle = '#2c4260';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(262, 114);
  ctx.lineTo(494, 114);
  ctx.stroke();
  const rows = [
    ['搭配', info.look],
    ['表情', info.mood],
    ['已定部件', info.filled + ' / 7'],
    ['状态', info.state || '未标注'],
  ];
  for (const [i, [label, value]] of rows.entries()) {
    const y = 148 + i * 32;
    text(ctx, label, 262, y, 13, SUB, 500);
    text(ctx, value, 494, y, 14, INK, 500, 'right');
  }
  text(ctx, '属性面板模拟 · 取自当前角色与搭配', 262, 292, 11, DIM, 500);
}

export function drawPortraitPanel(ctx, mode, { face, t, info }) {
  if (mode === 'dialog') dialog(ctx, { face, t, info });
  else if (mode === 'sheet') sheet(ctx, { face, info });
  else face(120, 20, 300);
}
