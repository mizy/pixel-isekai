import {
  ACTIVE_SKILLS,
  ACTIVE_SKILL_BY_ID,
  ACTIVE_SKILL_RANK_KEY,
  COLOR,
  OUTFIT_BY_ID,
  SKILL_SLOT_LABELS,
  WEAPONS,
  resolveWeaponStats,
  type ActiveSkillId,
  type OutfitId,
  type WeaponDef,
} from '../../data';
import * as UI from '../../ui';
import { NEXT_CANVAS_LINE, SKILL_KEYS, SKILL_MAX_RANK, SkillKey } from './rules';
import type { PlayState } from './state';

export function createInventoryMenu(
  session: Pick<
    PlayState,
    | 'input'
    | 'mode'
    | 'audio'
    | 'panelTab'
    | 'skillSel'
    | 'assignSkillSlot'
    | 'tryUpgradeSkill'
    | 'alternateWeapon'
    | 'cycleWeapon'
    | 'cycleOutfit'
    | 'items'
    | 'openScrollReader'
    | 'pressed'
    | 'flags'
    | 'openDialogue'
    | 'addToast'
    | 'equipment'
    | 'player'
    | 'skillUnlocked'
    | 'setPanelMsg'
    | 'skillSlots'
    | 'saveNow'
    | 'levels'
    | 'nextWeapon'
    | 'ownedWeapons'
    | 'transact'
    | 'hasAdventurerOutfit'
    | 'currentOutfit'
    | 'burst'
    | 'skillNames'
    | 'skills'
    | 'skillPoints'
    | 'panelMsg'
    | 'panelMsgT'
  >,
) {
  function updatePanel(dt: number): void {
    void dt;
    const click = session.input.takeClick();
    const A = UI.INV_UI;
    const { px, py, pw, ph } = A;
    // 鼠标 / 触屏点击：页签 / 技能行 / 面板外关闭（与 ui.drawInventoryPanel 布局共用 INV_UI）
    if (click) {
      if (click.x < px || click.x > px + pw || click.y < py || click.y > py + ph) {
        session.mode = 'play';
        session.audio.play('menu');
        return;
      }
      // 触屏 / 鼠标：右上角「关闭」按钮
      if (
        click.x >= A.px + A.pw - 82 &&
        click.x <= A.px + A.pw - 10 &&
        click.y >= A.py &&
        click.y <= A.py + 26
      ) {
        session.mode = 'play';
        session.audio.play('menu');
        return;
      }
      if (click.y >= A.tabY && click.y <= A.tabY + A.tabH) {
        for (let i = 0; i < A.tabCount; i++) {
          const tx = A.tabX + i * A.tabStep;
          if (click.x >= tx && click.x <= tx + A.tabW) {
            session.panelTab = i as 0 | 1 | 2 | 3;
            session.skillSel = 0;
            session.audio.play('menu');
            return;
          }
        }
      }
      if (session.panelTab === 1) {
        for (let i = 0; i < SKILL_KEYS.length; i++) {
          const iy = A.cy + i * A.skillStep;
          if (
            click.x >= A.cx &&
            click.x <= A.cx + A.skillListW &&
            click.y >= iy &&
            click.y <= iy + A.skillH
          ) {
            session.skillSel = i;
            session.audio.play('menu');
            return;
          }
        }
        for (let i = 0; i < 3; i++) {
          const bx = A.detailX + i * A.slotBtnStep;
          if (
            click.x >= bx &&
            click.x <= bx + A.slotBtnW &&
            click.y >= A.slotBtnY &&
            click.y <= A.slotBtnY + A.slotBtnH
          ) {
            session.assignSkillSlot(session.skillSel, i);
            return;
          }
        }
        if (
          click.x >= A.detailX &&
          click.x <= A.detailX + A.upgradeBtnW &&
          click.y >= A.upgradeBtnY &&
          click.y <= A.upgradeBtnY + A.upgradeBtnH
        ) {
          session.tryUpgradeSkill(session.skillSel);
          return;
        }
      }
      if (session.panelTab === 2) {
        for (let i = 0; i < 5; i++) {
          const iy = A.cy + i * 29;
          if (click.x >= A.cx && click.x <= A.cx + A.cw && click.y >= iy && click.y <= iy + 27) {
            session.skillSel = i;
            if (i === 0 && click.x >= A.cx + A.cw - 62) session.alternateWeapon = !session.alternateWeapon;
            else if (i === 0) session.cycleWeapon();
            else if (i === 1 || i === 4) session.cycleOutfit();
            else session.audio.play('menu');
            return;
          }
        }
      }
      // 背包页：点击旧卷轴提示条直接阅读（触屏无 R 键）
      if (
        session.panelTab === 0 &&
        session.items.scroll > 0 &&
        click.x >= A.cx &&
        click.x <= A.cx + A.cw &&
        click.y >= 218 &&
        click.y <= 242
      ) {
        session.openScrollReader();
        return;
      }
      return;
    }
    if (session.pressed('b') || session.pressed('tab') || session.pressed('escape')) {
      session.mode = 'play';
      session.audio.play('menu');
      return;
    }
    // 技能页：1/2/3 把选中技能装到槽位；其他页签 1–4 切页
    if (session.panelTab === 1) {
      for (let i = 0; i < 3; i++) {
        if (session.pressed(String(i + 1))) session.assignSkillSlot(session.skillSel, i);
      }
    } else {
      if (session.pressed('1')) {
        session.panelTab = 0;
        session.audio.play('menu');
      }
      if (session.pressed('2')) {
        session.panelTab = 1;
        session.skillSel = 0;
        session.audio.play('menu');
      }
      if (session.pressed('3')) {
        session.panelTab = 2;
        session.skillSel = 0;
        session.audio.play('menu');
      }
      if (session.pressed('4')) {
        session.panelTab = 3;
        session.skillSel = 0;
        session.audio.play('menu');
      }
    }
    if (session.pressed('q') || session.pressed('arrowleft')) {
      session.panelTab = ((session.panelTab + 3) % 4) as 0 | 1 | 2 | 3;
      session.skillSel = 0;
      session.audio.play('menu');
    }
    if (session.pressed('e') || session.pressed('arrowright')) {
      session.panelTab = ((session.panelTab + 1) % 4) as 0 | 1 | 2 | 3;
      session.skillSel = 0;
      session.audio.play('menu');
    }
    if (session.panelTab === 1) {
      const n = SKILL_KEYS.length;
      if (session.pressed('w') || session.pressed('arrowup')) {
        session.skillSel = (session.skillSel + n - 1) % n;
        session.audio.play('menu');
      }
      if (session.pressed('s') || session.pressed('arrowdown')) {
        session.skillSel = (session.skillSel + 1) % n;
        session.audio.play('menu');
      }
      if (session.pressed('enter') || session.pressed('space')) session.tryUpgradeSkill(session.skillSel);
    }
    if (session.panelTab === 2) {
      if (session.pressed('d')) session.alternateWeapon = !session.alternateWeapon;
      if (session.pressed('w') || session.pressed('arrowup')) session.skillSel = (session.skillSel + 4) % 5;
      if (session.pressed('s') || session.pressed('arrowdown')) session.skillSel = (session.skillSel + 1) % 5;
      if (session.pressed('enter') || session.pressed('space')) {
        if (session.skillSel === 0) session.cycleWeapon();
        else if (session.skillSel === 1 || session.skillSel === 4) session.cycleOutfit();
      }
    }
    // 阅读旧卷轴（第三幕起：写着落墨与第 0 笔的线索）
    if (session.pressed('r') && session.panelTab === 0 && session.items.scroll > 0)
      session.openScrollReader();
  }

  /** 展开旧卷轴对话（键盘 R / 触屏点击背包页提示条均可触发） */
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
              text: '「先去墨锚落墨定稿，占下两处据点，守过一夜擦除潮；地牢深处的封印自会松开。」',
            },
            { speaker: '旧卷轴', portrait: 12, text: '（背面似乎还有一行字，被墨迹盖住了。）' },
          ],
      () => {
        session.audio.play('scroll');
        session.addToast(
          ended ? '旧卷轴背面：第 0 笔 · 把它画完。' : '旧卷轴已阅毕：先去墨锚落墨定稿',
          COLOR.cyan,
        );
      },
    );
  }

  function skillUnlocked(key: SkillKey): boolean {
    if (key === 'slash') return session.equipment.sword;
    if (key === 'fire') return session.flags.fireLearned;
    if (key === 'ward') return session.player.level >= 2;
    if (key === 'rewrite') return session.flags.rewriteUnlocked;
    if (key === 'jumpSlash') return session.equipment.sword;
    if (key === 'starlight' || key === 'gust') return session.player.level >= 2;
    if (key === 'crescent') return session.equipment.sword && session.player.level >= 2;
    return true;
  }

  /** 主动技能是否已解锁（按技能 id） */
  function activeSkillUnlocked(id: ActiveSkillId): boolean {
    return session.skillUnlocked(ACTIVE_SKILL_RANK_KEY[id]);
  }

  function skillNames(): Record<SkillKey, string> {
    return {
      slash: '基础斩击',
      fire: '火球术',
      rewrite: '像素改写',
      jumpSlash: '跳斩',
      starlight: '星辉护体',
      gust: '疾风步',
      crescent: '月牙斩',
      ward: '星辉余韵（被动）',
      step: '疾风步·轻身（被动）',
    };
  }

  /** 把技能页当前选中的技能装到第 slotIndex 个槽位（重复则交换） */
  function assignSkillSlot(index: number, slotIndex: number): boolean {
    const key = SKILL_KEYS[index];
    if (!key || slotIndex < 0 || slotIndex > 2) return false;
    session.skillSel = index;
    const activeId = (Object.keys(ACTIVE_SKILL_RANK_KEY) as ActiveSkillId[]).find(
      (id) => ACTIVE_SKILL_RANK_KEY[id] === key,
    );
    if (!activeId) {
      session.setPanelMsg('基础斩击与被动技能固定在身上，不占主动技能槽');
      session.audio.play('menu');
      return false;
    }
    if (!session.skillUnlocked(key)) {
      const def = ACTIVE_SKILL_BY_ID[activeId];
      session.setPanelMsg(`「${def.name}」尚未解锁：${def.unlockHint}`);
      session.audio.play('menu');
      return false;
    }
    const prevSlot = session.skillSlots.indexOf(activeId);
    const replaced = session.skillSlots[slotIndex]!;
    session.skillSlots[slotIndex] = activeId;
    if (prevSlot >= 0 && prevSlot !== slotIndex) session.skillSlots[prevSlot] = replaced;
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
    const i = WEAPONS.findIndex((w) => w.id === session.equipment.weapon);
    return resolveWeaponStats(
      WEAPONS[(i + (session.alternateWeapon ? 2 : 1)) % WEAPONS.length]!.id,
      session.levels,
    );
  }

  function cycleWeapon(): void {
    if (!session.equipment.sword) {
      session.addToast('去铁匠铺找格伦买学徒短剑（12 金币）', COLOR.gold);
      return;
    }
    const next = session.nextWeapon();
    if (session.ownedWeapons.includes(next.id)) {
      session.equipment.weapon = next.id;
      session.audio.play('trade');
      session.saveNow();
    } else if (next.id !== 'apprentice_sword') {
      const msg = session.transact({ kind: 'buy', id: next.id });
      if (session.equipment.weapon !== next.id) {
        session.setPanelMsg(msg);
        return;
      }
    }
    session.alternateWeapon = false;
    session.setPanelMsg(`已装备 ${next.name}`);
  }

  /** 装备页：在已拥有的时装间切换（现代冲锋衣 ↔ 旧冒险装；外观/头像/立绘同步） */
  function cycleOutfit(): void {
    const owned: OutfitId[] = ['civil'];
    if (session.hasAdventurerOutfit()) owned.push('adventurer');
    const cur = session.currentOutfit();
    const idx = owned.indexOf(cur);
    if (owned.length <= 1) {
      session.addToast('还没有其他时装——去莉莉处买旧冒险装（8 金币）', COLOR.gold);
      session.audio.play('menu');
      return;
    }
    const next = owned[(idx + 1 + owned.length) % owned.length]!;
    session.equipment.outfit = next;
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
    session.skillSel = index;
    const names = session.skillNames();
    if (!session.skillUnlocked(key)) {
      const def = ACTIVE_SKILLS.find((s) => ACTIVE_SKILL_RANK_KEY[s.id] === key);
      const lockMsg =
        key === 'slash'
          ? '基础斩击：先去铁匠铺找格伦购置学徒短剑（12 金币）'
          : key === 'fire'
            ? '火球术：先去星辉魔法塔找露娜学（免费，先看星辉认不认你）'
            : def
              ? `${def.name}：${def.unlockHint}`
              : key === 'ward'
                ? '星辉余韵：觉醒度 Lv.2 后解锁（受击无敌 +0.25s / 点）'
                : '像素改写：在西北遗迹拜访艾拉后解锁';
      session.setPanelMsg(lockMsg);
      session.audio.play('menu');
      return false;
    }
    if (session.skills[key] >= SKILL_MAX_RANK) {
      session.setPanelMsg(`「${names[key]}」已达到最高等级 ${SKILL_MAX_RANK}`);
      session.audio.play('menu');
      return false;
    }
    if (session.skillPoints <= 0) {
      session.setPanelMsg('没有可用的技能点（升级觉醒度 / 首次落墨 / 艾拉的馈赠获得）');
      session.audio.play('menu');
      return false;
    }
    session.skillPoints--;
    session.skills[key]++;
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
