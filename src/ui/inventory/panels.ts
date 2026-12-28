import { drawArmory, equipmentPaint } from '../equipment/frame';
import { kitBonus } from '../../data';
import { relicLabel } from '../equipment/summary';
import { drawActor } from '../../animation';
import type { Assets } from '../../assets';
import { SKILL_SLOT_LABELS } from '../../data';
import { drawCastPortrait } from '../components/paint';
import { drawBag, drawEquipment } from '../equipment/panel';
import { cyan, dim, gold, navy, painter, white, type Paint } from './paint';
import { INV_UI as A, type InventoryView } from './view';
export { INV_UI } from './view';
export type { InventoryView, InventorySkillRow } from './view';

function skills(p: Paint, v: InventoryView) {
  v.skills.forEach((s, i) => {
    const r = A.skill(i),
      [x, y] = r;
    p.box(r, v.skillSel === i, s.locked ? '#151e32' : '#182d49');
    p.icon(s.icon, x + 25, y + 1, 1.5, s.name);
    p.label(s.name, x + 37, y + 24, 10, s.locked ? dim : white, 'center');
    const slot = s.equippedSlot ?? -1;
    const key = s.id === 'rewrite' ? (v.touch ? '画笔' : 'F') : SKILL_SLOT_LABELS[slot];
    p.label(
      s.locked ? '未解锁' : (key ? key + ' · ' : '') + 'Lv.' + s.rank,
      x + 37,
      y + 36,
      10,
      s.locked ? dim : cyan,
      'center',
    );
  });
  const s = v.skills[v.skillSel];
  if (!s) return;
  p.heading(s.icon, s.name + '  Lv.' + s.rank, s.cost);
  p.lines(s.desc, 106, 3, 10, white);
  if (!s.locked && s.rank < s.maxRank) p.label('升级  ' + v.preview, 263, 148, 10, gold);
  if (s.kind === 'active' && s.id !== 'rewrite' && !s.locked) {
    SKILL_SLOT_LABELS.forEach((key, i) => {
      const r = A.slot(i),
        x = r[0] + 33;
      const equipped = v.skills.find((row) => row.id && row.id === v.skillSlots?.[i]);
      p.box(r, s.equippedSlot === i);
      p.label('槽 ' + key, x, 169, 10, cyan, 'center');
      p.label(equipped?.name ?? '空', x, 184, 10, white, 'center');
    });
  } else
    p.label(
      s.locked ? '解锁后可用' : s.id === 'rewrite' ? '画笔独立使用 · 无需装槽' : s.kind === 'basic' ? '基础攻击 · 无需装槽' : '被动技能 · 无需装槽',
      263,
      178,
      11,
      dim,
    );
  if (v.pending) p.button(A.cancel, '撤销', false);
  const msg = s.locked
    ? '尚未解锁'
    : s.rank >= s.maxRank
      ? '已满级'
      : v.pending
        ? '确认升级  −1 点'
        : '升级  ·  剩余 ' + v.skillPoints + ' 点';
  p.button(v.pending ? A.confirm : A.action, msg, !!s.canUpgrade);
}

function role(c: CanvasRenderingContext2D, a: Assets, p: Paint, v: InventoryView) {
  const h = v.hero;
  if (!h) return;
  p.box([12, 50, 196, 208], false, '#112540');
  for (let i = 0; i < 8; i++) p.fill(19, 60 + i * 24, 182, 1, '#1d3855');
  for (let i = 0; i < 22; i++)
    p.fill(22 + ((i * 67) % 176), 63 + ((i * 29) % 153), i % 3 ? 1 : 2, 2, i % 2 ? gold : cyan);
  if (a.cast) drawCastPortrait(c, a.cast, h.actor, 23, 57, 174);
  else
    drawActor(
      c,
      h.actor,
      110,
      218,
      { sheets: a.actors, dir: 'down', time: 0, phase: 0, stride: 0, moving: false },
      4,
    );
  p.fill(13, 233, 194, 24, '#1d314b');
  p.label(h.outfitName ?? '旅者', 110, 238, 12, gold, 'center');
  p.label('旅者  Lv.' + h.level, 219, 53, 14, gold);
  p.label('经验 ' + h.exp + ' / ' + h.expNext, 461, 56, 11, dim, 'right');
  const bar = (y: number, title: string, value: number, max: number, color: string) => {
    p.label(title, 219, y, 11, white);
    p.fill(250, y + 3, 129, 8, '#273a50');
    p.fill(250, y + 3, Math.round((129 * value) / max), 8, color);
    p.label(value + ' / ' + max, 461, y, 11, white, 'right');
  };
  bar(80, '生命', h.hp, h.maxHp, '#fa8182');
  bar(101, '魔力', h.mp, h.maxMp, cyan);
  p.label('攻击 ' + h.swordDmg + '     火球 ' + h.fireDmg + '     击杀 ' + h.kills, 219, 123, 11, white);
  p.label('可用技能点  ×' + h.skillPoints, 219, 145, 11, cyan);
  (['power', 'guard'] as const).forEach((key, i) => {
    const rank = v[key] ?? 0;
    const title = (v.pending === key ? '确认' : v.touch ? '' : i ? 'D ' : 'A ') + (i ? '防御' : '攻击');
    p.button(
      A.attribute(i),
      title + '  ' + (rank >= 3 ? '已满' : rank + ' → ' + (rank + 1)),
      rank < 3 && h.skillPoints > 0,
    );
  });
  if (v.pending) p.button(A.cancel, '撤销', false);
  else {
    const gear = kitBonus(v.kit?.bag);
    p.label('总防御 '+((v.guard??0)+gear.guard)+' · 最低受伤 1 · 衣裤回蓝 +'+gear.mana+'/秒', 219, 226, 10, dim);
    p.label(relicLabel(v.relicSet, true), 219, 244, 11, v.relicSet?.bonus ? gold : cyan);
  }
}

export function drawInventoryPanel(c: CanvasRenderingContext2D, a: Assets, v: InventoryView, _time: number) {
  const p = painter(c, a);
  p.fill(0, 0, 480, 270, 'rgba(5,10,21,.85)');
  p.fill(6, 4, 468, 262, '#ad8855');
  p.fill(7, 5, 466, 260, navy);
  p.fill(10, 7, 460, 39, '#17283f');
  p.fill(10, 46, 460, 1, '#625441');
  ['背包', '技能', '装备', '角色'].forEach((s, i) => {
    const r = A.tab(i),
      x = r[0],
      on = i === v.tab;
    if (on) {
      p.fill(...r, '#3b3440');
      p.fill(x, 43, 64, 3, gold);
    }
    p.icon([15, 2, 4, 14][i], x + 7, 18, 1);
    p.label(s, x + 27, 19, 12, on ? gold : dim);
  });
  p.icon(3, 278, 18, 1);
  p.label(String(v.weaponBudget?.coin ?? 0), 298, 20, 11, gold);
  p.icon(1, 345, 18, 1);
  p.label(String(v.hero?.ink ?? 0), 365, 20, 11, cyan);
  p.label(v.touch ? '× 关闭' : '× Esc', 437, 19, 12, white, 'center');
  if (v.tab !== 3 && v.tab !== 2) p.box([248, 50, 221, 211], false, '#122139');
  if (v.tab === 0) drawBag(p, v);
  if (v.tab === 1) skills(p, v);
  if (v.tab === 2) {
    drawArmory(c,a,p,v);
    drawEquipment(equipmentPaint(p),v);
  }
  if (v.tab === 3) role(c, a, p, v);
  if (v.skillMsg && !v.pending) {
    p.box([248, 50, 221, 53], false, '#18354b');
    p.lines(v.skillMsg, 61, 2, 11, cyan);
  }
}
