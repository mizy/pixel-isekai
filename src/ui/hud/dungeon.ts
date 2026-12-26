// 地牢 HUD 与死亡遮罩（480×270 逻辑画布；绘制只读取视图与资源）
import { bossLabels } from './notices';
import { drawIcon, type Assets } from '../../assets';
import { drawVitals, plaque } from './vitals';
import { COLOR, CONTROL_ICONS, H, W } from '../../data';
import {
  drawBar,
  drawInnerBox,
  drawPanel,
  drawSkillBar,
  drawText,
  textWidth,
  type DungeonHudView,
} from './panels';

export type { DungeonHudView } from './panels';

// ---------- 地牢 HUD ----------
export function drawDungeonHud(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  d: DungeonHudView & { portraitIndex?: number },
  time: number,
  promptY?: number,
): void {
  // 阶段和招式共用血条标题行，战斗时替换房间名。
  if (d.boss) {
    const { hp, maxHp } = d.boss;
    const x = d.touch ? 160 : 186;
    const w = W - x - 6;
    const { title, hint } = bossLabels(d.boss);
    drawPanel(ctx, a.panel, x, 6, w, 38);
    drawText(ctx, title, x + 10, 12, 10, '#ffd8bc', 'left', 700);
    drawText(ctx, hint, x + 118, 12, 10, COLOR.gold, 'left', 600, false);
    drawText(
      ctx,
      `${Math.max(0, Math.ceil(hp))}/${maxHp}`,
      x + w - 10,
      12,
      10,
      COLOR.textDim,
      'right',
      600,
      false,
    );
    const bar = w - 20;
    const fill = Math.round(bar * Math.min(1, Math.max(0, hp / maxHp)));
    ctx.fillStyle = '#0b0c1a';
    ctx.fillRect(x + 9, 26, bar + 2, 11);
    ctx.fillStyle = '#4a1f26';
    ctx.fillRect(x + 10, 27, bar, 9);
    ctx.fillStyle = '#ff6b6b';
    ctx.fillRect(x + 10, 27, fill, 9);
    ctx.fillStyle = '#ffb3b3';
    ctx.fillRect(x + 10, 27, fill, 2);
    ctx.fillStyle = 'rgba(8,9,22,0.8)';
    for (const mark of [0.33, 0.66]) ctx.fillRect(x + 10 + Math.round(bar * mark), 27, 1, 9);
    if (Math.floor(time * 3) % 2 === 0) {
      ctx.fillStyle = 'rgba(255,107,107,0.6)';
      ctx.fillRect(0, 0, W, 2);
    }
  }
  if (d.touch) {
    // 移动端紧凑地牢 HUD：血/魔条 + 房间名或 Boss 血条 + 3 技能槽
    drawPanel(ctx, a.panel, 6, 6, 150, 38);
    drawInnerBox(ctx, 11, 10, 26, 28, 0.55);
    drawText(ctx, 'Lv', 24, 12, 8, COLOR.gold, 'center', 700, false);
    drawText(ctx, String(d.level), 24, 22, 12, '#ffffff', 'center', 800);
    drawBar(ctx, 42, 10, 108, 11, d.hp / d.maxHp, '#ff8b92', '#c93345', `HP ${d.hp}/${d.maxHp}`);
    drawBar(ctx, 42, 23, 108, 10, d.mp / d.maxMp, '#9be6ff', '#3b7fd4', `MP ${d.mp}/${d.maxMp}`);
    if (!d.boss) drawText(ctx, `${d.regionName} · ${d.roomName}`, W - 8, 10, 10, COLOR.gold, 'right', 700);
    if (d.prompt) {
      const tw = textWidth(ctx, d.prompt, 10, 700);
      const pw = Math.min(W - 20, tw + 24);
      drawPanel(ctx, a.panel, W / 2 - pw / 2, promptY ?? 190, pw, 24);
      drawText(ctx, d.prompt, W / 2, (promptY ?? 190) + 7, 10, '#ffffff', 'center', 700);
    }
    if (d.comboActive && d.comboStage !== undefined)
      drawText(ctx, `连段 ${d.comboStage + 1}/3`, W / 2, (promptY ?? 190) + 32, 9, '#ffe89a', 'center', 700);
    if (promptY === undefined && d.skillSlots)
      drawSkillBar(ctx, a, d.skillSlots, W / 2 - 49, 234, 30, 4, time, d.mp);
    return;
  }
  drawVitals(ctx, a, d, d.portraitIndex ?? 0);
  if (!d.boss) {
    plaque(ctx, 180, 6, 120, 31);
    drawText(ctx, d.regionName + ' · ' + d.roomName, 240, 10, 10, COLOR.gold, 'center', 700, false);
    drawText(ctx, '地牢内时间与夜潮暂停', 240, 23, 8, '#c6cde6', 'center', 500, false);
  }

  // v1.6：左下武器/连段 + 3 技能槽
  if (d.weaponName) {
    const combo = d.comboActive && d.comboStage !== undefined ? ` · 连段 ${d.comboStage + 1}/3` : '';
    drawIcon(ctx, a.icons, CONTROL_ICONS.attack, 8, 182);
    drawText(ctx, `${d.weaponName}${combo}`, 27, 186, 10, d.comboActive ? '#ffe89a' : '#d6dcf5', 'left', 700);
  }
  if (d.skillSlots) drawSkillBar(ctx, a, d.skillSlots, 8, 200, 38, 5, time, d.mp);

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
      600,
    );
    ctx.globalAlpha = 1;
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
