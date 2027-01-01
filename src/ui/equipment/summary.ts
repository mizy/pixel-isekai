import { clothingName, defense, kitBonus, type Kit, CONTROL_ICONS, OUTFIT_BY_ID, type WeaponFamily } from '../../data';
import type { InventoryView } from '../inventory/view';

type Weapon = Readonly<{ id?: import('../../data').WeaponId; name: string; atkBonus: number; speed: number; crit: number; desc?:string; family?: WeaponFamily }>;

export type EquipmentFacts = Readonly<{
  outfit: keyof typeof OUTFIT_BY_ID;
  hasOutfit: boolean;
  weapon: (Weapon & Readonly<{ icon: number }>) | null;
  nextWeapon: Weapon & Readonly<{ price: number }>;
  nextOwned: boolean;
  nextSwordDamage: number;
  equipment: Readonly<{ kit?:Kit; offhand?:import('../../data').Offhand; sword: boolean; sheathed?: boolean; amulet: boolean; boots: boolean }>;
  mpRegenRate: number;
  side: string;
  kills: number;
  guard?: number;
  growth?: InventoryView['growth'];
  relicSet?: InventoryView['relicSet'];
  swordDamage: number;
}>;

export function relicLabel(set: InventoryView['relicSet'], detailed = false) {
  if (set?.bonus) return '残墨 2/2 · 普攻 +' + set.bonus + (detailed ? '（技能、法术除外）' : '');
  if (set?.blade) return '残墨 1/2 · 缺临摹残页';
  if (set?.brush) return '残墨 1/2 · 缺残墨之刃';
  return detailed ? '残墨 0/2 · 残墨之刃、临摹残页' : '残墨 0/2 · 未激活';
}

export function equipmentSummary(facts: EquipmentFacts, level: number): Pick<InventoryView, 'equips' | 'stats'> {
  const kit=facts.equipment.kit;
  function clothing(top:boolean){
    const slot=top?'衣服':'裤子';
    const item=kit?.items.find(i=>i.slot===(top?kit.armor:kit.ring));
    return {slot, name:item?clothingName(item.style):slot, icon:top?12:14,
      desc:item?slot+' · 强化 +'+item.rank+' · 在装备页查看和更换':'尚未穿戴',equipped:!!item};
  }
  const weapon = facts.weapon;
  const next = facts.nextWeapon;
  return {
    equips: [
      {
        slot: '武器',
        name: weapon
          ? `${weapon.name}  →  ${next.name} · ${facts.nextOwned ? '切换' : next.price + ' 金购入'}`
          : facts.equipment.sheathed ? '武器已卸下' : '未持武器',
        icon: weapon?.icon ?? CONTROL_ICONS.attack,
        desc: weapon
          ? `基础伤害 ${facts.swordDamage}→${facts.nextSwordDamage} · 攻速 ×${weapon.speed}→×${next.speed} · 暴击 ${Math.round(weapon.crit * 100)}→${Math.round(next.crit * 100)}%`
          : facts.equipment.sheathed ? '点击重新装备' : '未购置 · 铁匠铺格伦 12 铜币（买后才能按 J）',
        equipped: !!weapon,
      },
      clothing(true),
      clothing(false),
      {
        slot: '饰品',
        name: '星辉护符',
        icon: 13,
        desc: facts.equipment.amulet
          ? `魔力自然恢复 +0.4/秒（合计 ${facts.mpRegenRate.toFixed(1)}/秒）`
          : facts.side === 'lit'
            ? '渡灯已点亮 · 此路未获护符'
            : '池岸支线 · 安放刻名碑',
        equipped: facts.equipment.amulet,
      },
      {
        slot: '靴子',
        name: '旅人靴',
        icon: 11,
        desc: facts.equipment.boots
          ? '移动与疾行速度 +10%'
          : facts.side === 'engraved'
            ? '石碑已刻名 · 此路未获旅人靴'
            : '池岸支线 · 安放引路灯',
        equipped: facts.equipment.boots,
      },
    ],
    stats: [
      { label: '觉醒度', value: `Lv.${level}` },
      { label: `${weapon?.family === 'spear' ? '枪攻' : weapon?.family==='bow'?'弓攻':weapon?.family==='fist'?'拳攻':weapon?.family==='staff'?'棍攻':'剑攻'} · 武器 +${weapon?.atkBonus ?? 0}`, value: weapon ? String(facts.swordDamage) : '未持剑' },
      { label: '武器 · R', value: weapon ? '卸下' : facts.equipment.sheathed ? '装备' : '未获得' },
      { label: '防御 / 遗物追伤', value: `${defense((facts.guard ?? 0)+(facts.growth?.guard??0), kitBonus(facts.equipment.kit).guard)} / +${facts.relicSet?.bonus ?? 0}` },
    ],
  };
}
