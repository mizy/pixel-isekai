import {creditLocation,creditAt} from '../../scenes';
import { regionNameAt } from '../../world';
import { sessionPort } from './ports';
import { skillCooldownDuration } from '../../combat';
import { BRUSH_TONES, brushTiming, ACTIVE_SKILL_BY_ID, SKILL_SLOT_KEYS, isInteriorId, type ActiveSkillId } from '../../data';
import { touchActions, type TouchButtonId, type TouchHudState, type TouchSkillState } from '../../input';
import { freezesWorld } from './menuEnvironment';

export const controlsPort = sessionPort(
  ['prologue','entities','canUseProp','garden', 'updateInnPlay','questView', 'currentPrompt', 'pages', 'dungeonExitPrompt', 'areas','updateValleyChoice','updateValleyGate','updateValleyPlay','pressAttack','pendingSkill','jump','dash','actions', 'player', 'items', 'equipment', 'weaponDef', 'residents', 'inDungeon', 'skillSlots', 'hitstopT', 'panelTab', 'audio',
    'input', 'pressed', 'saveNow', 'skillRank', 'rewriteCdDur', 'skillCdOf', 'skillCooldown',
    'activeSkillUnlocked', 'updateWorldAmbient', 'updateEffectsInMenus', 'updateTitle',
    'updatePrologue', 'updateSlots', 'updateDungeonPlay', 'updatePlay', 'updateDialogue', 'updateFishing', 'updateTravelerChoice',
    'updatePanel', 'updatePause', 'updateForge', 'updateShop', 'updateAnchor', 'updateEnding',
    'updateDead'],
  ['mapVisible', 'simTick', 'time', 'playTime', 'mode', 'uiTime', 'saveTimer'],
);

export function createControls(
  session: ReturnType<typeof controlsPort>,
) {
  function touchKeys(id: TouchButtonId): string[] {
    const mode = session.mode;
    const binding =
      mode === 'title' || mode === 'dialogue' || mode === 'fishing' || mode === 'traveler_choice' || mode === 'valley_gate' || mode === 'valley_choice' || mode === 'pause' || mode === 'help' || mode === 'forge'
        ? 'menu'
        : mode;
    return touchActions(id, binding, session.panelTab, SKILL_SLOT_KEYS);
  }

  /** 主动技能冷却总时长（随技能等级缩短） */
  function skillCooldown(id: ActiveSkillId): number {
    if (id === 'rewrite') return session.rewriteCdDur();
    return skillCooldownDuration(id, session.skillRank(id));
  }

  function skillCdOf(id: ActiveSkillId): number {
    return session.player.skillCd[id] ?? 0;
  }

  /** 供 main.ts 刷新触屏按钮（技能名/图标/冷却/锁定态） */
  function touchHudState(): TouchHudState {
    const skillState = (id: ActiveSkillId): TouchSkillState => {
      const def = ACTIVE_SKILL_BY_ID[id];
      const shield = id === 'parry' && session.actions.shield;
      const cd = shield ? 0 : session.skillCdOf(id);
      const cdMax = session.skillCooldown(id);
      const locked = !session.activeSkillUnlocked(id);
      const tone=session.equipment.tone??'neutral';
      const timing=id==='rewrite'?brushTiming(0,tone):undefined;
      const st: TouchSkillState = {
        label: shield === 'guard' ? '举盾' : def.short,
        hint: {name:timing?'童年画笔 · '+BRUSH_TONES[tone].name:def.name,
          text:locked?def.unlockHint:timing?'屏障 '+timing.barrier.toFixed(1)+' 秒 · 定身 '+timing.stun.toFixed(1)+' 秒':def.desc, mp:def.mp, shield:id==='parry'},
        icon: def.icon,
        cd,
        cdMax,
        locked,
        ready: !locked && cd <= 0.01 && session.player.mp >= def.mp,
      };
      return st;
    };
    const skills = session.skillSlots.slice(0, 3).map(skillState);
    while (skills.length < 3) {
      const def = ACTIVE_SKILL_BY_ID[session.skillSlots[skills.length] ?? 'fire'];
      skills.push({ label: def.short, icon: def.icon, cd: 0, cdMax: 1, locked: true, ready: false });
    }
    const p = session.player;
    const combo = p.attackT > 0 ? p.attackStage : p.comboT > 0 ? (p.comboNext + 2) % 3 : -1;
    const brushState = skillState('rewrite');
    const j = session.jump;
    return {
      skills: skills as [TouchSkillState, TouchSkillState, TouchSkillState], combo,
      indoor:isInteriorId(session.areas.id()),
      objective: session.inDungeon || isInteriorId(session.areas.id()) ? undefined : session.questView(),
      canInteract: !session.actions.charging && !j && session.mode === 'play' && !!session.input.touchMode && (session.inDungeon
        ? session.dungeonExitPrompt() || session.canUseProp?.() || (session.pages.canUndo() && session.items.ink > 0)
        : !!session.currentPrompt()),
      charge:session.actions.charging?session.actions.charging.elapsed/session.actions.charging.profile.seconds:undefined,
      attackFamily: session.weaponDef()?.family,
      attackLocked: !session.equipment.sword || !session.weaponDef(),
      potions: session.items.potion,
      brush: { hint: brushState.hint, icon: brushState.icon, cd: brushState.cd, cdMax: brushState.cdMax, locked: brushState.locked },
      jump: { airborne: !!j, armed: !!j?.attack },
    };
  }

  // ---------- 主更新 ----------

  function update(dt: number): void {
    session.simTick++;
    if (session.mode !== 'play') session.actions?.lowerShield();
    if(session.mode!=='play')session.actions?.cancelHold?.();
    session.uiTime += dt;
    if (!freezesWorld(session.mode)) session.time += dt;
    const area=session.areas?.id();
    const arrival=session.prologue?.arrival;
    const scene=session.mode==='title'||session.mode==='slots'?'title':
      session.mode==='prologue'?(arrival?creditLocation(creditAt(arrival.state.creditFrame).shot):'indoor'):
      session.inDungeon?'dungeon':area==='morningstar-guild'&&!session.areas.inn()?.district?'guild':
      area&&isInteriorId(area)?'indoor':area==='world'&&session.player&&regionNameAt(session.player.x,session.player.y,false)==='晨星镇'?'town':'field';
    session.audio.updateMusic(scene);
    session.audio.guild?.(scene==='guild'&&session.mode==='prologue'||
      (session.areas.id()==='morningstar-guild'&&!session.areas.inn()?.district&&
       (session.mode==='play'||session.mode==='dialogue')));
    const inRun =
      session.mode !== 'title' &&
      session.mode !== 'slots' &&
      session.mode !== 'prologue' &&
      session.mode !== 'ending';
    if (inRun) session.playTime += dt;
    // 命中顿帧：冻结战斗推进，但保留输入缓冲（不调用 endFrame，避免吞掉按键）
    if (session.mode === 'play' && session.hitstopT > 0) {
      session.actions.resume(dt);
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
      case 'play': {
        session.entities?.advanceExits?.(dt);
        session.garden?.advance(dt);
        const area=session.areas.id();
        if(isInteriorId(area)){
          session.actions.cancelHold();
          session.updateInnPlay(dt);
          break;
        }
        if (session.pressed('m')) session.mapVisible = !session.mapVisible;
        if (area==='dungeon') session.updateDungeonPlay(dt);
        else if (area==='faded-valley') session.updateValleyPlay(dt);
        else session.updatePlay(dt);
        if(session.mode!=='play')session.actions.cancelHold();
        break;
      }
      case 'dialogue':
        if (session.areas.id()==='world') session.residents.advanceMotions(dt);
        session.updateDialogue(dt);
        break;
      case 'fishing':
        session.updateFishing(dt);
        break;
      case 'valley_choice':
        session.updateValleyChoice();
        break;
      case 'valley_gate':
        session.updateValleyGate();
        break;
      case 'traveler_choice':
        session.updateTravelerChoice();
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
