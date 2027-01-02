import { drawTraveler, portrait } from '../equipment/frame';
import { BRUSH_TONES, BRUSH_SKILLS, brushAvailable, brushTiming, kitBonus, SKILL_SLOT_LABELS } from '../../data';
import { relicLabel } from '../equipment/summary';
import { backdrop, journal as j, tile } from './journal';
import type { Assets } from '../../assets';

import { drawBag, drawEquipment } from '../equipment/panel';
import { teal, muted, accent, painter, ink, type Paint } from './paint';
import { INV_UI as A, type InventoryView } from './view';
export { INV_UI } from './view';
export type { InventoryView, InventorySkillRow } from './view';

function skills(p: Paint, v: InventoryView) {
  const page=Math.floor(v.skillSel/9);
  p.button(A.skillPage,'下一页 · '+(page+1)+' / '+Math.ceil(v.skills.length/9));
  v.skills.forEach((s, i) => {
    if(Math.floor(i/9)!==page)return;
    const r = A.skill(i%9),
      [x, y] = r;
    p.box(r, v.skillSel === i, s.locked ? j.shade : j.paper);
    p.icon(s.icon, x + 26, y + 1, 1.3, s.name);
    p.label(s.name, x + 37, y + 24, 10, s.locked ? muted : ink, 'center');
    const slot = s.equippedSlot ?? -1;
    const key = SKILL_SLOT_LABELS[slot];
    p.label(
      s.locked ? (slot>=0?'槽'+(slot+1)+' · 停用':'未解锁') : (key ? key + ' · ' : '') + 'Lv.' + s.rank,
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
  if ((!s.locked || s.canUpgrade) && s.rank < s.maxRank) p.label('升级  ' + v.preview, 263, 148, 10, accent);
  if (s.kind === 'active' && !s.locked) {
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
      s.locked ? ((s.equippedSlot??-1)>=0?'保留槽位 · 满足条件自动恢复':'解锁后可用') : s.kind === 'basic' ? '基础攻击 · 无需装槽' : '被动技能 · 无需装槽',
      263,
      178,
      11,
      muted,
    );
  if (v.pending) p.button(A.cancel, '撤销', false);
  const msg = s.locked && !s.canUpgrade
    ? (s.equippedSlot??-1)>=0 ? '当前停用' : '尚未解锁'
    : s.rank >= s.maxRank
      ? '已满级'
      : v.pending
        ? '确认升级  −1 点'
        : '升级  ·  剩余 ' + v.skillPoints + ' 点';
  p.button(v.pending ? A.confirm : A.action, msg, !!s.canUpgrade);
}

function brushPage(p:Paint,v:InventoryView){
  const brush=v.brush;
  if(!brush)return;
  const current=v.kit?.tone??'neutral';
  p.fill(14,52,186,201,j.shade);
  p.icon(17,75,64,4);
  p.label('童年画笔',107,136,16,j.foil,'center');
  p.label(brush.learned?'像素改写 · '+BRUSH_TONES[current].name:'尚未学会改写',107,162,12,teal,'center');
  p.label(brush.mp+' MP   ·   冷却 '+brush.cooldown+' 秒',107,181,11,muted,'center');
  p.label('屏障抵挡一次伤害',107,208,11,ink,'center');
  p.label('定身附近的普通敌人',107,225,11,ink,'center');
  p.label('画笔技能',218,53,12,j.foil);
  p.label('角色 Lv.'+(v.hero?.level??1),460,54,11,muted,'right');
  BRUSH_SKILLS.forEach((id,i)=>{
    const r=A.brush(i), [x,y]=r,def=BRUSH_TONES[id];
    const open=brushAvailable(v.hero?.level??1,id);
    const active=brush.learned&&current===id;
    const t=brushTiming(0,id);
    p.box(r,active,open?j.paper:j.shade);
    p.label((v.touch?'':(i+1)+' ')+def.name,x+12,y+6,13,active?j.foil:ink);
    p.label(active?'已装备':!open?'Lv.'+def.level+' 解锁':brush.learned?'装备':'待学习',x+235,y+8,11,open&&brush.learned?teal:muted,'right');
    p.label('屏障 '+t.barrier.toFixed(1)+' 秒    定身 '+t.stun.toFixed(1)+' 秒',x+12,y+26,11,open?ink:muted);
  });
  p.label(v.skillMsg || (!brush.learned?'去西北遗迹找艾拉学习改写':brush.stroke || '脱战可换 · 画笔技能共享冷却'),217,238,10,teal);
}

function role(c: CanvasRenderingContext2D, a: Assets, p: Paint, v: InventoryView) {
  const h = v.hero;
  if (!h) return;

  portrait(c,a,p,h.actor,104,122,126);
  tile(p,[20,190,168,63],j.header);
  const worn = v.equips.filter(e=>e.equipped && (e.slot==='衣服'||e.slot==='裤子')).map(e=>e.name);
  p.label(worn.join(' · ') || (h.outfitName ?? '旅者'),104,195,11,j.foil,'center');
  if(v.attributes) {
    const {strength,agility,intellect,vitality,luck}=v.attributes;
    p.label('力量 '+strength+'   敏捷 '+agility+'   智力 '+intellect,104,214,10,ink,'center');
    p.label('体质 '+vitality+'   幸运 '+luck,104,232,10,teal,'center');
  }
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
  const gear = kitBonus(v.kit?.bag);
  const { guard, speed, mana } = v.worn ?? {
    guard: (v.guard??0)+(v.growth?.guard??0)+gear.guard, speed: Math.round(gear.movement*100), mana: gear.mana,
  };
  p.label('防御 '+guard+'     移速 +'+speed+'%     回蓝 '+mana+'/秒',219,142,10,muted);
  if(v.growth) {
    const {share,weapon,spell,guard}=v.growth;
    const top=Math.max(...share);
    const habit=top>0.5?['武技','施法','防守'][share.indexOf(top)]:'均衡';
    p.label('近期 · '+habit,219,164,11,accent);
    p.label('自动成长',461,164,10,muted,'right');
    const colors=[j.foil,j.quality.稀有,j.gain];
    let left=0;
    for(const [i,bonus] of [weapon,spell,guard].entries()){
      const right=left+share[i];
      const x=Math.round(left*242),w=Math.round(right*242)-x;
      if(w)p.fill(219+x,181,w,5,colors[i]);
      p.label(['武技','施法','防守'][i]+' +'+bonus,219+i*85,192,11,colors[i]);
      left=right;
    }
  }
  const legacy=(v.power||v.guard)?'旧修行  攻+'+(v.power??0)+' 防+'+(v.guard??0):'技能页可强化招式';
  p.label(legacy, 219,219,10, muted);
  p.label('技能点 ×'+h.skillPoints,461,219,10,teal,'right');
  p.label(relicLabel(v.relicSet, true), 219, 241, 11, v.relicSet?.bonus ? accent : teal);

}

export function drawInventoryPanel(c: CanvasRenderingContext2D, a: Assets, v: InventoryView, _time: number) {
  const compact = v.tab===0 || (v.tab===2 && v.skillSel!==1 && v.skillSel!==2);
  const p = painter(c, a, compact && !v.removal);
  const transform = v.touch ? c.getTransform?.() : undefined;
  const margin = transform?.a ? Math.max(0,Math.ceil(transform.e/transform.a)) : 0;
  backdrop(p,margin);
  if(v.tab!==3 && v.tab!==4)p.fill(248,49,222+margin,211,'#06101199');
  if(compact && !v.removal)drawTraveler(c,a,v,_time,margin);
  ['包裹', '技能', '装备', '角色', '画笔'].forEach((s, i) => {
    const [x,y,w,h] = A.tab(i), on = i === v.tab;
    if(on){
      p.fill(x+5,y+h-3,w-10,2,j.foil);
      p.fill(x+w/2-2,y+h-5,4,4,j.foil);
    }
    p.icon([15, 2, 4, 14, 17][i], x + 5, 18, 1);
    p.label(s, x + 25, 19, 12, on ? j.foil : muted);
  });
  // Keep both counters on the tab centreline, including the six-digit inventory cap.
  const counter = (x:number, icon:number, amount:number, color:string) => {
    const text=String(amount);
    const size=text.length>5?9:text.length===5?10:11;
    p.icon(icon,x,18,1);
    p.label(text,x+17,Math.round(26-size/2),size,color);
  };
  counter(296,3,v.weaponBudget?.coin??0,j.foil);
  counter(350,1,v.hero?.ink??0,j.pale);
  p.fill(405,14,1,24,'#ffffff44');
  const [x, y, w, h] = A.close;
  p.label('×', x + w / 2, y + (h - 22) / 2 - 3, 22, j.ink, 'center');
  if (v.tab === 0) drawBag(p, v);
  if (v.tab === 1) skills(p, v);
  if (v.tab === 2) {
    drawEquipment(p,v);
  }
  if (v.tab === 3) role(c, a, p, v);
  if (v.tab === 4) return brushPage(p,v);
  if (v.skillMsg && !v.pending) {
    p.box([248, 50, 221, 53], false, j.header);
    p.lines(v.skillMsg, 61, 2, 11, teal);
  }
}
