// 行囊 / 技能 / 装备 / 角色四页签面板，全部绘制在 480×270 逻辑画布上。
// 公开入口：drawInventoryPanel / INV_UI / InventoryView / InventorySkillRow。
// 输入：Canvas 2D context、Assets、InventoryView 快照与时间。
// 副作用：纯绘制（写入传入的 context）。状态归属：无状态。
// 依赖方向：ui-inventory -> ui-primitives / actors / assets / config（不反向依赖 ui.ts）。
import { drawActor } from '../../animation';
import type { Assets } from '../../assets';
import { drawIcon } from '../../assets';
import { COLOR, H, W } from '../../data';
import {
  drawCastPortrait,
  drawInnerBox,
  drawItemIcon,
  drawPanel,
  drawText,
  wrapText,
} from '../components/paint';

export interface InventorySkillRow {
  name: string;
  icon: number;
  cost: string;
  desc: string;
  locked?: boolean;
  rank: number;
  maxRank: number;
  /** 当前可加点（技能点足够、已解锁、未满级） */
  canUpgrade?: boolean;
  /** v1.6：技能类型与槽位归属 */
  id?: string;
  kind?: 'basic' | 'active' | 'passive';
  /** 已装备的槽位下标（0/1/2），未装备为 -1 */
  equippedSlot?: number;
}

export interface InventoryView {
  tab: number;
  items: readonly { name: string; icon: number; count: number; desc: string }[];
  skills: readonly InventorySkillRow[];
  equips: readonly { slot: string; name: string; icon: number; desc: string; equipped?: boolean }[];
  stats: readonly { label: string; value: string }[];
  readHint: string | null;
  skillPoints: number;
  skillSel: number;
  skillMsg: string | null;
  touch?: boolean;
  /** v1.6：3 个技能槽当前装备的主动技能 id */
  skillSlots?: readonly string[];
  /** 角色页属性摘要 + 高清立绘 */
  hero?: {
    level: number;
    hp: number;
    maxHp: number;
    mp: number;
    maxMp: number;
    swordDmg: number;
    fireDmg: number;
    kills: number;
    ink: number;
    captured: number;
    skillPoints: number;
    actor: number;
    /** true = 已换上旧冒险装；false = 还穿着现代冲锋衣（兼容旧字段） */
    outfit?: boolean;
    /** v1.6：当前时装显示名 */
    outfitName?: string;
  };
}

/** 行囊 / 技能 / 装备 / 角色 四页签面板布局（点击热区与绘制共用） */
export const INV_UI = {
  px: 24,
  py: 4,
  pw: 432,
  ph: 262,
  tabX: 40,
  tabY: 28,
  tabW: 92,
  tabH: 22,
  tabStep: 98,
  tabCount: 4,
  cx: 40,
  cy: 58,
  cw: 392,
  ch: 188,
  /** v1.6 技能页：左列 9 行 + 右侧详情/槽位/加点 */
  skillStep: 20,
  skillH: 19,
  skillListW: 190,
  detailX: 240,
  detailY: 58,
  detailW: 192,
  detailH: 188,
  slotBtnY: 164,
  slotBtnW: 58,
  slotBtnH: 24,
  slotBtnStep: 62,
  upgradeBtnY: 196,
  upgradeBtnW: 192,
  upgradeBtnH: 22,
} as const;

// ---------- 行囊 / 技能 / 装备 / 角色面板（四页签，正文 10–12px） ----------
export function drawInventoryPanel(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  view: InventoryView,
  time: number,
): void {
  ctx.fillStyle = 'rgba(5,7,18,0.82)';
  ctx.fillRect(0, 0, W, H);
  const A = INV_UI;
  const { px, py, pw, ph, tabX, tabY, tabW, tabH, tabStep, tabCount, cx, cy, cw, skillStep, skillH } = A;
  drawPanel(ctx, a.panel, px, py, pw, ph);
  drawText(ctx, '冒险者行囊', px + 16, py + 7, 15, COLOR.gold, 'left', 800);
  // 技能点徽标（右上）
  const spPulse = view.skillPoints > 0 ? 0.78 + 0.22 * Math.sin(time * 5) : 1;
  drawText(
    ctx,
    `技能点 ×${view.skillPoints}`,
    px + pw - (view.touch ? 92 : 16),
    py + 10,
    11,
    view.skillPoints > 0 ? `rgba(255,232,154,${spPulse.toFixed(2)})` : COLOR.textDim,
    'right',
    700,
    false,
  );
  // 触屏：面板内右上角可点「关闭」（触屏模式下隐藏覆盖 UI 的摇杆/攻击键）
  if (view.touch) {
    drawInnerBox(ctx, px + pw - 80, py + 2, 70, 22, 0.78);
    ctx.strokeStyle = 'rgba(127,231,255,0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + pw - 79.5, py + 2.5, 69, 21);
    drawText(ctx, '关闭', px + pw - 45, py + 8, 10, '#e8fbff', 'center', 700);
  }
  // 页签（1-4；Q/E 循环）
  const tabs = ['1 背包', '2 技能', '3 装备', '4 角色'];
  for (let i = 0; i < tabCount; i++) {
    const tx = tabX + i * tabStep;
    const active = view.tab === i;
    drawInnerBox(ctx, tx, tabY, tabW, tabH, active ? 0.92 : 0.48);
    if (active) {
      ctx.strokeStyle = COLOR.gold;
      ctx.lineWidth = 1;
      ctx.strokeRect(tx + 0.5, tabY + 0.5, tabW - 1, tabH - 1);
      ctx.fillStyle = COLOR.gold;
      ctx.fillRect(tx + tabW / 2 - 8, tabY + tabH - 2, 16, 2);
    }
    drawText(
      ctx,
      tabs[i]!,
      tx + tabW / 2,
      tabY + 5,
      11,
      active ? '#fff6d8' : COLOR.textDim,
      'center',
      active ? 700 : 500,
    );
  }

  if (view.tab === 0) {
    // 背包：两列物品
    if (view.items.length === 0) {
      drawText(ctx, '行囊里空空如也——去镇外收集素材吧。', W / 2, cy + 54, 11, COLOR.textDim, 'center', 500);
    }
    view.items.forEach((it, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const iw = 192;
      const ix = cx + col * 200;
      const iy = cy + row * 32;
      drawInnerBox(ctx, ix, iy, iw, 30, 0.58);
      drawItemIcon(ctx, a.icons, it.icon, ix + 8, iy + 9);
      drawText(ctx, it.name, ix + 30, iy + 3, 11, COLOR.text, 'left', 700);
      drawText(ctx, `×${it.count}`, ix + iw - 8, iy + 4, 10, COLOR.gold, 'right', 700);
      drawText(ctx, it.desc, ix + 30, iy + 16, 10, COLOR.textDim, 'left', 500, false);
    });
    if (view.readHint) {
      drawInnerBox(ctx, cx, 218, cw, 24, 0.62);
      if (view.touch) {
        ctx.strokeStyle = 'rgba(127,231,255,0.6)';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + 0.5, 218.5, cw - 1, 23);
      }
      drawText(ctx, view.readHint, cx + 8, 224, 10, COLOR.cyan, 'left', 600, false);
    }
  } else if (view.tab === 1) {
    // 技能页：左列 9 行（基础/主动/被动）+ 右侧详情、3 技能槽装备、加点
    const list = view.skills.slice(0, 9);
    const slotKeys = ['K', 'L', 'U'];
    list.forEach((sk, i) => {
      const iy = cy + i * skillStep;
      const selected = view.skillSel === i;
      drawInnerBox(ctx, cx, iy, A.skillListW, skillH, sk.locked ? 0.34 : selected ? 0.8 : 0.5);
      if (selected) {
        ctx.strokeStyle = Math.floor(time * 3) % 2 === 0 ? COLOR.gold : '#b8903f';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + 0.5, iy + 0.5, A.skillListW - 1, skillH - 1);
        drawText(ctx, '▶', cx + 1, iy + 4, 8, COLOR.gold, 'left', 700, false);
      }
      drawIcon(ctx, a.icons, sk.icon, cx + 10, iy + 1);
      drawText(
        ctx,
        sk.name,
        cx + 29,
        iy + 4,
        10,
        sk.locked ? COLOR.textDim : selected ? '#fff6d8' : COLOR.cyan,
        'left',
        700,
      );
      const eqSlot = sk.equippedSlot ?? -1;
      if (eqSlot >= 0) {
        drawText(ctx, slotKeys[eqSlot] ?? '', cx + A.skillListW - 6, iy + 4, 9, '#ffe89a', 'right', 800);
      }
      for (let r = 0; r < sk.maxRank; r++) {
        const pxr = cx + A.skillListW - 38 + r * 8;
        ctx.fillStyle = r < sk.rank ? COLOR.gold : 'rgba(80,88,130,0.95)';
        ctx.fillRect(pxr, iy + 7, 6, 6);
        ctx.fillStyle = r < sk.rank ? '#fff6c0' : 'rgba(30,34,60,0.95)';
        ctx.fillRect(pxr, iy + 7, 6, 1);
      }
    });
    const sel = view.skills[view.skillSel];
    drawInnerBox(ctx, A.detailX - 2, A.detailY, A.detailW + 2, A.detailH, 0.58);
    if (sel) {
      drawIcon(ctx, a.icons, sel.icon, A.detailX + 2, A.detailY + 4);
      drawText(
        ctx,
        sel.name,
        A.detailX + 22,
        A.detailY + 3,
        12,
        sel.locked ? COLOR.textDim : '#fff6d8',
        'left',
        800,
      );
      drawText(
        ctx,
        sel.cost,
        A.detailX + 2,
        A.detailY + 21,
        9,
        sel.locked ? COLOR.textDim : COLOR.gold,
        'left',
        700,
        false,
      );
      let dy = A.detailY + 34;
      for (const line of wrapText(ctx, sel.desc, A.detailW - 8, 10, 500).slice(0, 3)) {
        drawText(
          ctx,
          line,
          A.detailX + 2,
          dy,
          10,
          sel.locked ? 'rgba(160,170,200,0.95)' : COLOR.textDim,
          'left',
          500,
          false,
        );
        dy += 12;
      }
      drawText(ctx, '等级', A.detailX + 2, A.detailY + 76, 9, COLOR.textDim, 'left', 600, false);
      for (let r = 0; r < sel.maxRank; r++) {
        const pxr = A.detailX + 32 + r * 11;
        ctx.fillStyle = r < sel.rank ? COLOR.gold : 'rgba(80,88,130,0.95)';
        ctx.fillRect(pxr, A.detailY + 78, 8, 8);
        ctx.fillStyle = r < sel.rank ? '#fff6c0' : 'rgba(30,34,60,0.95)';
        ctx.fillRect(pxr, A.detailY + 78, 8, 1);
      }
      drawText(
        ctx,
        '装备到技能槽（数字键 1/2/3）',
        A.detailX + 2,
        A.detailY + 98,
        9,
        COLOR.gold,
        'left',
        600,
        false,
      );
      const slotIds = view.skillSlots ?? [];
      for (let i = 0; i < 3; i++) {
        const bx = A.detailX + i * A.slotBtnStep;
        const by = A.slotBtnY;
        const on = !!sel.id && slotIds[i] === sel.id;
        drawInnerBox(ctx, bx, by, A.slotBtnW, A.slotBtnH, on ? 0.92 : 0.5);
        ctx.strokeStyle = on ? COLOR.gold : 'rgba(127,231,255,0.4)';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, A.slotBtnW - 1, A.slotBtnH - 1);
        drawText(
          ctx,
          `槽${i + 1} ${slotKeys[i]}`,
          bx + A.slotBtnW / 2,
          by + 7,
          9,
          on ? '#fff6d8' : COLOR.text,
          'center',
          700,
        );
      }
      const by2 = A.upgradeBtnY;
      drawInnerBox(ctx, A.detailX, by2, A.upgradeBtnW, A.upgradeBtnH, sel.canUpgrade ? 0.84 : 0.42);
      const btnLabel = sel.locked
        ? '未解锁（先满足解锁条件）'
        : sel.rank >= sel.maxRank
          ? '已满级'
          : sel.canUpgrade
            ? '加点（Enter）'
            : '技能点不足';
      drawText(
        ctx,
        btnLabel,
        A.detailX + A.upgradeBtnW / 2,
        by2 + 6,
        10,
        sel.canUpgrade ? '#fff6d8' : COLOR.textDim,
        'center',
        700,
      );
      if (view.skillMsg) drawText(ctx, view.skillMsg, W / 2, 226, 10, '#fff2b0', 'center', 600, false);
    }
  } else if (view.tab === 2) {
    // 装备页 + 属性汇总（武器/时装可点击或 Enter 购买/切换）
    view.equips.slice(0, 5).forEach((eq, i) => {
      const iy = cy + i * 29;
      const selRow = view.skillSel === i;
      drawInnerBox(ctx, cx, iy, cw, 27, eq.equipped ? 0.62 : selRow ? 0.58 : 0.44);
      if (selRow) {
        ctx.strokeStyle = 'rgba(240,199,90,0.65)';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + 0.5, iy + 0.5, cw - 1, 26);
      }
      drawIcon(ctx, a.icons, eq.icon, cx + 10, iy + 6);
      drawText(ctx, eq.slot, cx + 32, iy + 8, 10, COLOR.gold, 'left', 700);
      drawText(
        ctx,
        eq.name,
        cx + 76,
        iy + 2,
        11,
        eq.equipped ? COLOR.text : 'rgba(222,226,240,0.92)',
        'left',
        700,
      );
      if (eq.slot === '武器' && eq.equipped) drawInnerBox(ctx, cx + cw - 62, iy, 62, 27, 0.85);
      const status =
        eq.slot === '武器' && eq.equipped
          ? '换目标'
          : eq.equipped
            ? eq.slot === '时装'
              ? '着装'
              : '已装备'
            : eq.slot === '武器'
              ? '点击购买/切换'
              : eq.slot === '时装'
                ? '点击切换'
                : eq.slot === '已换下' || eq.slot === '已收纳'
                  ? '收在行囊'
                  : eq.slot === '未获得'
                    ? '未获得'
                    : '未持有';
      drawText(
        ctx,
        status,
        cx + cw - 10,
        iy + 4,
        10,
        eq.equipped
          ? COLOR.cyan
          : eq.slot === '武器' || eq.slot === '时装'
            ? '#ffe89a'
            : eq.slot === '已换下' || eq.slot === '已收纳'
              ? '#c9b8ff'
              : '#9aa2c4',
        'right',
        700,
      );
      drawText(ctx, eq.desc, cx + 76, iy + 15, 10, COLOR.textDim, 'left', 500, false);
    });
    const sy = 204;
    drawInnerBox(ctx, cx, sy, cw, 34, 0.58);
    view.stats.forEach((st, i) => {
      const sx = cx + 12 + i * 96;
      drawText(ctx, st.label, sx, sy + 3, 10, COLOR.textDim, 'left', 500, false);
      drawText(ctx, st.value, sx, sy + 16, 12, COLOR.text, 'left', 700, false);
    });
  } else {
    // 角色页同时展示当前服装的肖像和地图动作。
    const bx = px + 14;
    const by = 56;
    const bw = 142;
    const bh = 180;
    drawInnerBox(ctx, bx, by, bw, bh, 0.66);
    // 未完成稿底纹（铅笔格 / 青色故障点，不盖人物）
    ctx.strokeStyle = 'rgba(160,178,235,0.12)';
    ctx.lineWidth = 1;
    for (let gy = by + 20; gy < by + bh - 8; gy += 24) {
      ctx.beginPath();
      ctx.moveTo(bx + 8, gy);
      ctx.lineTo(bx + bw - 8, gy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(127,231,255,0.4)';
    ctx.fillRect(bx + 6, by + bh - 8, 6, 2);
    ctx.fillRect(bx + bw - 14, by + bh - 14, 4, 4);
    ctx.fillStyle = 'rgba(255,122,217,0.4)';
    ctx.fillRect(bx + bw - 8, by + bh - 6, 3, 3);
    const hero = view.hero;
    const cell = hero?.actor ?? 0;
    if (a.cast) {
      drawCastPortrait(ctx, a.cast, cell, bx + 6, by + 6, bw - 12);
      ctx.strokeStyle = COLOR.gold;
      ctx.strokeRect(bx + 6, by + 6, bw - 12, bw - 12);
    }
    drawActor(
      ctx,
      cell,
      bx + (a.cast ? 22 : bw / 2),
      by + bh - (a.cast ? 5 : 25),
      { sheets: a.actors, dir: 'down', time, phase: 0, stride: 0, moving: false },
      a.cast ? 1.2 : 4.2,
    );
    drawText(
      ctx,
      hero?.outfitName ?? '现代冲锋衣',
      bx + (a.cast ? 87 : bw / 2),
      by + bh - 24,
      11,
      COLOR.gold,
      'center',
      700,
      false,
    );

    const rx = 194;
    const rw = 238;
    drawText(ctx, '角色属性', rx, 58, 12, COLOR.gold, 'left', 800);
    ctx.fillStyle = 'rgba(240,199,90,0.35)';
    ctx.fillRect(rx, 74, rw, 1);
    if (hero) {
      const cells: [string, string][] = [
        ['觉醒度', `Lv.${hero.level}`],
        ['生命', `${hero.hp}/${hero.maxHp}`],
        ['魔力', `${hero.mp}/${hero.maxMp}`],
        ['技能点', `×${hero.skillPoints}`],
        ['挥剑 / 火球', `${hero.swordDmg} / ${hero.fireDmg}`],
        ['累计击杀', String(hero.kills)],
      ];
      cells.forEach(([label, value], i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x0 = rx + col * 122;
        const y0 = 80 + row * 29;
        drawText(ctx, label, x0, y0, 10, COLOR.textDim, 'left', 500, false);
        drawText(ctx, value, x0, y0 + 11, 12, i === 0 ? '#ffe89a' : COLOR.text, 'left', 700, false);
      });
    }
    ctx.fillStyle = 'rgba(240,199,90,0.25)';
    ctx.fillRect(rx, 174, rw, 1);
    drawText(ctx, '装备槽', rx, 180, 11, COLOR.gold, 'left', 700);
    view.equips.slice(0, 4).forEach((eq, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const ex = rx + col * 122;
      const ey = 196 + row * 23;
      drawIcon(ctx, a.icons, eq.icon, ex, ey - 1);
      const nm = eq.name.length > 9 ? `${eq.name.slice(0, 9)}…` : eq.name;
      drawText(ctx, nm, ex + 20, ey + 1, 10, eq.equipped ? COLOR.text : '#8f98b8', 'left', 600, false);
    });
  }

  const bottomHint =
    view.tab === 1
      ? view.touch
        ? '点技能行选择 · 点槽位装备 · 点加点按钮 · 右上角「关闭」'
        : 'W / S 选技能 · Enter 加点 · 1 / 2 / 3 装备到槽位 · Q / E 切页 · B 关闭'
      : view.tab === 2
        ? view.touch
          ? '点武器行确认 · 换目标可预览 · 格伦熔炉可锻造强化'
          : 'D 换目标 · W/S 选行 · Enter 确认 · 格伦熔炉可锻造强化'
        : view.touch
          ? '点击页签切换 · 点提示条读卷轴 · 右上角「关闭」'
          : 'Q / E 或 1–4 切换页签 · B / Esc 关闭 · H 使用回复药水';
  drawText(
    ctx,
    view.tab === 2 && view.skillMsg ? view.skillMsg : bottomHint,
    W / 2,
    py + ph - 20,
    10,
    COLOR.textDim,
    'center',
    500,
  );
}
