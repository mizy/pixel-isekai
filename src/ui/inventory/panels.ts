import { drawTraveler, portrait } from '../equipment/frame';
import { kitBonus, SKILL_SLOT_LABELS } from '../../data';
import { relicLabel } from '../equipment/summary';
import { backdrop, journal as j, tile } from './journal';
import type { Assets } from '../../assets';

import { drawBag, drawEquipment } from '../equipment/panel';
import { teal, muted, accent, painter, ink, type Paint } from './paint';
import { INV_UI as A, type InventoryView } from './view';
export { INV_UI } from './view';
export type { InventoryView, InventorySkillRow } from './view';

function skills(p: Paint, v: InventoryView) {
  v.skills.forEach((s, i) => {
    const r = A.skill(i),
      [x, y] = r;
    p.box(r, v.skillSel === i, s.locked ? j.shade : j.paper);
    p.icon(s.icon, x + 26, y + 1, 1.3, s.name);
    p.label(s.name, x + 37, y + 24, 10, s.locked ? muted : ink, 'center');
    const slot = s.equippedSlot ?? -1;
    const key = s.id === 'rewrite' ? (v.touch ? '画笔' : 'F') : SKILL_SLOT_LABELS[slot];
    p.label(
      s.locked ? '未解锁' : (key ? key + ' · ' : '') + 'Lv.' + s.rank,
      x + 37,
      y + 36,
      10,
      s.locked ? muted : teal,
      'center',
    );
  });
  const s = v.skills[v.skillSel];
  if (!s) return;
  p.heading(s.icon, s.name + '  Lv.' + s.rank, s.cost);
  p.lines(s.desc, 106, 3, 10, ink);
  if (!s.locked && s.rank < s.maxRank) p.label('升级  ' + v.preview, 263, 148, 10, accent);
  if (s.kind === 'active' && s.id !== 'rewrite' && !s.locked) {
    SKILL_SLOT_LABELS.forEach((key, i) => {
      const r = A.slot(i),
        x = r[0] + 33;
      const equipped = v.skills.find((row) => row.id && row.id === v.skillSlots?.[i]);
      p.box(r, s.equippedSlot === i);
      p.label('槽 ' + key, x, 169, 10, teal, 'center');
      p.label(equipped?.name ?? '空', x, 184, 10, ink, 'center');
    });
  } else
    p.label(
      s.locked ? '解锁后可用' : s.id === 'rewrite' ? '画笔独立使用 · 无需装槽' : s.kind === 'basic' ? '基础攻击 · 无需装槽' : '被动技能 · 无需装槽',
      263,
      178,
      11,
      muted,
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

  portrait(c,a,p,h.actor,104,143,150);
  tile(p,[36,230,136,23],j.header);
  p.label(h.outfitName ?? '旅者',104,234,12,j.foil,'center');
  p.label('旅者  Lv.' + h.level, 219, 53, 14, accent);
  p.label('经验 ' + h.exp + ' / ' + h.expNext, 461, 56, 11, muted, 'right');
  const bar = (y: number, title: string, value: number, max: number, color: string) => {
    p.label(title, 219, y, 11, ink);
    p.fill(250, y + 3, 129, 8, j.shade);
    p.fill(250, y + 3, Math.round((129 * value) / max), 8, color);
    p.label(value + ' / ' + max, 461, y, 11, ink, 'right');
  };
  bar(80, '生命', h.hp, h.maxHp, j.loss);
  bar(101, '魔力', h.mp, h.maxMp, teal);
  p.label('攻击 ' + h.swordDmg + '     火球 ' + h.fireDmg + '     击杀 ' + h.kills, 219, 123, 11, ink);
  p.label('可用技能点  ×' + h.skillPoints, 219, 145, 11, teal);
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
    p.label('总防御 '+((v.guard??0)+gear.guard)+' · 最低受伤 1 · 衣裤回蓝 +'+gear.mana+'/秒', 219, 226, 10, muted);
    p.label(relicLabel(v.relicSet, true), 219, 244, 11, v.relicSet?.bonus ? accent : teal);
  }
}

export function drawInventoryPanel(c: CanvasRenderingContext2D, a: Assets, v: InventoryView, _time: number) {
  const compact = v.tab===0 || (v.tab===2 && v.skillSel!==1 && v.skillSel!==2);
  const p = painter(c, a, compact && !v.removal);
  const transform = v.touch ? c.getTransform?.() : undefined;
  const margin = transform?.a ? Math.max(0,Math.ceil(transform.e/transform.a)) : 0;
  backdrop(p,margin);
  if(v.tab!==3)p.fill(248,49,222+margin,211,'#06101199');
  if(compact && !v.removal)drawTraveler(c,a,v,_time,margin);
  ['包裹', '技能', '装备', '角色'].forEach((s, i) => {
    const [x,y,w,h] = A.tab(i), on = i === v.tab;
    if(on){
      p.fill(x+5,y+h-3,w-10,2,j.foil);
      p.fill(x+w/2-2,y+h-5,4,4,j.foil);
    }
    p.icon([15, 2, 4, 14][i], x + 7, 18, 1);
    p.label(s, x + 28, 19, 12, on ? j.foil : muted);
  });
  p.icon(3, 278, 18, 1);
  p.label(String(v.weaponBudget?.coin ?? 0), 298, 20, 11, j.foil);
  p.icon(1, 345, 18, 1);
  p.label(String(v.hero?.ink ?? 0), 365, 20, 11, j.pale);
  p.fill(406,12,1,26,'#ffffff44');
  const [x, y, w, h] = A.close;
  p.label('×', x + w / 2, y + (h - 22) / 2, 22, j.ink, 'center');
  if (v.tab === 0) drawBag(p, v);
  if (v.tab === 1) skills(p, v);
  if (v.tab === 2) {
    drawEquipment(p,v);
  }
  if (v.tab === 3) role(c, a, p, v);
  if (v.skillMsg && !v.pending) {
    p.box([248, 50, 221, 53], false, j.header);
    p.lines(v.skillMsg, 61, 2, 11, teal);
  }
}
