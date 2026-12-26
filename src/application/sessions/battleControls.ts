import type { Monster } from '../../data';
import {
  ACTIVE_SKILL_BY_ID,
  COLOR,
  DEFAULT_SKILL_SLOTS,
  DIR_VEC,
  SKILL_SLOT_KEYS,
  type ActiveSkillId,
} from '../../data';
import {
  LOCK_CANCEL_RANGE,
  LOCK_HOLD,
  LOCK_RANGE,
  LOCK_SWITCH_WEIGHT,
  REWRITE_CD,
  SlashArcFx,
  dirFromVec,
} from './rules';
import type { PlayState } from './state';

export function createBattleControls(
  session: Pick<
    PlayState,
    | 'inDungeon'
    | 'dungeon'
    | 'monsters'
    | 'world'
    | 'skills'
    | 'hitstopT'
    | 'shakeMag'
    | 'shakeT'
    | 'time'
    | 'arcFx'
    | 'player'
    | 'activeMonsters'
    | 'lockTarget'
    | 'monsterCenterY'
    | 'lockT'
    | 'audio'
    | 'pressed'
    | 'pressAttack'
    | 'tryActiveSkill'
    | 'skillSlots'
    | 'equipment'
    | 'weaponDef'
    | 'jBuffered'
    | 'addFloater'
    | 'addToast'
    | 'pendingSkill'
    | 'jump'
    | 'dash'
    | 'startSwing'
    | 'activeSkillUnlocked'
    | 'skillCooldown'
    | 'faceLock'
    | 'castFireball'
    | 'executeRewrite'
    | 'startJumpSlash'
    | 'executeStarlight'
    | 'startGust'
    | 'executeCrescent'
    | 'rewriteBarrierDur'
    | 'rewriteStunDur'
    | 'projectiles'
    | 'particles'
    | 'spawnSlashArc'
    | 'flags'
  >,
) {
  // ---------- 探索 / 战斗 ----------
  function activeMonsters(): Monster[] {
    return session.inDungeon && session.dungeon ? session.dungeon.monsters : session.monsters;
  }

  function activeCollision(): {
    moveWithCollision: (e: { x: number; y: number }, dx: number, dy: number, r: number) => void;
    isSolidAt: (x: number, y: number) => boolean;
  } {
    return session.inDungeon && session.dungeon ? session.dungeon.data : session.world;
  }

  function stepBonus(): number {
    return session.skills.step * 0.06;
  }

  function rewriteStunDur(): number {
    return 2.2 + session.skills.rewrite * 0.4;
  }

  function rewriteBarrierDur(): number {
    return 4 + session.skills.rewrite * 0.4;
  }

  function rewriteCdDur(): number {
    return Math.max(3, REWRITE_CD - session.skills.rewrite * 0.6);
  }

  // ---------- v1.6 战斗：自动锁定 / 3 段连击 / 3 技能槽 / 打击反馈 ----------

  function addHitstop(sec: number, stagger = 0): void {
    session.hitstopT = Math.max(session.hitstopT, Math.min(0.05, (sec + stagger) * 0.48));
  }

  function addShake(mag: number, sec: number): void {
    session.shakeMag = Math.max(session.shakeMag, mag);
    session.shakeT = Math.max(session.shakeT, sec);
  }

  function shakeOffset(): { x: number; y: number } {
    if (session.shakeT <= 0 || session.shakeMag <= 0) return { x: 0, y: 0 };
    const k = Math.min(1, session.shakeT * 12);
    return {
      x: Math.round(Math.sin(session.time * 91) * session.shakeMag * k),
      y: Math.round(Math.cos(session.time * 73) * session.shakeMag * 0.7 * k),
    };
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
    return m.y - (m.kind === 'goblin_king' ? 20 : 8);
  }

  /** 自动锁定：最近目标优先 + 当前目标滞回 + 1.25s 锁定时长，离远/死亡自动取消 */
  function updateAutoLock(dt: number): void {
    const p = session.player;
    const monsters = session.activeMonsters();
    if (session.lockTarget) {
      const lt = session.lockTarget;
      const d = Math.hypot(lt.x - p.x, session.monsterCenterY(lt) - (p.y - 10));
      if (lt.dead || monsters.indexOf(lt) < 0 || d > LOCK_CANCEL_RANGE) {
        session.lockTarget = null;
        session.lockT = 0;
      }
    }
    session.lockT = Math.max(0, session.lockT - dt);
    if (session.lockTarget && session.lockT > 0) return;
    let best: Monster | null = null;
    let bestScore = Infinity;
    const [fx, fy] = DIR_VEC[p.dir];
    for (const m of monsters) {
      if (m.dead) continue;
      const dx = m.x - p.x;
      const dy = session.monsterCenterY(m) - (p.y - 10);
      const d = Math.hypot(dx, dy);
      if (d > LOCK_RANGE) continue;
      const dot = d > 0 ? (dx * fx + dy * fy) / d : 1;
      let score = d;
      if (m === session.lockTarget) score -= LOCK_SWITCH_WEIGHT;
      if (dot > 0.35) score -= 10;
      if (m.elite) score -= 6;
      if (score < bestScore) {
        bestScore = score;
        best = m;
      }
    }
    if (best && best !== session.lockTarget) {
      session.lockTarget = best;
      session.lockT = LOCK_HOLD;
      session.audio.play('lock');
    } else if (!best) {
      session.lockTarget = null;
    }
  }

  /** 当前瞄准向量：优先锁定目标（技能/普攻自动对准），无目标时按朝向 */
  function aimVec(): { x: number; y: number; hasTarget: boolean } {
    const p = session.player;
    const t = session.lockTarget;
    if (t && !t.dead) {
      const dx = t.x - p.x;
      const dy = session.monsterCenterY(t) - (p.y - 10);
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < LOCK_CANCEL_RANGE + 40) return { x: dx / d, y: dy / d, hasTarget: true };
    }
    const [fx, fy] = DIR_VEC[p.dir];
    return { x: fx, y: fy, hasTarget: false };
  }

  function faceLock(): void {
    const t = session.lockTarget;
    if (!t || t.dead) return;
    const dx = t.x - session.player.x;
    const dy = session.monsterCenterY(t) - (session.player.y - 10);
    if (Math.hypot(dx, dy) < LOCK_CANCEL_RANGE + 40) session.player.dir = dirFromVec(dx, dy);
  }

  /** J 普攻 / K·L·U 技能槽输入（主世界与地牢共用；技能键跟随当前槽位） */
  function handleCombatInputs(): void {
    if (session.pressed('j')) session.pressAttack();
    for (let i = 0; i < 3; i++) {
      if (session.pressed(SKILL_SLOT_KEYS[i]))
        session.tryActiveSkill(session.skillSlots[i] ?? DEFAULT_SKILL_SLOTS[i]!, i);
    }
  }

  function pressAttack(): void {
    const p = session.player;
    if (!session.equipment.sword || !session.weaponDef()) {
      session.jBuffered = false;
      session.addFloater(p.x, p.y - 36, '手里没家伙', '#ffd98a');
      session.addToast('手里没家伙——先去铁匠铺找格伦（学徒短剑 12 金币）。', COLOR.gold);
      session.audio.play('menu');
      return;
    }
    if (p.attackT > 0 || session.pendingSkill || session.jump || session.dash || p.recoverT > 0) {
      // 连段/收招窗口内先缓冲，命中后立即接下一段（取消后摇）
      session.jBuffered = true;
      return;
    }
    if (p.attackCd > 0) {
      if (p.attackCd <= 0.18) session.jBuffered = true;
      else session.addFloater(p.x, p.y - 36, '挥剑冷却中', '#c9d2e8');
      return;
    }
    session.startSwing();
  }

  /** 主动技能槽入口：校验解锁 / 冷却 / MP，普攻可取消接技能 */
  function tryActiveSkill(id: ActiveSkillId, slot: number): void {
    const p = session.player;
    const def = ACTIVE_SKILL_BY_ID[id];
    if (!def) return;
    if (!session.activeSkillUnlocked(id)) {
      if (id === 'fire') {
        session.addFloater(p.x, p.y - 38, '不会魔法', '#c9b8ff');
        session.addToast('还没学过魔法——去星辉魔法塔找露娜。', '#c9b8ff');
      } else if (id === 'rewrite') {
        session.addFloater(p.x, p.y - 38, '尚未领悟像素改写（找艾拉）', '#c9b8ff');
        session.addToast('像素改写：在西北遗迹拜访艾拉后解锁', '#c9b8ff');
      } else {
        session.addFloater(p.x, p.y - 38, `${def.name}未解锁`, '#ffd98a');
        session.addToast(`${def.name}：${def.unlockHint}`, COLOR.gold);
      }
      session.audio.play('menu');
      return;
    }
    if (session.pendingSkill || session.jump || session.dash) {
      session.addFloater(p.x, p.y - 36, '动作中', '#c9d2e8');
      return;
    }
    if (p.recoverT > 0) {
      session.addFloater(p.x, p.y - 36, '收招中', '#c9d2e8');
      return;
    }
    const cd = p.skillCd[id] ?? 0;
    if (cd > 0) {
      session.addFloater(p.x, p.y - 36, `${def.name}冷却 ${cd.toFixed(1)}s`, def.color);
      session.audio.play('menu');
      return;
    }
    if (p.mp < def.mp) {
      session.addFloater(p.x, p.y - 36, '魔力不足', '#8fb6ff');
      session.audio.play('menu');
      return;
    }
    // 普攻取消接技能：清掉挥砍/后摇，立即进入技能前摇
    if (p.attackT > 0) {
      p.attackT = 0;
      p.attackElapsed = 0;
      p.attackHitDone = true;
      session.jBuffered = false;
    }
    p.mp -= def.mp;
    const cdDur = session.skillCooldown(id);
    p.skillCd[id] = cdDur;
    if (id === 'fire') p.castCd = cdDur;
    if (id === 'rewrite') p.rewriteCd = cdDur;
    session.faceLock();
    session.pendingSkill = {
      id,
      t: def.windup,
      windup: def.windup,
      recover: def.recover,
      target: session.lockTarget,
    };
    if (id === 'fire' || id === 'rewrite') p.castT = 0.34;
    void slot;
  }

  function executeSkill(id: ActiveSkillId, target: Monster | null): void {
    switch (id) {
      case 'fire':
        session.castFireball();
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
        session.startGust();
        break;
      case 'crescent':
        session.executeCrescent();
        break;
    }
  }

  /** 像素改写（6 MP）：一格像素屏障挡下一次伤害 + 定身附近小怪 + 清除附近敌方弹道 */
  function executeRewrite(): void {
    const p = session.player;
    p.barrierT = session.rewriteBarrierDur();
    const stun = session.rewriteStunDur();
    let stunned = 0;
    for (const m of session.activeMonsters()) {
      if (m.dead) continue;
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (m.kind === 'goblin_king') {
        if (d < 120) {
          m.stunT = Math.max(m.stunT ?? 0, 0.9 + session.skills.rewrite * 0.2);
          m.bossTelegraph = 0;
          m.bossMove = null;
          stunned++;
        }
      } else if (d < 68 + session.skills.rewrite * 6) {
        m.stunT = Math.max(m.stunT ?? 0, stun);
        stunned++;
      }
    }
    let cleared = 0;
    session.projectiles = session.projectiles.filter((pr) => {
      if (pr.owner === 'enemy' && Math.hypot(pr.x - p.x, pr.y - (p.y - 10)) < 90) {
        cleared++;
        return false;
      }
      return true;
    });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      session.particles.spawn({
        x: p.x + Math.cos(a) * 22,
        y: p.y - 10 + Math.sin(a) * 16,
        vx: Math.cos(a) * 30,
        vy: Math.sin(a) * 22 - 8,
        life: 0.5,
        maxLife: 0.5,
        color: i % 2 === 0 ? '#c9b8ff' : '#7fe7ff',
        size: 3,
        gravity: 0,
      });
    }
    session.spawnSlashArc(p.x, p.y - 10, 0, 30, Math.PI * 2, '#c9b8ff', '#7fe7ff', 0.32, 'ring');
    session.addFloater(p.x, p.y - 44, '像素改写！', '#e0d4ff');
    session.addToast(
      `像素改写：屏障就绪${stunned > 0 ? ` · 定身 ${stunned} 个目标` : ''}${cleared > 0 ? ` · 清除 ${cleared} 发弹道` : ''}`,
      '#c9b8ff',
    );
    session.flags.rewriteTried = true;
    session.audio.play('scroll');
    session.audio.play('fireball');
  }
  return {
    activeMonsters,
    activeCollision,
    stepBonus,
    rewriteStunDur,
    rewriteBarrierDur,
    rewriteCdDur,
    addHitstop,
    addShake,
    shakeOffset,
    spawnSlashArc,
    monsterCenterY,
    updateAutoLock,
    aimVec,
    faceLock,
    handleCombatInputs,
    pressAttack,
    tryActiveSkill,
    executeSkill,
    executeRewrite,
  };
}
