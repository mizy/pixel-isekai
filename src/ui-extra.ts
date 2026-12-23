// 第二组 UI：存档槽位、墨锚面板、终章通关画面、地牢 HUD（全部绘制在 480×270 逻辑画布上；正文 10–12px）
import type { Assets } from './assets';
import { drawIcon, drawSpriteFrame } from './assets';
import { COLOR, FONT_STACK, H, W } from './config';
import {
  ANCHOR_UI,
  drawBar,
  drawInnerBox,
  drawPanel,
  drawSkillBar,
  drawText,
  ENDING_UI,
  SLOTS_UI,
  textWidth,
  wrapText,
  type AnchorView,
  type DungeonHudView,
  type EndingView,
  type SlotsView,
} from './ui';

/** 单行截断：超出宽度时加 …，避免摘要/提示溢出卡片或面板 */
function fitText(ctx: CanvasRenderingContext2D, str: string, maxW: number, size: number, weight = 500): string {
  if (textWidth(ctx, str, size, weight) <= maxW) return str;
  let out = str;
  while (out.length > 1 && textWidth(ctx, out + '…', size, weight) > maxW) out = out.slice(0, -1);
  return out + '…';
}

// ---------- 存档槽位面板 ----------
export function drawSlotsPanel(ctx: CanvasRenderingContext2D, a: Assets, view: SlotsView, time: number): void {
  ctx.fillStyle = 'rgba(5,7,18,0.80)';
  ctx.fillRect(0, 0, W, H);
  const { px, py, pw, ph } = SLOTS_UI;
  drawPanel(ctx, a.panel, px, py, pw, ph);
  drawText(ctx, view.mode === 'new' ? '新游戏 · 选择存档槽位' : '存档管理', W / 2, py + 6, 15, COLOR.gold, 'center', 800);
  drawText(
    ctx,
    view.mode === 'new' ? '空槽位立即开始；已有存档会二次确认覆盖（覆盖前可先导出）' : '读取 / 删除（二次确认）/ 导出 JSON / 导入 JSON',
    W / 2,
    py + 25,
    10,
    COLOR.textDim,
    'center',
    500,
    false
  );

  for (let i = 0; i < view.slots.length && i < 3; i++) {
    const s = view.slots[i]!;
    const cy = SLOTS_UI.cardY0 + i * SLOTS_UI.cardStep;
    const sel = view.sel === i;
    drawInnerBox(ctx, SLOTS_UI.cardX, cy, SLOTS_UI.cardW, SLOTS_UI.cardH, sel ? 0.86 : 0.52);
    if (sel) {
      ctx.strokeStyle = Math.floor(time * 3) % 2 === 0 ? COLOR.gold : '#b8903f';
      ctx.lineWidth = 1;
      ctx.strokeRect(SLOTS_UI.cardX + 0.5, cy + 0.5, SLOTS_UI.cardW - 1, SLOTS_UI.cardH - 1);
      drawText(ctx, '▶', SLOTS_UI.cardX + 3, cy + 11, 10, COLOR.gold, 'left', 700, false);
    }
    drawText(ctx, `槽位 ${i + 1}`, SLOTS_UI.cardX + 16, cy + 3, 11, sel ? '#fff6d8' : COLOR.cyan, 'left', 700);
    const summary = s.summary ? fitText(ctx, s.summary, SLOTS_UI.mainBtnX - SLOTS_UI.cardX - 26, 10, 500) : '— 空 —';
    drawText(ctx, summary, SLOTS_UI.cardX + 16, cy + 19, 10, s.summary ? COLOR.text : 'rgba(170,180,210,0.9)', 'left', 500, false);
    // 主按钮
    const by = cy + SLOTS_UI.btnOffY;
    drawInnerBox(ctx, SLOTS_UI.mainBtnX, by, SLOTS_UI.mainBtnW, SLOTS_UI.btnH, 0.78);
    ctx.strokeStyle = 'rgba(127,231,255,0.65)';
    ctx.strokeRect(SLOTS_UI.mainBtnX + 0.5, by + 0.5, SLOTS_UI.mainBtnW - 1, SLOTS_UI.btnH - 1);
    drawText(
      ctx,
      view.mode === 'new' ? '开始' : s.summary ? '读取' : '空',
      SLOTS_UI.mainBtnX + SLOTS_UI.mainBtnW / 2,
      by + 6,
      10,
      s.summary || view.mode === 'new' ? '#e8fbff' : COLOR.textDim,
      'center',
      700
    );
    // 删除按钮（仅管理界面 & 有存档）
    if (view.mode === 'manage') {
      const delOn = !!s.summary;
      drawInnerBox(ctx, SLOTS_UI.delBtnX, by, SLOTS_UI.delBtnW, SLOTS_UI.btnH, delOn ? 0.72 : 0.3);
      ctx.strokeStyle = delOn ? 'rgba(255,107,107,0.7)' : 'rgba(90,96,130,0.5)';
      ctx.strokeRect(SLOTS_UI.delBtnX + 0.5, by + 0.5, SLOTS_UI.delBtnW - 1, SLOTS_UI.btnH - 1);
      drawText(ctx, '删除', SLOTS_UI.delBtnX + SLOTS_UI.delBtnW / 2, by + 6, 10, delOn ? '#ffc6c6' : COLOR.textDim, 'center', 700);
    }
  }

  // 消息行
  const msgY = 179;
  drawText(ctx, view.msg ? fitText(ctx, view.msg, pw - 28, 10, 600) : ' ', W / 2, msgY, 10, view.msg ? '#fff2b0' : COLOR.textDim, 'center', 600, false);

  // 底部按钮
  const { footX, footY, footW, footH } = SLOTS_UI;
  if (view.mode === 'manage') {
    const labels = ['导出 JSON (E)', '导入 JSON (I)', '返回 (Esc)'];
    for (let i = 0; i < 3; i++) {
      drawInnerBox(ctx, footX[i]!, footY, footW, footH, 0.72);
      ctx.strokeStyle = i === 2 ? 'rgba(240,199,90,0.55)' : 'rgba(127,231,255,0.5)';
      ctx.strokeRect(footX[i]! + 0.5, footY + 0.5, footW - 1, footH - 1);
      drawText(ctx, labels[i]!, footX[i]! + footW / 2, footY + 8, 10, i === 2 ? COLOR.gold : '#e8fbff', 'center', 700);
    }
  } else {
    const msg = fitText(ctx, '选择「开始」后进入第一幕《没画完的稿》', footX[2]! - footX[0]! - 10, 10, 500);
    drawText(ctx, msg, footX[0]!, footY + 9, 10, COLOR.textDim, 'left', 500, false);
    drawInnerBox(ctx, footX[2]!, footY, footW, footH, 0.72);
    ctx.strokeStyle = 'rgba(240,199,90,0.55)';
    ctx.strokeRect(footX[2]! + 0.5, footY + 0.5, footW - 1, footH - 1);
    drawText(ctx, '返回 (Esc)', footX[2]! + footW / 2, footY + 8, 10, COLOR.gold, 'center', 700);
  }

  drawText(
    ctx,
    view.touch
      ? '点击槽位 / 按钮 · 摇杆上下选择 · 挥剑确认 · 暂停返回'
      : 'W/S 选择 · Enter 确认 · D 删除 · E 导出 · I 导入 · Esc 返回',
    W / 2,
    py + ph - 15,
    10,
    COLOR.textDim,
    'center',
    500
  );

  // 二次确认
  if (view.confirm) {
    ctx.fillStyle = 'rgba(4,5,14,0.74)';
    ctx.fillRect(0, 0, W, H);
    const cw = SLOTS_UI.confirmW;
    const ch = SLOTS_UI.confirmH;
    const x0 = W / 2 - cw / 2;
    const y0 = H / 2 - ch / 2;
    drawPanel(ctx, a.panel, x0, y0, cw, ch);
    const del = view.confirm.kind === 'delete';
    drawText(ctx, del ? `删除槽位 ${view.confirm.slot + 1}？` : `覆盖槽位 ${view.confirm.slot + 1} 并开始？`, W / 2, y0 + 9, 15, del ? '#ffb0b0' : COLOR.gold, 'center', 800);
    drawText(ctx, del ? '该存档将被永久删除，无法恢复。' : '原存档将被新游戏覆盖（建议先导出备份）。', W / 2, y0 + 33, 10, '#f0ecfa', 'center', 500);
    const opts = ['取消', del ? '确认删除' : '确认覆盖'];
    for (let i = 0; i < 2; i++) {
      const bx = x0 + SLOTS_UI.confirmBtnX + i * (SLOTS_UI.confirmBtnW + SLOTS_UI.confirmBtnGap);
      const by = y0 + SLOTS_UI.confirmBtnY;
      const sel = view.confirm.sel === i;
      drawInnerBox(ctx, bx, by, SLOTS_UI.confirmBtnW, SLOTS_UI.confirmBtnH, sel ? 0.88 : 0.42);
      if (sel) {
        ctx.strokeStyle = i === 1 ? '#ff8a8a' : COLOR.gold;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, SLOTS_UI.confirmBtnW - 1, SLOTS_UI.confirmBtnH - 1);
        drawText(ctx, '▶', bx + 6, by + 7, 10, i === 1 ? '#ff8a8a' : COLOR.gold, 'left', 700, false);
      }
      drawText(ctx, opts[i]!, bx + SLOTS_UI.confirmBtnW / 2, by + 6, 11, sel ? '#fff6d8' : COLOR.textDim, 'center', 700);
    }
  }
}

// ---------- 墨锚 / 据点面板 ----------
export function drawAnchorPanel(ctx: CanvasRenderingContext2D, a: Assets, view: AnchorView, _time: number): void {
  ctx.fillStyle = 'rgba(5,7,18,0.76)';
  ctx.fillRect(0, 0, W, H);
  const { px, py, pw, ph, rowX, rowY0, rowStep, rowW, rowH } = ANCHOR_UI;
  drawPanel(ctx, a.panel, px, py, pw, ph);
  drawText(ctx, `墨锚 · ${view.name}`, W / 2, py + 8, 15, view.captured ? '#9be6ff' : COLOR.gold, 'center', 800);
  // 说明（最多 2 行，10px / 11 行高）
  wrapText(ctx, view.blurb, pw - 28, 10, 500)
    .slice(0, 2)
    .forEach((line, i) => drawText(ctx, line, W / 2, py + 27 + i * 11, 10, COLOR.textDim, 'center', 500, false));
  ctx.fillStyle = 'rgba(240,199,90,0.32)';
  ctx.fillRect(px + 18, py + 51, pw - 36, 1);
  // 状态行
  if (view.captured) {
    const pips = view.maxStability;
    drawText(ctx, `稳定 ${view.stability}/${view.maxStability} · 墨锚 Lv.${view.anchorLevel}/2`, rowX + 6, py + 55, 10, COLOR.text, 'left', 700, false);
    for (let i = 0; i < pips; i++) {
      const filled = i < view.stability;
      ctx.fillStyle = filled ? (view.stability <= 1 ? '#ff8a8a' : '#7fe7ff') : 'rgba(70,78,120,0.95)';
      ctx.fillRect(rowX + 152 + i * 10, py + 57, 8, 8);
      ctx.fillStyle = filled ? 'rgba(255,255,255,0.55)' : 'rgba(20,24,48,0.95)';
      ctx.fillRect(rowX + 152 + i * 10, py + 57, 8, 2);
    }
    drawText(ctx, `墨 ×${view.ink}`, rowX + rowW - 4, py + 55, 10, '#d6d0ff', 'right', 700, false);
  } else {
    const left = view.guardsLeft;
    drawText(
      ctx,
      left > 0 ? `守卫 ${view.guardTotal - left}/${view.guardTotal} 已清除 · 先清守卫` : '守卫已清除 · 可落墨定稿',
      rowX + 6,
      py + 55,
      10,
      left > 0 ? '#ffb8a8' : '#a8f2ac',
      'left',
      700,
      false
    );
    drawText(ctx, `墨 ×${view.ink}`, rowX + rowW - 4, py + 55, 10, '#d6d0ff', 'right', 700, false);
  }
  // 选项行（最多 4 行：v1.4 起第 4 行为墨锚传送）
  view.rows.slice(0, 4).forEach((row, i) => {
    const ry = rowY0 + i * rowStep;
    drawInnerBox(ctx, rowX, ry, rowW, rowH, row.disabled ? 0.32 : 0.72);
    if (!row.disabled) {
      ctx.strokeStyle = i === 0 ? 'rgba(240,199,90,0.75)' : 'rgba(127,231,255,0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect(rowX + 0.5, ry + 0.5, rowW - 1, rowH - 1);
    }
    drawText(ctx, view.touch ? '·' : `[${row.key}]`, rowX + 8, ry + 7, 10, row.disabled ? COLOR.textDim : COLOR.cyan, 'left', 700);
    drawText(ctx, row.label, rowX + (view.touch ? 18 : 30), ry + 6, 11, row.disabled ? COLOR.textDim : '#fff6d8', 'left', 700);
    drawText(ctx, row.cost, rowX + rowW - 8, ry + 7, 10, row.disabled ? 'rgba(170,180,210,0.9)' : COLOR.gold, 'right', 700);
  });
  const msg = view.msg || (view.touch ? `点击选项 · 点面板外离开 · 挥剑=${view.captured ? '加固/落墨' : '落墨'} · 火球=修补` : '按 1–4 选择 · Esc / E 离开');
  wrapText(ctx, msg, pw - 20, 10, 600)
    .slice(0, 2)
    .forEach((line, i) => drawText(ctx, line, W / 2, py + ph - 24 + i * 11, 10, view.msg ? '#fff2b0' : COLOR.textDim, 'center', 600, false));
  void _time;
}

// ---------- 终章通关画面 ----------
export function drawEndingScreen(ctx: CanvasRenderingContext2D, a: Assets, view: EndingView, time: number): void {
  // 背景：深蓝夜空 + 网格
  const bands = ['#070917', '#0b0e24', '#10142f', '#161a3a', '#1c1f44', '#22244e'];
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i]!;
    ctx.fillRect(0, i * 45, W, 45);
  }
  for (let i = 0; i < 70; i++) {
    const sx = Math.floor((((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1 * W);
    const sy = Math.floor((((Math.sin(i * 78.233) * 12345.678) % 1) + 1) % 1 * 180);
    const tw = 0.3 + 0.6 * Math.abs(Math.sin(time * (0.5 + (i % 5) * 0.2) + i));
    ctx.fillStyle = `rgba(220,235,255,${(tw * 0.7).toFixed(2)})`;
    ctx.fillRect(sx, sy, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
  }
  // 标题
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = FONT_STACK.font(22, 900);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#120c08';
  ctx.strokeText('第 0 笔：把它画完。', W / 2, 14);
  const grad = ctx.createLinearGradient(0, 14, 0, 44);
  grad.addColorStop(0, '#fff6c8');
  grad.addColorStop(0.5, '#f7d264');
  grad.addColorStop(1, '#c78a2e');
  ctx.fillStyle = grad;
  ctx.fillText('第 0 笔：把它画完。', W / 2, 14);
  ctx.restore();
  drawText(ctx, '— 第一页 · 收笔 · 翻页 —', W / 2, 45, 10, COLOR.cyan, 'center', 700);

  // 左：定稿的画布小景
  const fx = 44;
  const fy = 60;
  const fw = 176;
  const fh = 104;
  drawPanel(ctx, a.panel, fx - 8, fy - 8, fw + 16, fh + 22);
  ctx.fillStyle = '#0d1028';
  ctx.fillRect(fx, fy, fw, fh);
  for (let i = 0; i < 26; i++) {
    const sx = fx + Math.floor((((Math.sin(i * 31.7) * 9999) % 1) + 1) % 1 * fw);
    const sy = fy + Math.floor((((Math.sin(i * 19.3) * 9999) % 1) + 1) % 1 * (fh - 42));
    ctx.fillStyle = i % 3 === 0 ? '#ffe89a' : '#cfe2ff';
    ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
  }
  // 月亮
  ctx.fillStyle = '#f2ecd0';
  ctx.fillRect(fx + 128, fy + 14, 16, 18);
  ctx.fillRect(fx + 124, fy + 18, 24, 10);
  ctx.fillStyle = '#d4cba8';
  ctx.fillRect(fx + 134, fy + 20, 5, 4);
  // 山丘
  for (let x = 0; x < fw; x += 4) {
    const hh = 22 + Math.round(Math.sin((x + fx) * 0.045) * 8);
    ctx.fillStyle = '#16302c';
    ctx.fillRect(fx + x, fy + fh - hh - 12, 4, hh + 12);
    ctx.fillStyle = '#214a3b';
    ctx.fillRect(fx + x, fy + fh - hh - 12, 4, 2);
  }
  // 晨星镇屋顶剪影
  const houses: [number, number, number, number][] = [
    [fx + 16, fy + fh - 38, 22, 16], [fx + 42, fy + fh - 32, 18, 12], [fx + 64, fy + fh - 42, 26, 18],
  ];
  for (const [hx, hy, hw, hh] of houses) {
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(hx, hy, hw, hh);
    ctx.fillStyle = '#2a3a5e';
    ctx.fillRect(hx - 2, hy - 4, hw + 4, 5);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(hx + 5, hy + 6, 4, 5);
    ctx.fillRect(hx + hw - 10, hy + 6, 4, 5);
  }
  // 星辉塔
  const tx = fx + 118;
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(tx, fy + fh - 64, 14, 40);
  for (let i = 0; i < 6; i++) {
    const rw = 20 - i * 3;
    ctx.fillStyle = i % 2 === 0 ? '#1b2450' : '#27326a';
    ctx.fillRect(tx + 7 - rw / 2, fy + fh - 68 - (i + 1) * 4, rw, 4);
  }
  const glow = 0.55 + 0.45 * Math.sin(time * 2.6);
  ctx.fillStyle = `rgba(127,231,255,${glow.toFixed(2)})`;
  ctx.fillRect(tx + 5, fy + fh - 94, 4, 5);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(tx + 5, fy + fh - 48, 3, 4);
  // 落下「第 0 笔」：从塔尖划向画布右上角的一道金线
  const strokeP = Math.min(1, Math.max(0.15, ((time * 0.45) % 1.8) / 1.2));
  ctx.strokeStyle = 'rgba(255,226,120,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tx + 7, fy + fh - 96);
  const ex = fx + fw - 14;
  const ey = fy + 14;
  ctx.lineTo(tx + 7 + (ex - tx - 7) * strokeP, fy + fh - 96 + (ey - (fy + fh - 96)) * strokeP);
  ctx.stroke();
  ctx.fillStyle = '#fff6d0';
  ctx.fillRect(Math.round(tx + 7 + (ex - tx - 7) * strokeP) - 1, Math.round(fy + fh - 96 + (ey - (fy + fh - 96)) * strokeP) - 1, 4, 4);
  // 蓝斗篷小人（主角，高清源帧）
  const frame = Math.floor(time * 1.5) % 2;
  drawSpriteFrame(ctx, a.sprites.hero, 4 + frame, 0, fx + 24, fy + fh - 34, 24, 32);
  // 未加载的右缘（第一页的边界）
  for (let y = 0; y < fh; y += 8) {
    const c = (Math.floor(y / 8) % 2) === 0;
    ctx.fillStyle = c ? '#0c0b16' : '#141222';
    ctx.fillRect(fx + fw - 6, fy + y, 6, 8);
    if (y % 24 === 0) {
      ctx.fillStyle = '#ff5fd2';
      ctx.fillRect(fx + fw - 4, fy + y + 2, 2, 2);
    }
  }
  drawText(ctx, '第一页 · 已收笔（取景框 480×270）', fx + fw / 2, fy + fh + 4, 10, COLOR.textDim, 'center', 600, false);

  // 右：统计
  const sx = 232;
  const sy = 60;
  const sw = 206;
  const sh = 108;
  drawPanel(ctx, a.panel, sx, sy, sw, sh);
  drawText(ctx, '通 关 统 计', sx + sw / 2, sy + 6, 11, COLOR.gold, 'center', 800);
  ctx.fillStyle = 'rgba(240,199,90,0.3)';
  ctx.fillRect(sx + 14, sy + 21, sw - 28, 1);
  const lines: [string, string][] = [
    ['觉醒度', `Lv.${view.level}`],
    ['已占据点', `${view.captured} / 4`],
    ['累计击杀', String(view.totalKills)],
    ['守夜', `成功 ${view.tidesDefended} · 失守 ${view.tidesFailed}`],
    ['游玩时间', view.playTime],
  ];
  lines.forEach(([k, v], i) => {
    const ly = sy + 26 + i * 15;
    drawText(ctx, k, sx + 14, ly, 10, COLOR.textDim, 'left', 600, false);
    drawText(ctx, v, sx + sw - 14, ly, 10, i === 0 ? '#ffe89a' : COLOR.text, 'right', 700, false);
  });

  drawText(ctx, '第一页已收笔——镇子已定稿，不再一遍遍回到开头。', W / 2, 172, 10, '#f0ecfa', 'center', 600, false);
  drawText(ctx, '可以合上这一页；也可以再翻开它、留在画里，把这页继续养着。星界传送门亮起：', W / 2, 184, 10, '#f0ecfa', 'center', 600, false);
  drawText(ctx, 'NEXT CANVAS: ? / 96×96 GRID · 1536×1536 / UNTITLED', W / 2, 196, 10, COLOR.cyan, 'center', 700);
  drawText(ctx, '《像素尽头》v1.2 · 豆包 Seedream 5.0 Flash 美术 · Canvas 2D / WebAudio', W / 2, 210, 10, '#c6cde6', 'center', 500, false);

  // 按钮（「继续留在画里」= 再翻开这页、继续养着它 → 后日谈）
  const labels = ['再翻开这页（留下）', '合上这页（返回）'];
  const totalW = ENDING_UI.btnW * 2 + ENDING_UI.btnGap;
  const bx0 = W / 2 - totalW / 2;
  for (let i = 0; i < 2; i++) {
    const bx = bx0 + i * (ENDING_UI.btnW + ENDING_UI.btnGap);
    const by = ENDING_UI.btnY;
    const sel = view.sel === i;
    drawPanel(ctx, a.panel, bx, by, ENDING_UI.btnW, ENDING_UI.btnH, 1);
    if (sel) {
      ctx.strokeStyle = Math.floor(time * 2) % 2 === 0 ? COLOR.gold : '#8a6a3a';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 3.5, by + 3.5, ENDING_UI.btnW - 7, ENDING_UI.btnH - 7);
      drawText(ctx, '▶', bx + 9, by + 8, 10, COLOR.gold, 'left', 700);
    }
    drawText(ctx, labels[i]!, bx + ENDING_UI.btnW / 2, by + 7, 11, sel ? '#fff6d8' : '#e2decf', 'center', sel ? 800 : 600);
  }
  drawText(
    ctx,
    view.touch ? '点击按钮 · 再翻开这页进入后日谈（自由占点、守夜、刷怪）' : 'Enter 再翻开这页（后日谈）· Esc 合上返回标题 · 点击按钮',
    W / 2,
    258,
    10,
    COLOR.textDim,
    'center',
    500,
    false
  );
}

// ---------- 地牢 HUD ----------
export function drawDungeonHud(ctx: CanvasRenderingContext2D, a: Assets, d: DungeonHudView, time: number): void {
  if (d.touch) {
    // 移动端紧凑地牢 HUD：血/魔条 + 房间一行 + Boss 血条 + 3 技能槽
    drawPanel(ctx, a.panel, 6, 6, 150, 38);
    drawInnerBox(ctx, 11, 10, 26, 28, 0.55);
    drawText(ctx, 'Lv', 24, 12, 8, COLOR.gold, 'center', 700, false);
    drawText(ctx, String(d.level), 24, 22, 12, '#ffffff', 'center', 800);
    drawBar(ctx, 42, 10, 108, 11, d.hp / d.maxHp, '#ff8b92', '#c93345', `HP ${d.hp}/${d.maxHp}`);
    drawBar(ctx, 42, 23, 108, 10, d.mp / d.maxMp, '#9be6ff', '#3b7fd4', `MP ${d.mp}/${d.maxMp}`);
    drawText(ctx, `${d.regionName} · ${d.roomName}`, W - 8, 10, 10, COLOR.gold, 'right', 700);
    if (d.boss) {
      const bx = 72;
      const by = 46;
      const bw = 336;
      drawPanel(ctx, a.panel, bx, by, bw, 34);
      drawText(ctx, `${d.boss.name} · 第 ${d.boss.phase} 阶段`, bx + 10, by + 4, 10, '#ffd8bc', 'left', 700);
      const ratio = Math.max(0, Math.min(1, d.boss.hp / d.boss.maxHp));
      ctx.fillStyle = '#0b0c1a';
      ctx.fillRect(bx + 9, by + 19, bw - 18, 10);
      ctx.fillStyle = '#4a1f26';
      ctx.fillRect(bx + 10, by + 20, bw - 20, 8);
      ctx.fillStyle = '#ff6b6b';
      ctx.fillRect(bx + 10, by + 20, Math.round((bw - 20) * ratio), 8);
      ctx.fillStyle = '#ffb3b3';
      ctx.fillRect(bx + 10, by + 20, Math.round((bw - 20) * ratio), 2);
    }
    if (d.prompt) {
      const tw = textWidth(ctx, d.prompt, 10, 700);
      const pw = Math.min(W - 20, tw + 24);
      drawPanel(ctx, a.panel, W / 2 - pw / 2, 190, pw, 24);
      drawText(ctx, d.prompt, W / 2, 197, 10, '#ffffff', 'center', 700);
    }
    if (d.comboActive && d.comboStage !== undefined) drawText(ctx, `连段 ${d.comboStage + 1}/3`, W / 2, 222, 9, '#ffe89a', 'center', 700);
    if (d.skillSlots) drawSkillBar(ctx, a, d.skillSlots, W / 2 - 49, 234, 30, 4, time);
    if (d.boss && Math.floor(time * 3) % 2 === 0) {
      ctx.fillStyle = 'rgba(255,107,107,0.6)';
      ctx.fillRect(0, 0, W, 2);
    }
    return;
  }
  // 状态面板
  drawPanel(ctx, a.panel, 6, 6, 176, 60);
  drawInnerBox(ctx, 12, 12, 32, 38, 0.55);
  drawText(ctx, '觉醒', 28, 14, 10, COLOR.gold, 'center', 700);
  drawText(ctx, String(d.level), 28, 27, 16, '#ffffff', 'center', 800);
  drawIcon(ctx, a.icons, 0, 46, 10);
  drawBar(ctx, 64, 11, 102, 12, d.hp / d.maxHp, '#ff8b92', '#c93345', `HP ${d.hp}/${d.maxHp}`, 10);
  drawIcon(ctx, a.icons, 1, 46, 24);
  drawBar(ctx, 64, 25, 102, 12, d.mp / d.maxMp, '#9be6ff', '#3b7fd4', `MP ${d.mp}/${d.maxMp}`, 10);
  drawIcon(ctx, a.icons, 2, 47, 40);
  drawBar(ctx, 64, 40, 102, 10, d.exp / d.expNext, '#ffe89a', '#d09a3a', `EXP ${d.exp}/${d.expNext}`);

  // 区域 / 房间
  drawPanel(ctx, a.panel, 186, 6, 152, 26);
  drawText(ctx, `${d.regionName} · ${d.roomName}`, 262, 12, 11, COLOR.gold, 'center', 700);
  drawText(ctx, '地牢内时间与夜潮暂停', 262, 36, 10, '#c6cde6', 'center', 500, false);

  // Boss 血条
  if (d.boss) {
    const bx = 108;
    const by = 48;
    const bw = 264;
    drawPanel(ctx, a.panel, bx, by, bw, 38);
    drawText(ctx, `${d.boss.name} · 第 ${d.boss.phase} 阶段`, bx + 12, by + 4, 11, '#ffd8bc', 'left', 700);
    drawText(ctx, `${Math.max(0, Math.ceil(d.boss.hp))}/${d.boss.maxHp}`, bx + bw - 12, by + 5, 10, COLOR.textDim, 'right', 600, false);
    const ratio = d.boss.hp / d.boss.maxHp;
    ctx.fillStyle = '#0b0c1a';
    ctx.fillRect(bx + 11, by + 21, bw - 22, 11);
    ctx.fillStyle = '#4a1f26';
    ctx.fillRect(bx + 12, by + 22, bw - 24, 9);
    ctx.fillStyle = '#ff6b6b';
    ctx.fillRect(bx + 12, by + 22, Math.round((bw - 24) * Math.max(0, ratio)), 9);
    ctx.fillStyle = '#ffb3b3';
    ctx.fillRect(bx + 12, by + 22, Math.round((bw - 24) * Math.max(0, ratio)), 3);
    // 阶段刻度（66% / 33%）
    ctx.fillStyle = 'rgba(8,9,22,0.8)';
    ctx.fillRect(bx + 12 + Math.round((bw - 24) * 0.66), by + 22, 1, 9);
    ctx.fillRect(bx + 12 + Math.round((bw - 24) * 0.33), by + 22, 1, 9);
  }

  // v1.6：左下武器/连段 + 3 技能槽
  if (d.weaponName) {
    const combo = d.comboActive && d.comboStage !== undefined ? ` · 连段 ${d.comboStage + 1}/3` : '';
    drawText(ctx, `${d.weaponName}${combo}`, 9, 186, 10, d.comboActive ? '#ffe89a' : '#d6dcf5', 'left', 700);
  }
  if (d.skillSlots) drawSkillBar(ctx, a, d.skillSlots, 8, 200, 38, 5, time);

  // 交互提示
  if (d.prompt) {
    const tw = textWidth(ctx, d.prompt, 11, 700);
    const pw = tw + 34;
    drawPanel(ctx, a.panel, W / 2 - pw / 2, 200, pw, 28);
    drawText(ctx, d.prompt, W / 2, 208, 11, '#ffffff', 'center', 700);
  }

  // 底部按键条
  if (d.showKeybar && d.keybarAlpha > 0.02) {
    const ka = Math.max(0, Math.min(1, d.keybarAlpha));
    ctx.globalAlpha = ka;
    ctx.fillStyle = 'rgba(8,9,22,0.84)';
    ctx.fillRect(0, 246, W, 24);
    ctx.fillStyle = 'rgba(240,199,90,0.35)';
    ctx.fillRect(0, 246, W, 1);
    drawText(
      ctx,
      d.touch
        ? '摇杆移动 · 普攻 · 3 技能 · 药水 · 交互/出口 · 行囊 · 暂停'
        : 'WASD 移动 · J 连段 / K·L·U 技能槽 · H 药水 · E 交互/出口 · B 行囊 · Esc 暂停',
      8,
      253,
      10,
      '#eef1ff',
      'left',
      600
    );
    ctx.globalAlpha = 1;
  }
  // Boss 出场时的微弱警示描边
  if (d.boss && Math.floor(time * 3) % 2 === 0) {
    ctx.fillStyle = 'rgba(255,107,107,0.6)';
    ctx.fillRect(0, 0, W, 2);
  }
}

/** 地牢内死亡遮罩（与主世界「重置回晨星镇」区分：在地牢入口重新拼合） */
export function drawDungeonDeadOverlay(ctx: CanvasRenderingContext2D, a: Assets, t: number): void {
  const alpha = Math.min(0.84, t * 0.9);
  ctx.fillStyle = `rgba(8,6,16,${alpha.toFixed(3)})`;
  ctx.fillRect(0, 0, W, H);
  if (t > 0.25) {
    drawText(ctx, '墨 迹 溃 散 …', W / 2, 104, 24, COLOR.red, 'center', 800);
    drawText(ctx, '地牢的方格正把你拼回入口大厅', W / 2, 142, 12, COLOR.text, 'center', 600);
    drawPanel(ctx, a.panel, W / 2 - 68, 166, 136, 30);
    drawText(ctx, '请稍候 …', W / 2, 175, 11, COLOR.textDim, 'center', 600);
  }
}
