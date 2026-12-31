import type { FighterPort } from './fighterPort';
import { present } from './battleFeedback';
import { sessionPort } from './ports';
import { COLOR, heavyPower, weaponStage, attackPower, spellPower } from '../../data';
import { COMBO_WINDOW } from './rules';

export const playerActionsPort = sessionPort(
  ['motion', 'actions', 'player', 'equipment', 'skills', 'inventory', 'audio', 'addToast', 'vitals',
    'items', 'burst', 'weaponDef', 'cooldowns', 'addFloater', 'faceLock'],
  [],
);

export function createPlayerActions(
  session: ReturnType<typeof playerActionsPort>,
) {
  function drinkPotion(): void {
    const p = session.player;
    if (session.items.potion <= 0) {
      session.addToast('行囊里没有回复药水了', COLOR.textDim);
      return;
    }
    if (p.hp >= p.maxHp) {
      session.addToast('生命已满，不需要喝药', COLOR.textDim);
      return;
    }
    if (!session.inventory.spend({ potion: 1 })) return;
    const before = Math.ceil(p.hp);
    session.vitals.heal(40);
    const restored = Math.ceil(p.hp) - before;
    session.addFloater(p.x, p.y - 34, `+${restored}`, COLOR.green);
    session.addToast(`饮下回复药水：生命 +${restored} · 剩余 ${session.items.potion} 瓶`, COLOR.green);
    session.burst(p.x, p.y - 14, '#ff9aa6', 8);
    session.audio.play('potion');
  }

  return { ...createWeaponActions(session), drinkPotion };
}

export function createWeaponActions(session: FighterPort<
    'actions' | 'audio' | 'cooldowns' | 'equipment' | 'faceLock' | 'motion'
    | 'player' | 'skills' | 'weaponDef'
  >) {
  /** 开始 3 段连击的当前段（第 3 段收招更重：长前摇/大范围/击退/踉跄） */
  function startSwing(): void {
    const p = session.player;
    const def = session.weaponDef();
    if (!def) return;
    const hold=session.actions.charging;
    const charged=hold&&heavyPower(hold.profile,hold.elapsed);
    const stage=hold&&charged?hold.profile.stage:Math.max(0,Math.min(2,p.comboNext));
    const base = weaponStage(def, stage);
    const hitAt=base.hitAt/def.speed;
    const duration=(base.dur+(charged ? .1 : 0))/def.speed;
    const comboWindow = COMBO_WINDOW + (stage === 2 ? 0.08 : 0);
    if (!session.motion.startSwing(stage, duration, hitAt, comboWindow, !!charged)) return;
    session.actions.beginSwing();
    session.cooldowns.start('attack', Math.max(0.16, duration * 0.9));
    session.faceLock();
    present(() => {
      if (session.audio.battle) session.audio.battle({kind:'swing',family:def.family,stage,windup:base.hitAt/def.speed});
      else session.audio.play(stage === 0 ? 'swing1' : stage === 1 ? 'swing2' : 'swing3');
    });
  }

  function swordDamage(def = session.weaponDef(), kit = session.equipment?.kit): number {
    if (!session.equipment.sword || !def) return 0;
    return attackPower(session.player.level, session.skills.slash, session.skills.power ?? 0, def.atkBonus, kit, session.player.growth);
  }

  function fireballDamage(kit = session.equipment?.kit): number {
    return spellPower(session.player.level, session.skills.fire, kit, session.player.growth);
  }

  return { startSwing, swordDamage, fireballDamage };
}
