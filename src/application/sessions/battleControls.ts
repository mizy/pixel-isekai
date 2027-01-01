import type { FighterPort } from './fighterPort';
import { clearStrike } from './sight';
import { sessionPort } from './ports';
import { movementVector } from '../../input';
import { present } from './battleFeedback';
import { spawnRewriteRing } from '../../effects';
import {
  resonanceStrike, LOCK_RANGE, DODGE_SECONDS, PARRY_SECONDS, distinctTargets, liveTarget, lockAim, lockDirection, rewriteClears, rewriteImpact,
  skillCooldownDuration, stepLock, targetCenterY, type PendingSkill,
} from '../../combat';
import type { Monster } from '../../data';
import {
  ARROW_RANGE,FIREBALL_RANGE,patterns, isPattern, ACTION_SAMPLING, KICK_SECONDS,brushTiming,footworkSpeed,moonlit,onLake,ACTIVE_SKILL_BY_ID,
  COLOR,
  DEFAULT_SKILL_SLOTS,
  SKILL_SLOT_KEYS,
  type ActiveSkillId,
} from '../../data';
import {
  LOCK_CANCEL_RANGE,
  LOCK_HOLD,
  LOCK_SWITCH_WEIGHT,
  SlashArcFx,
  facingVector,
} from './rules';
import { practiceAction } from '../../progression';
import type { PlayState } from './state';

export const battleControlsPort = sessionPort(
  ['damageMonster','skillRank','sceneGeneration','physics','physicsOwner','activeCollision','progression','areas', 'inn', 'valley', 'day', 'hours', 'pages', 'heroCastOrigin', 'suppressImpacts', 'lowDetail', 'jump', 'dash', 'actions', 'casting', 'flight', 'camera', 'world', 'entities',
    'particles', 'arcFx', 'lockTarget', 'pendingSkill', 'jBuffered', 'motion', 'time',
    'player', 'activeMonsters', 'projectiles', 'inDungeon', 'dungeon', 'startSwing',
    'equipment', 'skills', 'skillSlots', 'hitstopT', 'shakeT', 'shakeMag', 'lockT', 'story',
    'audio', 'monsters', 'addToast', 'pressed', 'down', 'input', 'vitals', 'skillCooldown',
    'activeSkillUnlocked', 'weaponDef', 'cooldowns', 'monsterCenterY', 'pressAttack',
    'tryActiveSkill', 'addFloater', 'faceLock', 'castFireball', 'executeRewrite',
    'startJumpSlash', 'executeStarlight', 'startGust', 'executeFrost', 'executeCrescent', 'rewriteBarrierDur',
    'rewriteStunDur', 'spawnSlashArc', 'startJump', 'armJumpAttack', 'cancelJump', 'findInteractable'],
  [],
);

export function createBattleControls(
  session: ReturnType<typeof battleControlsPort>,
) {
  // ---------- 探索 / 战斗 ----------
  function activeMonsters(): readonly Monster[] {
    if(session.inn)return [];
    return session.dungeon?.monsters ?? session.valley?.monsters ?? session.monsters;
  }

  function activeCollision(): {
    moveWithCollision: (e: { x: number; y: number }, dx: number, dy: number, r: number) => void;
    isSolidAt: (x: number, y: number) => boolean;
  } {
    if(session.dungeon)return session.dungeon.data;
    const inn=session.inn;
    if(inn)return inn.data;
    if(session.valley?.studio)return session.valley.studio.room;
    const valley=session.valley?.data;
    if(valley)return {isSolidAt:valley.query.isSolidAt,moveWithCollision:valley.moveWithCollision};
    const w=session.world;
    return {
      isSolidAt:(x,y)=>w.isSolidAt(x,y)||session.pages.blocked(x,y,0),
      moveWithCollision(point,dx,dy,r){
        const {x,y}=point;
        if(moonlit(session.day,session.hours)&&onLake(x+dx,y+dy)){
          point.x+=dx;
          point.y+=dy;
          return;
        }
        w.moveWithCollision(point,dx,dy,r);
        if(session.pages.blocked(point.x,point.y,r)&&!session.pages.blocked(x,y,r)){
          point.x=x;
          point.y=y;
        }
      }
    };
  }

  function addShake(mag: number, sec: number, angle?: number): void {
    if (!session.lowDetail) session.camera.shake(mag, sec, angle);
  }

  function shakeOffset(): { x: number; y: number } {
    return session.camera.offset(session.time);
  }

  function spawnSlashArc(
    x: number,
    y: number,
    angle: number,
    radius: number,
    sweep: number,
    color: string,
    accent: string,
    maxT: number,
    kind: SlashArcFx['kind'] = 'arc',
    reverse = false,
  ): void {
    session.arcFx.push({ x, y, angle, radius, sweep, color, accent, t: maxT, maxT, kind, reverse });
    if (session.arcFx.length > 18) session.arcFx.shift();
  }

  function monsterCenterY(m: PlayState['monsters'][number]): number {
    return targetCenterY(m.y, m.kind === 'goblin_king');
  }

  function lockView(m: Monster) {
    return { x: m.x, centerY: session.monsterCenterY(m), dead: m.dead, elite: m.elite };
  }

  function updateAutoLock(dt: number): void {
    const p = session.player;
    const solid = activeCollision().isSolidAt;
    const range=session.pendingSkill?.id==='fire'?FIREBALL_RANGE:
      session.weaponDef?.()?.family==='bow'?ARROW_RANGE:LOCK_RANGE;
    const cancel=range===LOCK_RANGE?LOCK_CANCEL_RANGE:range;
    const visible = session.activeMonsters().filter(m => !m.dead &&
      Math.abs(m.x-p.x) <= LOCK_CANCEL_RANGE && Math.abs(m.y-p.y) <= LOCK_CANCEL_RANGE + 32 &&
      clearStrike(p,m,solid));
    const lock = stepLock(
      p, facingVector(p), visible, lockView, session.lockTarget, session.lockT, dt,
      { range, cancel, hold: LOCK_HOLD, switchWeight: LOCK_SWITCH_WEIGHT },
    );
    session.actions.lock(lock.target, lock.remaining);
    if (lock.acquired) present(() => session.audio.play('lock'));
  }

  function direction() {
    const t = liveTarget(session.lockTarget, activeMonsters());
    return lockDirection(session.player, t ? lockView(t) : null, LOCK_CANCEL_RANGE);
  }

  function aimVec(): { x: number; y: number; hasTarget: boolean } {
    return lockAim(direction(), facingVector(session.player));
  }

  function faceLock(): void {
    const delta = direction();
    if (delta) session.motion.face(delta);
  }

  const {castSkill: _cast, ...buttons} = createCombatInput(session);
  return {
    ...buttons,
    activeMonsters,
    activeCollision,
    addShake,
    shakeOffset,
    spawnSlashArc,
    monsterCenterY,
    updateAutoLock,
    aimVec,
    faceLock,
  };
}

export function createCombatInput(session: FighterPort<
    'damageMonster' | 'skillRank' | 'sceneGeneration' | 'physics' | 'physicsOwner' | 'activeCollision' | 'progression' | 'actions' | 'activeMonsters' | 'activeSkillUnlocked' | 'addFloater' | 'addToast' | 'audio'
    | 'castFireball' | 'casting' | 'cooldowns' | 'dash' | 'down' | 'entities'
    | 'equipment' | 'executeFrost' | 'executeCrescent' | 'executeRewrite' | 'executeStarlight' | 'faceLock' | 'flight'
    | 'heroCastOrigin' | 'input' | 'jump' | 'lockTarget' | 'lowDetail' | 'motion'
    | 'particles' | 'pendingSkill' | 'player' | 'pressAttack' | 'pressed' | 'rewriteBarrierDur'
    | 'rewriteStunDur' | 'skillCooldown' | 'skillSlots' | 'skills' | 'spawnSlashArc' | 'startGust'
    | 'startJump' | 'armJumpAttack' | 'startJumpSlash' | 'startSwing' | 'story' | 'suppressImpacts'
    | 'tryActiveSkill' | 'vitals' | 'weaponDef' | 'findInteractable'
  >) {
  function stepBonus(): number {
    return footworkSpeed(session.skills.step);
  }

  function rewriteStunDur(): number {
    return brushTiming(session.skills.rewrite,session.equipment.tone).stun;
  }

  function rewriteBarrierDur(): number {
    return brushTiming(session.skills.rewrite,session.equipment.tone).barrier;
  }

  function rewriteCdDur(): number {
    return skillCooldownDuration('rewrite', session.skills.rewrite);
  }

  // ---------- v1.6 战斗：自动锁定 / 3 段连击 / 3 技能槽 / 打击反馈 ----------

  function addHitstop(sec: number, stagger = 0): void {
    session.actions.stop(sec, stagger);
  }

  /** J 普攻 / K·L·U 技能槽输入（主世界与地牢共用；技能键跟随当前槽位） */
  function handleCombatInputs(): void {
    if (session.pressed('r')) session.startJump();
    const hold=session.actions.charging;
    const p=session.player,weapon=session.weaponDef();
    const shield=session.equipment.offhand==='wood_shield';
    const epoch=session.input.cancelEpoch?.('j')??0;
    const free=!!weapon&&session.equipment.sword&&!session.jump&&!session.pendingSkill&&!session.dash&&
      !session.actions.shield&&!session.actions.kick&&p.hp>0&&p.attackT<=0&&p.attackCd<=0&&p.recoverT<=0;
    const other=session.pressed('f')||SKILL_SLOT_KEYS.some(k=>session.pressed(k));
    if(hold){
      if(!free||other||p.hurtT>0||hold.id!==weapon?.id||hold.shield!==shield||epoch!==hold.epoch)
        session.actions.cancelHold();
      else if(!session.down('j')||session.pressed('j')){
        session.pressAttack();
        session.actions.cancelHold();
      }
    }
    if(session.pressed('j')){
      if(!hold&&free&&weapon&&!other&&session.down('j')&&!(p.hurtT>0))
        session.actions.holdAttack(weapon.id,shield,epoch);
      else session.pressAttack();
    }
    if (session.pressed('f')) {
      castSkill('rewrite');
      return;
    }
    for (let i = 0; i < 3; i++) {
      if (session.pressed(SKILL_SLOT_KEYS[i]))
        session.tryActiveSkill(session.skillSlots[i] ?? DEFAULT_SKILL_SLOTS[i]!, i);
    }
  }

  function pressAttack(): void {
    if (session.actions.shield) return;
    const p = session.player;
    if (!session.equipment.sword || !session.weaponDef()) {
      session.actions.buffer(false);
      if (session.equipment.sheathed) {
        present(() => session.addToast('武器已卸下 · 行囊装备页重新装备', COLOR.gold));
        return;
      }
      present(() => session.addFloater(p.x, p.y - 36, '手里没家伙', '#ffd98a'));
      present(() => session.addToast('手里没家伙——先去铁匠铺找格伦（学徒短剑 12 铜币）。', COLOR.gold));
      present(() => session.audio.play('menu'));
      return;
    }
    if (session.jump) { session.armJumpAttack(); return; }
    if (p.attackT > 0 || session.pendingSkill || session.dash || p.recoverT > 0) {
      // 连段/收招窗口内先缓冲；轻击命中确认后才允许提前接下一段
      session.actions.buffer(true);
      return;
    }
    if (p.attackCd > 0) {
      if (p.attackCd <= 0.18) session.actions.buffer(true);
      else present(() => session.addFloater(p.x, p.y - 36, '挥剑冷却中', '#c9d2e8'));
      return;
    }
    session.startSwing();
  }

  /** 主动技能槽入口：校验解锁 / 冷却 / MP，普攻可取消接技能 */
  function tryActiveSkill(id: ActiveSkillId, slot: number): import('./commands').SkillResult {
    if (!Object.hasOwn(ACTIVE_SKILL_BY_ID, id) || !Number.isInteger(slot) || slot < 0 || slot > 2) return 'invalid';
    return castSkill(id);
  }

  function castSkill(id: ActiveSkillId): import('./commands').SkillResult {
    if (!session.cooldowns.active() || !session.vitals.active()) return 'inactive';
    const p = session.player;
    const def = ACTIVE_SKILL_BY_ID[id];
    if (!session.activeSkillUnlocked(id)) {
      if (id === 'fire') {
        present(() => session.addFloater(p.x, p.y - 38, '不会魔法', '#c9b8ff'));
        present(() => session.addToast('还没学过魔法——去星辉魔法塔找露娜。', '#c9b8ff'));
      } else if (id === 'rewrite') {
        present(() => session.addFloater(p.x, p.y - 38, '尚未领悟像素改写（找艾拉）', '#c9b8ff'));
        present(() => session.addToast('像素改写：在西北遗迹拜访艾拉后解锁', '#c9b8ff'));
      } else {
        present(() => session.addFloater(p.x, p.y - 38, `${def.name}未解锁`, '#ffd98a'));
        present(() => session.addToast(`${def.name}：${def.unlockHint}`, COLOR.gold));
      }
      present(() => session.audio.play('menu'));
      return 'locked';
    }
    if (session.actions.shield || session.pendingSkill || session.jump || session.dash) {
      present(() => session.addFloater(p.x, p.y - 36, '动作中', '#c9d2e8'));
      return 'busy';
    }
    if (p.recoverT > 0) {
      present(() => session.addFloater(p.x, p.y - 36, '收招中', '#c9d2e8'));
      return 'busy';
    }
    const cd = p.skillCd[id] ?? 0;
    if (cd > 0) {
      present(() => session.addFloater(p.x, p.y - 36, `${def.name}冷却 ${cd.toFixed(1)}s`, def.color));
      present(() => session.audio.play('menu'));
      return 'cooldown';
    }
    if (p.mp < def.mp) {
      present(() => session.addFloater(p.x, p.y - 36, '魔力不足', '#8fb6ff'));
      present(() => session.audio.play('menu'));
      return 'mana';
    }
    const direction = id === 'gust' || id === 'dodge' ? movementVector(k => session.down(k), session.input.axis()) : undefined;
    const pending = {
      id,
      t: def.windup,
      windup: def.windup,
      recover: def.recover,
      target: session.lockTarget,
      ...(direction && (direction.x || direction.y) ? { gustDirection: direction } : {}),
    };
    const cast = session.casting.begin(pending);
    if (!cast) return 'busy';
    if (id === 'stone' && !session.physics?.reserve(session.physicsOwner, () => session.pendingSkill === cast)) {
      session.casting.cancel(cast);
      present(() => session.addToast('附近落石太多 · 先踢掉一块', COLOR.gold));
      return 'capacity';
    }
    if (id === 'fire' && !session.entities.reserveFire(() => session.pendingSkill === cast)) {
      session.casting.cancel(cast);
      return 'capacity';
    }
    if (!session.vitals.spendMana(def.mp)) {
      session.casting.cancel();
      return 'mana';
    }
    // 普攻取消接技能：清掉挥砍/后摇，立即进入技能前摇
    if (p.attackT > 0) {
      session.motion.interrupt();
      session.actions.buffer(false);
    }
    const cdDur = session.skillCooldown(id);
    session.cooldowns.start(id, cdDur);
    if (id === 'parry' || id === 'dodge') {
      session.casting.cancel(cast);
      session.actions.buffer(false);
      session.motion.recover(def.recover);
      if (id === 'parry') {
        session.actions.raiseShield();
        session.progression?.training.begin('shield',practiceAction('defense'));
        present(()=>session.audio.play('shield'));
        present(()=>session.spawnSlashArc(p.x,p.y-10,0,19,Math.PI*2,'#87eaff','#ffffff',PARRY_SECONDS,'ring'));
      } else {
        const [x,y] = facingVector(p);
        const aim = cast.gustDirection ?? {x:-x,y:-y};
        session.actions.gust({vx:240*aim.x,vy:240*aim.y,t:DODGE_SECONDS-1e-9,dmg:0,color:def.color});
        session.progression?.training.dodge(p.invulnT,0.3);
        session.motion.protect(0.3);
        present(()=>session.audio.play('dash'));
      }
      return 'accepted';
    }
    if (cast.gustDirection) session.motion.face(cast.gustDirection);
    else session.faceLock();
    if (def.presentation || id === 'rewrite' || id === 'stone') {
      session.actions.spellPose(def.presentation);
      session.motion.cast(ACTION_SAMPLING.castSeconds);
    }
    if (def.presentation && session.heroCastOrigin && !session.suppressImpacts) present(() =>
      session.particles?.charge?.(cast, session.heroCastOrigin(), def.presentation!, session.lowDetail));
    return 'accepted';
  }

  function propAim(target:Monster|null) {
    return {target:liveTarget(target,session.activeMonsters()),facing:facingVector(session.player)};
  }
  function canUseProp() {
    const p=session.player;
    return p.hp>0 && !session.actions.shield && !session.pendingSkill && !session.jump && !session.dash
      && p.attackT<=0 && p.recoverT<=0 && !!session.physics?.canUse(p,session.activeCollision().isSolidAt);
  }
  function useProp(mode: import('../../combat').PropAction,aim?:import('../../world').Point) {
    if(!canUseProp())return false;
    const credit={owner:session.physicsOwner,practice:practiceAction('weapon')};
    const solid=session.activeCollision().isSolidAt;
    const option=session.physics.propOptions(session.player,solid);
    if(!option?.verbs.includes(mode))return false;
    const direction=propAim(session.lockTarget);
    if(!session.physics.use(mode,session.player,aim ? {...direction,target:aim} : direction,solid,credit,option.body.id))
      return false;
    session.faceLock();
    if(mode==='throw'){session.actions.spellPose();session.motion.cast(.28);}
    else session.actions.startKick();
    session.motion.recover(KICK_SECONDS);
    present(()=>session.audio.play('dash'));
    return true;
  }

  function executeSkill(id: ActiveSkillId, target: Monster | null, gustDirection?: PendingSkill['gustDirection']): void {
    // Changing weapons during windup cannot discharge a locked technique.
    // Interruption never pays back the already accepted cast or restarts it.
    if (ACTIVE_SKILL_BY_ID[id].families && !session.activeSkillUnlocked(id)) return;
    if(isPattern(id)){
      const p=session.player, scene=session.sceneGeneration(), def=ACTIVE_SKILL_BY_ID[id];
      const solid=session.activeCollision().isSolidAt;
      const plan=resonanceStrike(id,p,target,session.activeMonsters(),session.equipment.kit,session.skillRank(id),
        (a,b)=>clearStrike(a,b,solid));
      const practice=practiceAction('spell');
      for(const h of plan.hits){
        if(scene!==session.sceneGeneration()||p.hp<=0)return;
        if(h.target.dead)continue;
        session.damageMonster(h.target,h.damage,'skill',{kb:h.kb,stun:h.stun,color:def.color,practice});
      }
      if(scene!==session.sceneGeneration()||session.suppressImpacts)return;
      present(()=>{
        session.audio.play('heavy');
        for(const {from,to,radius,kind} of plan.marks){
          session.spawnSlashArc(from.x,from.y,Math.atan2(to.y-from.y,to.x-from.x),radius,Math.PI*2,def.color,'#fffde6',.35,kind);
        }
        if(!plan.hits.length)session.spawnSlashArc(p.x,p.y,0,14,6.28,def.color,def.color,.2,'ring');
        else {
          const {coat,trousers}=plan.proc;
          if(coat)session.spawnSlashArc(p.x,p.y-13,0,16,6.28,def.color,'#ffdf85',.38,'burst');
          if(trousers)session.spawnSlashArc(p.x,p.y,0,20,5,def.color,'#d1fffb',.42,'arc',true);
          const names=[coat&&patterns[id].coat,trousers&&patterns[id].legs].filter(Boolean);
          if(names.length||plan.pair)session.addFloater(p.x,p.y-48,(plan.pair?'共鸣 ':'')+names.join('·'),def.color);
        }
      });
      return;
    }
    switch (id) {
      case 'stone': {
        const credit={owner:session.physicsOwner,practice:practiceAction('spell')};
        if(session.physics.launch('stone',session.player,propAim(target),credit,session.physicsOwner))
          present(()=>session.audio.play('scroll'));
        break;
      }
      case 'fire':
        session.castFireball(ACTIVE_SKILL_BY_ID[id].presentation);
        break;
      case 'rewrite':
        session.executeRewrite();
        break;
      case 'jump_slash':
        session.startJumpSlash(target);
        break;
      case 'starlight':
        session.executeStarlight();
        break;
      case 'gust':
        session.startGust(gustDirection);
        break;
      case 'frost':
        session.executeFrost();
        break;
      case 'crescent':
        session.executeCrescent();
        break;
    }
  }

  /** 像素改写（6 MP）：一格像素屏障挡下一次伤害 + 定身附近小怪 + 清除附近敌方弹道 */
  function executeRewrite(): void {
    const p = session.player;
    session.progression?.training.begin('barrier',practiceAction('spell'));
    session.motion.barrier(session.rewriteBarrierDur());
    const stun = session.rewriteStunDur();
    let stunned = 0;
    for (const m of distinctTargets(session.activeMonsters())) {
      const impact = rewriteImpact(p, m, m.kind === 'goblin_king', session.skills.rewrite, stun);
      if (!impact) continue;
      if (!session.entities.monsterActions(m)?.rewrite(impact.stun, impact.interrupt)) continue;
      stunned++;
    }
    let cleared = 0;
    session.flight.retain((pr) => {
      if (rewriteClears(p, pr, pr.owner === 'enemy')) {
        present(() => session.particles.cancelTrail(pr));
        cleared++;
        return false;
      }
      return true;
    });
    session.story.tryRewrite();
    present(() => spawnRewriteRing(session.particles, p, session.lowDetail));
    present(() => session.spawnSlashArc(p.x, p.y - 10, 0, 30, Math.PI * 2, '#c9b8ff', '#7fe7ff', 0.32, 'ring'));
    present(() => session.addFloater(p.x, p.y - 44, '像素改写！', '#e0d4ff'));
    present(() => session.addToast(
      `像素改写：屏障就绪${stunned > 0 ? ` · 定身 ${stunned} 个目标` : ''}${cleared > 0 ? ` · 清除 ${cleared} 发弹道` : ''}`,
      '#c9b8ff',
    ));
    present(() => session.audio.play('scroll'));
    present(() => session.audio.play('fireball'));
  }
  return { canUseProp, useProp, castSkill, stepBonus, rewriteStunDur, rewriteBarrierDur, rewriteCdDur, addHitstop, handleCombatInputs, pressAttack, tryActiveSkill, executeSkill, executeRewrite };
}
