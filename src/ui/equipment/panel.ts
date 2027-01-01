import { journal as j, slot } from '../inventory/journal';
import { socket } from './frame';
import { drawKit, qualityColors } from './kit';
import {
  canEquipShield, fitsSkillWeapon, ACTIVE_SKILL_BY_ID, isActiveSkillId, HUNT_PERK, huntQuality, isHuntWeapon, defense, kitBonus, forgeQuality, type ForgeTraits,
  HUNT_START, HUNT_CAPACITY, COPY_CAPACITY, COPY_START, SPEAR_CAPACITY, SPEAR_SALVAGE,
} from '../../data';
import { relicLabel } from './summary';
import { teal, muted, accent, shade, ink, type Paint } from '../inventory/paint';
import { INV_UI as A, weaponPage, type InventoryView, type GearCard } from '../inventory/view';


function tint(traits: ForgeTraits) {
  return qualityColors[forgeQuality(traits)];
}

function bonuses(t: ForgeTraits) {
  return [t.attack && '攻击+' + t.attack, t.haste && '攻速+' + (t.haste / 100).toFixed(2),
    t.critical && '暴击+' + t.critical + '%'].filter(Boolean).join('  ') || '普通 · 无额外词条';
}

function compare(p: Paint, v: InventoryView, g: GearCard, bag: boolean) {
  const old = v.current;
  const same = g === old;
  const purchase = bag || same ? null : v.weaponBudget?.purchase;
  const title = g.honor?.title;
  const paused = (v.skillSlots??[]).filter(isActiveSkillId).filter(id=>!fitsSkillWeapon(id,g.family));
  const warning=paused.length?'停用 '+paused.map(id=>ACTIVE_SKILL_BY_ID[id].short).join('、'):!same && v.offhand && !canEquipShield(g.id) ? '换装将卸盾' : '';
  p.heading(
    g.icon,
    (title ? title.name + '·' : '') + g.name + (g.serial ? ' #' + g.serial : ''),
    (g.hunt ? huntQuality(g.hunt)+' · 猎装' : g.traits ? forgeQuality(g.traits) + ' · 近战' : g.family==='bow'?'远程直射':g.family==='fist'?'连段挑飞':g.family==='staff'?'长棍横扫':g.family === 'spear' ? '长枪' : '近战武器') +
      '  ·  ' +
      (warning || (same ? (v.offhand?'剑盾 · 木盾':canEquipShield(g.id)?'单手 · 空副手':'双手占用') : g.owned ? '已持有' : g.price + ' 铜币')),
  );
  if (!bag && !same && g.serial && v.removal === g.serial) {
    p.label('分解获得凝胶 ×' + SPEAR_SALVAGE.gel, 263, 111, 12, j.loss);
    const plans = (['A','B'] as const).filter(key => v.kit?.loadouts?.[key]?.serial === g.serial);
    p.label('永久失去武器、强化' + (title ? '及专名「' + title.name + '」' : '与词条'), 263, 125, 10, j.loss);
    p.label(plans.length ? '同时移除配装 ' + plans.join(' / ') : '强化材料不返还',263,138,10,muted);
    p.button(A.discard, '确认分解 #' + g.serial);
    p.button(A.action, '取消');
    return;
  }
  const baseline=(old?.name ?? '空手') + (old?.serial ? ' #' + old.serial : '');
  p.label(same ? '当前属性' : '对比  ' + baseline, 257, 105, baseline.length>10?9:11, teal);
  const row = (i: number, title: string, before: number, after: number, unit = '') => {
    const y = 128 + i * 18;
    if(i%2===0)p.fill(255,y-1,136,17,j.wash);
    p.label(title, 263, y, 11, muted);
    const format=(value:number)=>unit==='×'?value.toFixed(2):value+unit;
    p.label(format(before), same ? 386 : 329, y, 12, ink, 'right');
    if (!same) {
      p.label('→', 334, y, 10, muted);
      const dir = after > before ? ' ↑' : after < before ? ' ↓' : '';
      p.label(
        format(after) + dir,
        388,
        y,
        12,
        dir ? (after > before ? j.gain : j.loss) : ink,
        'right',
      );
    }
  };
  row(0, '攻击', old?.damage ?? 0, g.damage);
  row(1, '攻速×', old?.speed ?? 0, g.speed, '×');
  row(2, '暴击', Math.round((old?.crit ?? 0) * 100), Math.round(g.crit * 100), '%');
  if (purchase)
    p.lines(
      purchase.error || '可购 · 余' + purchase.remainingCoins + '金',
      185,
      2,
      10,
      purchase.error ? j.loss : teal,
    );
  else if (g.hunt) {
    const {attack,haste,critical,finisher}=g.hunt;
    const quality=huntQuality(g.hunt);
    const stats=[attack && '攻+'+attack, haste && '速+'+haste+'%', critical && '暴+'+critical+'%', finisher && '三击+'+finisher+'%'];
    p.label(stats.filter(Boolean).join('  ') || '普通 · 无额外词条',263,181,10,qualityColors[quality]);
    p.label(quality==='传奇' && isHuntWeapon(g.id) ? HUNT_PERK[g.id] : g.stroke ? '屏障 · '+g.stroke.hint : '第三击加成仅作用于普攻连段',263,196,10,muted);
  }
  else if (g.traits) {
    p.label(bonuses(g.traits), 263, 181, 10, tint(g.traits));
    p.label(forgeQuality(g.traits)==='传奇' ? (g.stroke?'星连 · 第二击追伤 +3':'破锋 · 第三击追伤 +4') : g.stroke ? g.stroke.name + ' · ' + g.stroke.hint : '重刃 · 第三击强力击退', 263, 196, 10, muted);
  }
  else if (g.family === 'spear' && g.reach && g.reach > 1)
    p.lines('射程 +' + Math.round((g.reach - 1) * 100) + '% · 屏障前两刺 +18 像素', 182, 2, 10, teal);
  else if (g.stroke) p.lines('改写屏障 · ' + g.stroke.name + '  ' + g.stroke.hint, 182, 2, 10, teal);
  else p.lines(g.desc.replace('裂痕短剑 · ', '').replace('长枪 · ', ''), 182, 2, 10);
  if (!bag && g.serial && g.serial !== SPEAR_CAPACITY + 1 && !v.sheathed)
    p.button(A.lock, g.locked ? '解锁' : '锁定');
  if (same) {
    if(!bag && v.skillSel===5 && canEquipShield(g.id)) {
      p.button(A.removeMain,'卸剑');
      p.button(A.shield,v.offhand?'卸盾':'装盾');
      if(g.serial)p.button(A.maintain,'养成');
      else if(!v.touch)p.label('F 切换木盾',364,230,11,teal);
      return;
    }
    if(!bag&&g.serial)p.button(A.equip,'养成');
    else p.button(bag ? A.action : A.equip, '已装备', false);
    if (!bag) p.button(A.cancel, '卸下');
  } else if (v.sheathed) p.button(A.action, '先重新装备当前武器');
  else if (!bag && g.serial && g.serial !== SPEAR_CAPACITY + 1) {
    p.button(A.cancel, g.locked ? '已锁定' : '分解', !g.locked);
    p.button(A.equip, '装备此武器');
  }
  else if (!g.owned && !purchase) p.button(A.action, '前往铁匠铺', false);
  else p.button(A.action, g.owned ? '装备此武器' : '购买并装备  ·  ' + g.price + ' 铜币', !purchase?.error);
}

// Count the selected instance's pool, including the equipped item exactly once.
// A spare boss slot can remain filled after an ordinary item was dismantled.
function drawCapacity(p: Paint, v: InventoryView, active?: GearCard) {
  const serial = active?.serial;
  const hunt = serial !== undefined && serial >= HUNT_START;
  const copy = serial !== undefined && serial >= COPY_START && !hunt;
  const fang = serial === SPEAR_CAPACITY + 1;
  if (!v.touch) p.label(hunt || fang ? 'D 换目标 · W/S 选栏' : 'D 换目标 · W/S 选栏 · Enter 确认', 13, 92, 10, accent);
  if (!serial) return;
  const numbers = new Set([v.current, ...(v.choices ?? [])].map(item => item?.serial));
  const [name, first, capacity] = hunt ? ['猎装', HUNT_START, HUNT_CAPACITY] as const
    : copy ? ['再铸', COPY_START, COPY_CAPACITY] as const : ['长枪', 1, SPEAR_CAPACITY] as const;
  const used = [...numbers].filter(n => n !== undefined && n >= first && n < first + capacity).length;
  const extra = hunt ? ' · 首领位 ' + Number(numbers.has(HUNT_START + HUNT_CAPACITY)) + '/1'
    : fang ? ' · 狼牙专位' : '';
  p.label(name + ' ' + used + '/' + capacity + extra, 239, 92, 10, used === capacity ? accent : muted, 'right');
}

export function drawEquipment(p: Paint, v: InventoryView) {
  const index = v.skillSel;
  const choices = v.choices ?? [];
  v.equips.forEach((item, i) => {
    const r = A.gear(i),
      [x,y] = r;
    const workshop=(index===1||index===2)&&v.kit?.selected===7;
    const active=workshop?i===0:index === (i || 5) || (!i && index===0);
    if(active){
      p.fill(x,y,44,40,j.wash);
      p.fill(x+6,y+38,32,2,j.accent);
    }
    const size = i === 1 || i === 2 ? 22 : 30;
    p.icon(item.icon, x + 22 - size / 2, y + 19 - size / 2, size / 16, i ? item.name : v.current?.name,i?undefined:v.current?.id);
    if (item.equipped) p.label('✓', x + 2, y + 2, 10, teal);
  });
  if((index===1||index===2)&&v.kit)return drawKit(p,v.kit,v);
  const g = index === 5 ? v.current : index === 0 ? choices[v.choice ?? 0] : undefined;
  drawCapacity(p,v,g);
  const { start, size, next } = weaponPage(choices.length, v.choice ?? 0);
  if (choices.length > 10) p.button(A.option(9), next ? '下页' : '上页');
  choices.slice(start, start + size).forEach((g, i) => {
    const r = A.option(i),
      [x, y] = r;
    const color=g.hunt ? qualityColors[huntQuality(g.hunt)] : g.traits ? tint(g.traits) : g.owned ? teal : accent;
    socket(p,r,index===0 && start+i===v.choice,color);
    p.icon(g.icon, x + 6, y + 7, 2, g.name,g.id);
    if (g.honor?.title) {
      p.fill(x+4,y+28,36,12,shade);
      p.label(g.honor.title.name,x+22,y+28,10,g.honor.title.color,'center');
    }
    if (g.locked) {
      p.fill(x+2,y+3,12,12,shade);
      p.label('锁',x+3,y+3,10,accent);
    }
    if (g.serial) {
      const w=g.serial>=10?15:10;
      p.fill(x+42-w,y+3,w,12,shade);
      p.label(String(g.serial),x+41,y+3,9,ink,'right');
    }
    if (!g.owned) {
      p.icon(3, x + 7, y + 40, .8);
      p.label(String(g.price), x + 22, y + 40, 10, accent);
    } else {
      p.label(String(g.damage), x + 22, y + 40, 11, color, 'center');
    }
  });
  p.label(
    '防御 ' + ( defense((v.guard ?? 0)+(v.growth?.guard??0), kitBonus(v.kit?.bag).guard) ) + '    ' + relicLabel(v.relicSet),
    14,
    243,
    11,
    muted,
  );
  if (g) {
    if (g.honor && !v.removal) {
      const { title, rank, hint, source } = g.honor;
      const detail = title ? '「' + title.name + '」· ' + hint : hint;
      const origin = source === '首领' || source === '精英' ? source + '掉落' : source;
      const note = origin + ' · 强化+' + rank + '   ' + detail;
      p.label(note, 13, 227, note.length > 27 ? 9 : 10, title?.color ?? accent);
    }
    return compare(p, v, g, false);
  }
  const item = v.equips[index === 5 ? 0 : index];
  if (!item) return;
  p.heading(item.icon, item.name, item.slot);
  p.lines(item.desc, 119, 4);
  if (v.sheathed && (index === 5 || index === 0)) p.button(A.action, '重新装备');
  else p.button(A.action, item.equipped ? '已装备' : '尚未获得', false);
}

export function drawBag(p: Paint, v: InventoryView) {
  const grid = v.grid ?? [],
    cursor = v.cursor ?? 0,
    start = Math.floor(cursor / 15) * 15;
  ['全部', '装备', '消耗', '材料', '任务'].forEach((s, i) => {
    const r = A.filter(i),
      on = i === (v.filter ?? 0);
    if (on) {
      p.fill(...r, j.wash);
      p.fill(r[0], 83, r[2], 3, teal);
    }
    p.label(s, r[0] + 22, 60, 11, on ? teal : muted, 'center');
  });
  for (let i = 0; i < 15; i++) {
    const r = A.cell(i),
      [x, y] = r,
      item = grid[start + i];
    slot(p,r,!!item && cursor === start+i,item?.equipped?j.worn:item?j.paper:j.shade);
    if (!item) continue;
    p.icon(item.icon, x + 6, y + 6, 2, item.name,item.gear?.id);
    if (item.equipped) {
      p.fill(x + 2, y + 2, 13, 13, j.teal);
      p.label('✓', x + 8, y + 2, 11, j.header, 'center');
    }
    if (item.gear?.honor?.title) {
      p.fill(x+3,y+30,38,12,shade);
      p.label(item.gear.honor.title.name,x+22,y+30,10,item.gear.honor.title.color,'center');
    } else if (item.gear?.hunt) {
      const q=huntQuality(item.gear.hunt);
      p.fill(x+3,y+30,38,12,shade);
      p.label(q,x+22,y+30,10,qualityColors[q],'center');
    } else if (item.gear?.traits) {
      p.fill(x + 3, y + 30, 38, 12, shade);
      p.label(forgeQuality(item.gear.traits), x + 22, y + 30, 10, tint(item.gear.traits), 'center');
    } else if (item.gear?.name.includes('·')) {
      p.fill(x + 3, y + 30, 38, 12, shade);
      p.label(item.gear.name.split('·')[0], x + 22, y + 30, 10, teal, 'center');
    }
    if (item.count > 1) {
      const w = String(item.count).length * 7 + 4;
      p.fill(x + 42 - w, y + 29, w, 13, j.header);
      p.label(String(item.count), x + 40, y + 29, 11, ink, 'right');
    }
  }
  p.label(
    '共 ' +
      grid.length +
      ' 项' +
      (grid.length > 15 ? '   ' + (start / 15 + 1) + ' / ' + Math.ceil(grid.length / 15) : ''),
    15,
    237,
    11,
    muted,
  );
  if (grid.length > 15) {
    p.button(A.page(0), '‹', start > 0);
    p.button(A.page(1), '›', start + 15 < grid.length);
  } else if (!v.touch) p.label('A/D 选择 · Enter 确认', 238, 238, 10, muted, 'right');
  const item = grid[cursor];
  if (!item) {
    p.icon(15, 295, 98, 3);
    p.label('这个分类还没有物品', 358, 167, 12, muted, 'center');
    return;
  }
  if (item.gear) return compare(p, v, item.gear, true);
  p.heading(
    item.icon,
    item.name,
    ['', '装备', '消耗品', '材料', '任务'][item.category] + '  ·  持有 ' + item.count,
  );
  if (item.action === 'potion' && v.hero) {
    const h = v.hero;
    p.label('生命恢复', 263, 111, 11, muted);
    p.label(h.hp + ' → ' + Math.min(h.maxHp, h.hp + 40) + ' / ' + h.maxHp, 263, 137, 16, j.gain);
    p.lines('每瓶最多恢复 40 点生命', 174);
    p.button(A.action, h.hp >= h.maxHp ? '生命已满' : '使用 1 瓶', h.hp < h.maxHp);
  } else {
    p.lines(item.action === 'read' ? '第 0 笔的线索，阅读后保留。' : item.desc, 106, 6);
    if(item.action==='shieldUnavailable')return p.button(A.action,'请先装备单手剑',false);
    if(item.action==='toggleShield')return p.button(A.action,item.equipped?'卸下木盾':'装备木盾');
    const action =
      item.action === 'read'
        ? '阅读卷轴'
        : item.action === 'outfit'
          ? '换穿'
          : item.action === 'toggleWeapon'
            ? '重新装备'
            : '';
    p.button(
      A.action,
      action || (item.equipped ? '已装备' : item.category === 3 ? '材料 · 不可直接使用' : '任务凭证'),
      !!action,
    );
  }
}
