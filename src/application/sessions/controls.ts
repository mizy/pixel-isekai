import { ACTIVE_SKILL_BY_ID, SKILL_SLOT_KEYS, type ActiveSkillId } from '../../data';
import type { TouchButtonId, TouchHudState, TouchSkillState } from '../../input';
import type { PlayState } from './state';

export function createControls(
  session: Pick<
    PlayState,
    | 'mode'
    | 'panelTab'
    | 'skillRank'
    | 'rewriteCdDur'
    | 'player'
    | 'skillSlots'
    | 'skillCdOf'
    | 'skillCooldown'
    | 'activeSkillUnlocked'
    | 'simTick'
    | 'time'
    | 'audio'
    | 'playTime'
    | 'hitstopT'
    | 'updateWorldAmbient'
    | 'updateEffectsInMenus'
    | 'updateTitle'
    | 'updatePrologue'
    | 'updateSlots'
    | 'inDungeon'
    | 'updateDungeonPlay'
    | 'updatePlay'
    | 'updateDialogue'
    | 'updatePanel'
    | 'updatePause'
    | 'pressed'
    | 'input'
    | 'updateForge'
    | 'updateShop'
    | 'updateAnchor'
    | 'updateEnding'
    | 'updateDead'
    | 'saveTimer'
    | 'saveNow'
  >,
) {
  /** 触屏按键 → 当前界面下对应的逻辑按键（v1.6：3 个技能键跟随当前技能槽 K/L/U） */
  function touchKeys(id: TouchButtonId): string[] {
    const skillKey = (i: 0 | 1 | 2): string => SKILL_SLOT_KEYS[i];
    if (session.mode === 'prologue') {
      return id === 'attack' || id === 'skill1' || id === 'skill2' || id === 'skill3' || id === 'interact'
        ? ['e']
        : [];
    }
    if (session.mode === 'slots') {
      if (id === 'attack') return ['enter'];
      if (id === 'interact' || id === 'pause' || id === 'bag') return ['escape'];
      return [];
    }
    if (session.mode === 'ending') {
      if (id === 'attack' || id === 'interact') return ['enter'];
      if (id === 'pause' || id === 'bag') return ['escape'];
      return [];
    }
    if (session.mode === 'play' || session.mode === 'dead') {
      switch (id) {
        case 'attack':
          return ['j'];
        case 'skill1':
          return [skillKey(0)];
        case 'skill2':
          return [skillKey(1)];
        case 'skill3':
          return [skillKey(2)];
        case 'interact':
          return ['e', 'enter'];
        case 'potion':
          return ['h'];
        case 'bag':
          return ['b'];
        case 'pause':
          return ['escape'];
      }
    }
    switch (id) {
      case 'attack':
        if (session.mode === 'shop') return ['1'];
        if (session.mode === 'panel') return session.panelTab === 0 ? ['r'] : ['enter'];
        if (session.mode === 'anchor') return ['1'];
        return ['enter'];
      case 'skill1':
        if (session.mode === 'shop') return ['2'];
        if (session.mode === 'panel') return ['q'];
        if (session.mode === 'anchor') return ['2'];
        return ['enter'];
      case 'skill2':
        if (session.mode === 'shop') return ['3'];
        if (session.mode === 'panel') return ['e'];
        if (session.mode === 'anchor') return ['4'];
        return [];
      case 'skill3':
        if (session.mode === 'shop') return ['4'];
        if (session.mode === 'panel') return ['1'];
        return [];
      case 'interact':
        if (session.mode === 'shop' || session.mode === 'anchor') return ['escape'];
        if (session.mode === 'panel') return ['e'];
        return ['e', 'enter'];
      case 'potion':
        if (session.mode === 'shop') return ['3'];
        if (session.mode === 'anchor') return ['3'];
        return [];
      case 'bag':
        if (session.mode === 'panel') return ['b'];
        return ['escape'];
      case 'pause':
        return ['escape'];
    }
    return [];
  }

  /** 主动技能冷却总时长（随技能等级缩短） */
  function skillCooldown(id: ActiveSkillId): number {
    const def = ACTIVE_SKILL_BY_ID[id];
    const rank = session.skillRank(id);
    if (id === 'rewrite') return session.rewriteCdDur();
    if (id === 'jump_slash') return Math.max(2.4, def.cooldown - rank * 0.5);
    if (id === 'starlight') return Math.max(7, def.cooldown - rank * 1);
    if (id === 'gust') return Math.max(1.8, def.cooldown - rank * 0.4);
    if (id === 'crescent') return Math.max(3.2, def.cooldown - rank * 0.5);
    return def.cooldown;
  }

  function skillCdOf(id: ActiveSkillId): number {
    return session.player.skillCd[id] ?? 0;
  }

  /** 供 main.ts 刷新触屏按钮（技能名/图标/冷却/锁定态） */
  function touchHudState(): TouchHudState {
    const skills = session.skillSlots.slice(0, 3).map((id) => {
      const def = ACTIVE_SKILL_BY_ID[id];
      const cd = session.skillCdOf(id);
      const cdMax = session.skillCooldown(id);
      const locked = !session.activeSkillUnlocked(id);
      const st: TouchSkillState = {
        label: def.short,
        icon: def.icon,
        cd,
        cdMax,
        locked,
        ready: !locked && cd <= 0.01 && session.player.mp >= def.mp,
      };
      return st;
    });
    while (skills.length < 3) {
      const def = ACTIVE_SKILL_BY_ID[session.skillSlots[skills.length] ?? 'fire'];
      skills.push({ label: def.short, icon: def.icon, cd: 0, cdMax: 1, locked: true, ready: false });
    }
    const p = session.player;
    const combo = p.attackT > 0 ? p.attackStage : p.comboT > 0 ? (p.comboNext + 2) % 3 : -1;
    return { skills: skills as [TouchSkillState, TouchSkillState, TouchSkillState], combo };
  }

  // ---------- 主更新 ----------
  function update(dt: number): void {
    session.simTick++;
    session.time += dt;
    session.audio.updateMusic();
    const inRun =
      session.mode !== 'title' &&
      session.mode !== 'slots' &&
      session.mode !== 'prologue' &&
      session.mode !== 'ending';
    if (inRun) session.playTime += dt;
    // 命中顿帧：冻结战斗推进，但保留输入缓冲（不调用 endFrame，避免吞掉按键）
    if (session.mode === 'play' && session.hitstopT > 0) {
      session.hitstopT = Math.max(0, session.hitstopT - dt);
      session.updateWorldAmbient(dt);
      session.updateEffectsInMenus(dt);
      return;
    }
    switch (session.mode) {
      case 'title':
        session.updateTitle();
        break;
      case 'prologue':
        session.updatePrologue(dt);
        break;
      case 'slots':
        session.updateSlots();
        break;
      case 'play':
        if (session.inDungeon) session.updateDungeonPlay(dt);
        else session.updatePlay(dt);
        break;
      case 'dialogue':
        session.updateDialogue(dt);
        break;
      case 'panel':
        session.updatePanel(dt);
        break;
      case 'pause':
        session.updatePause();
        break;
      case 'help':
        if (
          session.pressed('escape') ||
          session.pressed('enter') ||
          session.pressed('space') ||
          session.input.takeClick()
        ) {
          session.audio.play('menu');
          session.mode = 'pause';
        }
        break;
      case 'forge':
        session.updateForge();
        break;
      case 'shop':
        session.updateShop();
        break;
      case 'anchor':
        session.updateAnchor();
        break;
      case 'ending':
        session.updateEnding();
        break;
      case 'dead':
        session.updateDead(dt);
        break;
    }
    session.updateEffectsInMenus(dt);
    if (inRun && session.mode !== 'dead') {
      session.saveTimer -= dt;
      if (session.saveTimer <= 0) {
        session.saveTimer = 9;
        session.saveNow();
      }
    }
    session.input.endFrame();
  }

  function pressed(k: string): boolean {
    return session.input.wasPressed(k);
  }

  function down(k: string): boolean {
    return session.input.isDown(k);
  }
  return { touchKeys, skillCooldown, skillCdOf, touchHudState, update, pressed, down };
}
