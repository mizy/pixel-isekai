import { sessionPort } from './ports';
import { SKILL_MAX_RANK } from '../../progression';
import {
  ACTIVE_SKILL_BY_ID, patternMap, patterns,
  ACTIVE_SKILL_RANK_KEY,
  brushAvailable, WEAPON_BY_ID, BRUSH_TONES,COLOR, clothingBenefits, isReforgeAction, reforgeText, kitCost, armorStyle,
  SPEAR_SALVAGE, COPY_START,
  OUTFIT_BY_ID,
  SKILL_SLOT_LABELS,
  type ActiveSkillId,
  type WeaponDef,
} from '../../data';
import { skillUnlocked as isSkillUnlocked } from '../../progression';
import * as UI from '../../ui';
import { NEXT_CANVAS_LINE } from '../../data';
import { SKILL_KEYS, SkillKey, weaponChangeBlocked } from './rules';

export const inventoryMenuPort = sessionPort(
  ['vitals','activeMonsters','economy','rng','deferUntilStable', 'buildInventory','drinkPotion', 'cycleWeapon', 'cycleOutfit', 'player', 'equipment', 'flags', 'hasAdventurerOutfit', 'levels',
    'skills', 'skillPoints', 'gear', 'panelTab', 'focus', 'progression', 'skillSel', 'audio',
    'input', 'addToast', 'pressed', 'saveNow', 'items', 'inventory', 'assignSkillSlot', 'tryUpgradeSkill',
    'openScrollReader', 'openDialogue', 'skillUnlocked', 'setPanelMsg','submitTrade', 'transact', 'burst',
    'skillNames', 'pendingSkill', 'jump', 'dash'],
  ['weaponChoice', 'panelMsg', 'panelMsgT', 'mode'],
);

export function createInventoryMenu(
  session: ReturnType<typeof inventoryMenuPort>,
) {
  function saveEquipment() {
    const undo=session.vitals.equipHealth(session.player.level,session.hasAdventurerOutfit(),clothingBenefits(session.gear.read().equipment.kit).hp);
    if(session.saveNow())return true;
    undo?.();
    return false;
  }
  function updatePanel(dt: number): void {
    void dt;
    const click = session.input.takeClick();
    const intents = UI.inventoryIntents({
      tab: session.panelTab,
      index: session.skillSel,
      skills: SKILL_KEYS.length,
      hasScroll: session.items.scroll > 0,
      panel: click || (session.panelTab===2 && (session.pressed("enter")||session.pressed("space"))) || (session.panelTab === 0 && ['a','d','w','s','enter','space'].some(k=>session.pressed(k)))
        ? session.buildInventory() : undefined,
    }, { click, pressed: (key) => session.pressed(key) });
    if (!click && intents.length && session.gear.pendingRemoval() !== undefined &&
        intents.some(i => i.kind === 'weapon')) {
      session.gear.cancelRemoval();
      return;
    }
    for (const intent of intents) {
      if (intent.kind !== 'kitWork') session.gear.cancelWork();
      if (intent.kind !== 'removeConfirm') session.gear.cancelRemoval();
      if (intent.kind !== 'upgrade') {
        session.progression.cancel();
        session.panelMsg = null;
      }
      switch (intent.kind) {
        case 'kitSelect': session.gear.selectKit(intent.slot);break;
        case 'brushTone':
        case 'kitWork': {
          const {action,confirm}=intent.kind==='brushTone'?{action:'tone' as const,confirm:false}:intent;
          const gear=session.gear;
          if(confirm&&gear.pendingWork()!==action)break;
          gear.cancelWork();
          if(!confirm&&action!=='tone'&&action!=='wear'&&action!=='lock'){
            gear.previewWork(action);
            break;
          }
          const before=gear.read(), selected=gear.kitView(0).selected, section=session.skillSel;
          const tab=session.panelTab;
          const brushPage=tab===4 && action==='tone';
          if(action==='tone' ? !brushPage : tab!==2 || (section!==1&&section!==2))break;
          const settle=()=>{
            if(session.mode!=='panel'||session.panelTab!==tab||session.skillSel!==section||
              gear.read()!==before||gear.kitView(0).selected!==selected)return;
            if(weaponChangeBlocked(session))return session.setPanelMsg('请等连段结束再操作');
            if(action==='tone'||action==='saveA'||action==='saveB'||action==='useA'||action==='useB'){
              if(!brushPage && selected!==8)return;
              const key=action==='saveA'||action==='useA'?'A':'B';
              const saving=action==='saveA'||action==='saveB';
              const p=session.player;
              if(session.activeMonsters().some(m=>!m.dead&&Math.hypot(p.x-m.x,p.y-m.y)<Math.max(80,m.aggroR)))
                return session.setPanelMsg('脱离战斗后再操作');
              const prior=session.progression.read(),set=before.equipment.loadouts?.[key];
              if(action==='tone'){
                if(intent.kind!=='brushTone')return;
                if(!session.flags.rewriteUnlocked)return session.setPanelMsg('先向艾拉学习像素改写');
                if(!brushAvailable(p.level,intent.tone))return session.setPanelMsg('角色 Lv.'+BRUSH_TONES[intent.tone].level+' 解锁');
                if(intent.tone===(before.equipment.tone??'neutral'))return;
                if(!gear.setBrushTone(intent.tone))return;
              }else if(saving){
                if(!before.equipment.weapon || before.equipment.sheathed)return session.setPanelMsg('请先持有并装备武器');
                const access=skillAccess();
                const blocked=prior.skillSlots.find(id=>!isSkillUnlocked(ACTIVE_SKILL_RANK_KEY[id],access));
                if(blocked)return session.setPanelMsg(ACTIVE_SKILL_BY_ID[blocked].name+'不可用 · 请先调整技能');
                if(!gear.setLoadout(key,prior.skillSlots))return session.setPanelMsg('请先持有并装备武器');
              }else{
                if(!set)return session.setPanelMsg('配装 '+key+' 为空 · 请重新保存');
                if(!brushAvailable(p.level,set.tone)||(set.tone&&set.tone!=='neutral'&&!session.flags.rewriteUnlocked))
                  return session.setPanelMsg('画笔未解锁 · 配装未变');
                // Confirming the saved set draws its weapon. Check skills against that hand, before committing anything.
                const access={...skillAccess(),family:WEAPON_BY_ID[set.weapon].family,sword:before.ownedWeapons.includes(set.weapon)};
                const missing=set.skills.find(id=>!isSkillUnlocked(ACTIVE_SKILL_RANK_KEY[id],access));
                if(missing)return session.setPanelMsg(ACTIVE_SKILL_BY_ID[missing].name+'未解锁 · 配装未变');
                if(!gear.useLoadout(key))return session.setPanelMsg('装备缺失 · 请重新保存配装 '+key);
                session.progression.restore({skills:prior.skills,skillPoints:prior.skillPoints,skillSlots:set.skills});
              }
              if(!saveEquipment()){
                gear.restore(before);gear.selectKit(selected);session.progression.restore({skills:prior.skills,skillPoints:prior.skillPoints,skillSlots:prior.skillSlots});
                return session.setPanelMsg('写盘失败 · 配装已还原');
              }
              if(intent.kind==='brushTone')return session.setPanelMsg('画笔 · '+BRUSH_TONES[intent.tone].name+' · 下次施放生效');
              session.setPanelMsg('配装 '+key+(saving?' 已保存':' 已装备'));
              return;
            }
            if(intent.kind!=='kitWork')return;
            const {coin,gel}=kitCost(action);
            const items={...session.items,coin:session.items.coin-coin,gel:session.items.gel-gel};
            if(coin&&items.coin<session.economy().reserve)return session.setPanelMsg('金币不足或需预留主线费用');
            const payment=session.inventory.prepare(items);
            if(!payment.valid())return session.setPanelMsg(gel<0?'凝胶已满，已保留衣裤':'金币或凝胶不足');
            const roll=isReforgeAction(action)?gear.kitView(0).reforge.find(o=>o.action===action):undefined;
            const error=gear.workOnKit(action,session.rng.forge);
            if(error)return session.setPanelMsg(error);
            payment.apply();
            if(!saveEquipment()){
              payment.rollback();
              gear.restore(before);
              gear.selectKit(selected);
              return session.setPanelMsg('保存失败，装备与材料已还原');
            }
            if(roll){
              const next=gear.kitView(0).reforge.find(o=>o.action===action);
              if(next){
                const result=next.value===roll.value?'不变':reforgeText(roll)+' → '+reforgeText(next);
                session.setPanelMsg('重铸 · '+next.label+' '+result);
              }
            }
            session.audio.play('menu');
          };
          if(!session.deferUntilStable(settle))settle();
          break;
        }
        case 'lockWeapon': {
          const before = session.gear.read();
          const changeLock = () => {
            if (session.mode !== 'panel' || session.panelTab !== 2 || session.gear.read() !== before) return;
            const current = session.equipment.copies?.selected ?? session.equipment.finds?.selectedSerial;
            const serial = session.skillSel === 5 ? current : session.skillSel === 0
              ? session.gear.optionSerial(session.weaponChoice) : undefined;
            if (serial !== intent.serial || !session.gear.setLocked(serial, intent.locked)) return;
            if (!session.saveNow()) {
              session.gear.restore(before);
              session.setPanelMsg('保存失败，锁定状态未变');
            }
          };
          if (!session.deferUntilStable(changeLock)) changeLock();
          break;
        }
        case 'removePreview':
        case 'removeConfirm': {
          if (weaponChangeBlocked(session) || session.gear.optionSerial(session.weaponChoice) !== intent.serial) {
            session.gear.cancelRemoval();
            session.setPanelMsg('请重新选择武器');
            break;
          }
          if (intent.kind === 'removePreview') {
            session.gear.requestRemoval(intent.serial);
            break;
          }
          const salvage = () => {
            if (session.mode !== 'panel' || session.panelTab !== 2 ||
                session.gear.optionSerial(session.weaponChoice) !== intent.serial) {
              session.gear.cancelRemoval();
              return;
            }
            const kind = intent.serial >= COPY_START ? '备用武器' : '长枪';
            const gain = session.inventory.prepare({ ...session.items, gel: session.items.gel + SPEAR_SALVAGE.gel });
            if (!gain.valid()) {
              session.gear.cancelRemoval();
              session.setPanelMsg('凝胶已满，已保留' + kind);
              return;
            }
            const before = session.gear.read();
            if (!session.gear.confirmRemoval(intent.serial)) return;
            gain.apply();
            if (!session.saveNow()) {
              gain.rollback();
              session.gear.restore(before);
              session.setPanelMsg('保存失败，已保留' + kind);
              return;
            }
            session.weaponChoice = 0;
            session.focus.select('skill', 5);
            session.setPanelMsg('凝胶 +' + SPEAR_SALVAGE.gel + ' · 腾出 1 个' + kind + '位');
          };
          if (!session.deferUntilStable(salvage)) salvage();
          break;
        }
        case 'close':
          session.mode = 'play';
          session.audio.play('menu');
          break;
        case 'tab':
          session.focus.select('panel', intent.tab);
          session.focus.select('skill', intent.index);
          session.audio.play('menu');
          break;
        case 'bag':
        case 'filter':
          session.focus.select(intent.kind,intent.index);
          session.audio.play('menu');
          break;
        case 'choose':
          session.weaponChoice = intent.option;
          if(session.panelTab === 2) session.focus.select('skill',0);
          session.audio.play('menu');
          break;
        case 'focus':
          if(session.panelTab===2 && (intent.index===1||intent.index===2)){
            const {bag}=session.gear.kitView(0);
            const top=intent.index===1;
            const worn=top?bag.armor:bag.ring;
            session.gear.selectKit(worn??bag.items.find(i=>armorStyle(i.style)===top)?.slot??0);
          }
          session.focus.select('skill', intent.index);
          if (intent.sound) session.audio.play('menu');
          break;
        case 'slot': session.assignSkillSlot(session.skillSel, intent.slot); break;
        case 'cancel': session.setPanelMsg('已撤销预览'); break;
        case 'potion': {
          const hp = session.player.hp;
          if (!session.items.potion) session.setPanelMsg('没有回复药水');
          else if (hp >= session.player.maxHp) session.setPanelMsg('生命已满');
          else {
            session.drinkPotion();
            session.setPanelMsg(`生命 +${session.player.hp - hp} · 剩余 ${session.items.potion}`);
            session.saveNow();
          }
          break;
        }
        case 'upgrade': {
          const key = SKILL_KEYS[session.skillSel];
          if (!key) break;
          const result = session.progression.allocate(key, skillAccess());
          if (result === 'preview') session.setPanelMsg('再按一次确认 · 切页撤销');
          else if (result === 'confirmed') {
            const name = session.skillNames()[key];
            session.setPanelMsg(`${name} · ${session.skills[key]}/${SKILL_MAX_RANK} · 剩余 ${session.skillPoints} 点`);
            session.audio.play('levelup');
            session.saveNow();
          } else session.tryUpgradeSkill(session.skillSel);
          break;
        }
        case 'alternate': session.weaponChoice = (session.weaponChoice + 1) % session.gear.optionCount(); break;
        case 'toggleShield': {
          const before = session.gear.read();
          const tab = session.panelTab;
          const change = () => {
            if (session.mode !== 'panel' || session.panelTab !== tab || session.gear.read() !== before) return;
            if (weaponChangeBlocked(session)) return session.setPanelMsg('连段或技能结束后再换装');
            if (!session.gear.toggleShield()) return session.setPanelMsg('请先装备单手剑');
            if (session.saveNow()) return;
            session.gear.restore(before);
            session.setPanelMsg('保存失败，副手未变');
          };
          if (!session.deferUntilStable(change)) change();
          break;
        }
        case 'toggleWeapon':
          if (weaponChangeBlocked(session)) { session.setPanelMsg('连段或技能结束后再换装'); break; }
          if (!session.gear.toggleWeapon()) session.setPanelMsg('尚未获得武器');
          else {
            session.setPanelMsg(session.equipment.sheathed ? '武器已卸下' : '已重新装备');
            session.saveNow();
          }
          break;
        case 'weapon':
          session.cycleWeapon();
          if (session.panelTab === 0) session.focus.select('bag',0);
          else if (click) session.focus.select('skill',5);
          break;
        case 'outfit': session.cycleOutfit(); break;
        case 'read': session.openScrollReader(); break;
      }
    }
  }

  /** 展开旧卷轴对话（键盘 R / 触屏选中卷轴后点阅读均可触发） */
  function openScrollReader(): void {
    session.mode = 'play';
    session.audio.play('scroll');
    const ended = session.flags.endingSeen || session.flags.epilogue;
    session.openDialogue(
      ended
        ? [
            { speaker: '旧卷轴', portrait: 12, text: '旧卷轴翻到背面，墨迹在月光下缓缓浮现：' },
            { speaker: '旧卷轴', portrait: 12, text: '「第 0 笔：把它画完。」' },
            {
              speaker: '旧卷轴',
              portrait: 12,
              text: `（第一页已经收笔。下一页的坐标：${NEXT_CANVAS_LINE}）`,
            },
          ]
        : [
            { speaker: '旧卷轴', portrait: 12, text: '卷轴上的字迹在月光下缓缓浮现：' },
            {
              speaker: '旧卷轴',
              portrait: 12,
              text: '石门的「开」字缺一竖。用「像素改写」补全它，或在两枚墨锚落墨。',
            },
            { speaker: '旧卷轴', portrait: 12, text: '（背面似乎还有一行字，被墨迹盖住了。）' },
          ],
      () => {
        session.audio.play('scroll');
        session.addToast(
          ended ? '旧卷轴背面：第 0 笔 · 把它画完。' : '旧卷轴已阅毕 · 画术补笔或两锚落墨',
          COLOR.cyan,
        );
      },
    );
  }

  function skillAccess() {
    return {
      sword: session.equipment.sword && !session.equipment.sheathed,
      family: session.equipment.weapon ? WEAPON_BY_ID[session.equipment.weapon]?.family : undefined,
      hasFireball: session.flags.fireLearned,
      rewriteUnlocked: session.flags.rewriteUnlocked,
      level: session.player.level,
    };
  }

  function skillUnlocked(key: SkillKey): boolean {
    return isSkillUnlocked(key, skillAccess());
  }

  /** 主动技能是否已解锁（按技能 id） */
  function activeSkillUnlocked(id: ActiveSkillId): boolean {
    return session.skillUnlocked(ACTIVE_SKILL_RANK_KEY[id]);
  }

  function skillNames(): Record<SkillKey, string> {
    return {
      ...patternMap(id=>patterns[id].name), slash: '基础斩击',
      fire: '火球术',
      rewrite: '像素改写',
      jumpSlash: '跳斩',
      starlight: '星辉护体',
      gust: '疾风步',
      crescent: '月牙斩',
      frost: '冰环', stone: '飞石术',
      parry:'盾反', dodge:'闪避',
      ward: '星辉余韵（被动）',
      step: '疾风步·轻身（被动）',
    };
  }

  /** 把技能页当前选中的技能装到第 slotIndex 个槽位（重复则交换） */
  function assignSkillSlot(index: number, slotIndex: number): boolean {
    const plan = session.progression.assign(SKILL_KEYS[index], slotIndex, skillAccess());
    if (plan.kind === 'invalid') return false;
    session.focus.select('skill', index);
    if (plan.kind === 'fixed') {
      session.setPanelMsg('基础斩击与被动技能固定在身上，不占主动技能槽');
      session.audio.play('menu');
      return false;
    }
    const activeId = plan.id;
    if (plan.kind === 'locked') {
      const def = ACTIVE_SKILL_BY_ID[activeId];
      session.setPanelMsg(`「${def.name}」尚未解锁：${def.unlockHint}`);
      session.audio.play('menu');
      return false;
    }
    session.setPanelMsg(
      `已把「${ACTIVE_SKILL_BY_ID[activeId].name}」装到槽 ${slotIndex + 1}（${SKILL_SLOT_LABELS[slotIndex]}）`,
    );
    session.addToast(
      `技能槽 ${slotIndex + 1}（${SKILL_SLOT_LABELS[slotIndex]}）→ ${ACTIVE_SKILL_BY_ID[activeId].name}`,
      ACTIVE_SKILL_BY_ID[activeId].color,
    );
    session.audio.play('menu');
    session.saveNow();
    return true;
  }

  function nextWeapon(): WeaponDef {
    return session.gear.preview(session.weaponChoice);
  }

  function cycleWeapon(): void {
    if (weaponChangeBlocked(session)) { session.setPanelMsg('连段或技能结束后再换装'); return; }
    if (session.equipment.sheathed) {
      if (session.gear.toggleWeapon()) session.saveNow();
      return;
    }
    const next = nextWeapon();
    const plan = session.gear.cycleWeapon(session.weaponChoice);
    if (plan.kind === 'needsSword') {
      session.addToast('去铁匠铺找格伦买学徒短剑（12 金币）', COLOR.gold);
      return;
    }
    if (plan.kind === 'equip') {
      session.audio.play('trade');
      session.saveNow();
    } else if (plan.kind === 'buy') {
      const choice=session.weaponChoice;
      session.submitTrade(()=>{
        if(choice!==session.weaponChoice||nextWeapon().id!==plan.id)return;
        const msg=session.transact({kind:'buy',id:plan.id});
        if(session.equipment.weapon!==plan.id)return session.setPanelMsg(msg);
        session.weaponChoice=0;
        session.setPanelMsg(`已装备 ${next.name}`);
      });
      return;
    }
    session.weaponChoice = 0;
    session.setPanelMsg(`已装备 ${next.name}`);
  }

  /** 装备页：在已拥有的时装间切换（现代冲锋衣 ↔ 旧冒险装；外观/头像/立绘同步） */
  function cycleOutfit(): void {
    const next = session.gear.cycleOutfit(session.hasAdventurerOutfit());
    if (!next) {
      session.addToast('还没有其他衣服——去莉莉处买旧冒险装（8 金币）', COLOR.gold);
      session.audio.play('menu');
      return;
    }
    const def = OUTFIT_BY_ID[next];
    session.addToast(
      `已换装：${def.name} · 地图小人 / 头像 / 立绘已同步`,
      def.id === 'civil' ? COLOR.cyan : COLOR.gold,
    );
    session.burst(session.player.x, session.player.y - 14, def.id === 'civil' ? '#ffb066' : '#7fe7ff', 12);
    session.audio.play('trade');
    session.saveNow();
  }

  function tryUpgradeSkill(index: number): boolean {
    const key = SKILL_KEYS[index];
    if (!key) return false;
    session.focus.select('skill', index);
    const names = session.skillNames();
    const plan = session.progression.upgrade(key, skillAccess());
    if (plan.kind === 'locked') {
      const def = plan.id && ACTIVE_SKILL_BY_ID[plan.id];
      const lockMsg =
        key === 'slash'
          ? '基础斩击：先去铁匠铺找格伦购置学徒短剑（12 金币）'
          : key === 'fire'
            ? '火球术：先去星辉魔法塔找露娜学（免费，先看星辉认不认你）'
            : def
              ? `${def.name}：${def.unlockHint}`
              : key === 'ward'
                ? '星辉余韵：觉醒度 Lv.2 后解锁（防围攻 +0.05s / 点）'
                : '像素改写：在西北遗迹拜访艾拉后解锁';
      session.setPanelMsg(lockMsg);
      session.audio.play('menu');
      return false;
    }
    if (plan.kind === 'max') {
      session.setPanelMsg(`「${names[key]}」已达到最高等级 ${SKILL_MAX_RANK}`);
      session.audio.play('menu');
      return false;
    }
    if (plan.kind === 'noPoints') {
      session.setPanelMsg('没有可用的技能点（升级觉醒度 / 首次落墨 / 艾拉的馈赠获得）');
      session.audio.play('menu');
      return false;
    }
    session.setPanelMsg(
      `「${names[key]}」提升至 ${session.skills[key]}/${SKILL_MAX_RANK}（剩余技能点 ${session.skillPoints}）`,
    );
    session.addToast(`「${names[key]}」升级！Lv.${session.skills[key]}/${SKILL_MAX_RANK}`, '#ffe89a');
    session.audio.play('levelup');
    session.saveNow();
    return true;
  }

  function setPanelMsg(msg: string): void {
    session.panelMsg = msg;
    session.panelMsgT = 2.8;
  }
  return {
    updatePanel,
    openScrollReader,
    skillUnlocked,
    activeSkillUnlocked,
    skillNames,
    assignSkillSlot,
    nextWeapon,
    cycleWeapon,
    cycleOutfit,
    tryUpgradeSkill,
    setPanelMsg,
  };
}
