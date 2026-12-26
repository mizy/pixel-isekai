import {
  canChainSwing, distinctTargets, inSkillArea, interruptSwing, jumpApproach, jumpImpact, JUMP_RECOVERY,
  liveTarget,
  planCrescent, planGust, planJumpSlash, planStarlight, stepGust, stepSkillTimer,
  swordHitDue, swingLunge,
} from '../../combat';
import type { Monster } from '../../data';
import { DIR_VEC } from '../../data';
import { COMBO_BASE, COMBO_CANCEL_GRACE } from './rules';
import type { PlayState } from './state';

export function createSkillPhases(
  session: Pick<
    PlayState,
    | 'player'
    | 'motion'
    | 'weaponDef'
    | 'skillRank'
    | 'aimVec'
    | 'lockTarget'
    | 'monsterCenterY'
    | 'jump'
    | 'audio'
    | 'addFloater'
    | 'activeCollision'
    | 'activeMonsters'
    | 'damageMonster'
    | 'spawnSlashArc'
    | 'burst'
    | 'addHitstop'
    | 'addShake'
    | 'addToast'
    | 'dash'
    | 'updateAutoLock'
    | 'pendingSkill'
    | 'executeSkill'
    | 'landJumpSlash'
    | 'rng'
    | 'particles'
    | 'applySwordHit'
    | 'jBuffered'
    | 'equipment'
    | 'startSwing'
  >,
) {
  function candidate(m: Monster) {
    return { x: m.x, centerY: session.monsterCenterY(m), boss: m.kind === 'goblin_king' };
  }

  /** 跳斩：短位移跃起 → 落地范围横斩（击退 + 踉跄 + 重顿帧） */
  function startJumpSlash(target: Monster | null): void {
    const p = session.player;
    const def = session.weaponDef();
    const rank = session.skillRank('jump_slash');
    const aim = session.aimVec();
    const t = liveTarget(target) ?? liveTarget(session.lockTarget);
    const plan = planJumpSlash(
      { x: p.x, y: p.y }, { x: aim.x, y: aim.y }, t ? candidate(t) : null,
      { rank, level: p.level, atkBonus: def?.atkBonus ?? 0 },
    );
    session.jump = {
      ...plan,
      color: def?.color ?? '#ffd27a',
      accent: def?.accent ?? '#7fe7ff',
    };
    session.motion.interrupt(interruptSwing('jump_slash', p.invulnT).invulnT);
    session.audio.play('jump');
    session.addFloater(p.x, p.y - 42, '跳斩！', session.jump.color);
  }

  function landJumpSlash(): void {
    const p = session.player;
    const j = session.jump;
    if (!j) return;
    session.jump = null;
    const { steps, stepX, stepY, angle } = jumpApproach({ x: p.x, y: p.y }, { x: j.tx, y: j.ty });
    for (let i = 0; i < steps; i++) session.motion.displace(session.activeCollision(), stepX, stepY, 5);
    const cx = p.x;
    const cy = p.y - 10;
    let hits = 0;
    for (const m of distinctTargets(session.activeMonsters())) {
      if (inSkillArea({ kind: 'jump_slash', radius: j.radius }, { x: cx, y: cy }, candidate(m))) {
        session.damageMonster(m, j.dmg, 'skill', {
          ...jumpImpact(session.skillRank('jump_slash')),
          color: j.color,
        });
        hits++;
      }
    }
    session.spawnSlashArc(
      cx,
      cy,
      angle,
      j.radius + 8,
      Math.PI * 2,
      j.color,
      j.accent,
      0.32,
      'ring',
    );
    session.burst(cx, cy + 6, j.accent, hits > 0 ? 18 : 10);
    session.addHitstop(hits > 0 ? 0.07 : 0.03, 0.008);
    session.addShake(hits > 0 ? 5 : 2.5, 0.2);
    session.audio.play('land');
    session.motion.recover(JUMP_RECOVERY);
  }

  /** 星辉护体：护盾挡一次伤害 + 星辉震荡击退周围魔物 */
  function executeStarlight(): void {
    const p = session.player;
    const rank = session.skillRank('starlight');
    const { duration, charges, dmg, radius, impact } = planStarlight(rank, p.level);
    session.motion.starlight(duration, charges);
    let hits = 0;
    for (const m of distinctTargets(session.activeMonsters())) {
      if (inSkillArea({ kind: 'starlight', radius }, { x: p.x, y: p.y - 10 }, candidate(m))) {
        session.damageMonster(m, dmg, 'skill', { ...impact, color: '#9be6ff' });
        hits++;
      }
    }
    session.spawnSlashArc(p.x, p.y - 10, 0, radius, Math.PI * 2, '#9be6ff', '#e8fbff', 0.36, 'ring');
    session.burst(p.x, p.y - 14, '#9be6ff', 16);
    session.addHitstop(0.03, 0);
    session.addShake(3, 0.14);
    session.addFloater(p.x, p.y - 44, '星辉护体！', '#bfeeff');
    session.addToast(`星辉护体：护盾 ${p.starlightCharges} 层 · 震退 ${hits} 个目标`, '#9be6ff');
    session.audio.play('shield');
  }

  /** 疾风步：向目标方向疾冲，穿过的魔物受击 */
  function startGust(): void {
    const p = session.player;
    const rank = session.skillRank('gust');
    const aim = session.aimVec();
    session.dash = {
      ...planGust({ x: aim.x, y: aim.y }, rank, p.level),
      color: '#a6ffd0',
      hit: new Set<Monster>(),
    };
    session.motion.interrupt(interruptSwing('gust', p.invulnT).invulnT);
    session.audio.play('dash');
  }

  /** 月牙斩：大范围扇形斩击（范围剑技） */
  function executeCrescent(): void {
    const p = session.player;
    const def = session.weaponDef();
    const rank = session.skillRank('crescent');
    const aim = session.aimVec();
    const { radius, dmg, impact } = planCrescent(
      { rank, level: p.level, atkBonus: def?.atkBonus ?? 0 }, def?.knockback ?? 1,
    );
    const area = { kind: 'crescent', radius, aim: { x: aim.x, y: aim.y } } as const;
    const cx = p.x;
    const cy = p.y - 10;
    let hits = 0;
    for (const m of distinctTargets(session.activeMonsters())) {
      if (inSkillArea(area, { x: cx, y: cy }, candidate(m))) {
        session.damageMonster(m, dmg, 'skill', { ...impact, color: '#bfe9ff' });
        hits++;
      }
    }
    session.spawnSlashArc(cx, cy, Math.atan2(aim.y, aim.x), radius, 3.6, '#bfe9ff', '#7fe7ff', 0.34, 'arc');
    session.burst(cx + aim.x * 28, cy + aim.y * 24, '#dff6ff', hits > 0 ? 14 : 6);
    session.addHitstop(hits > 0 ? 0.06 : 0.025, 0.006);
    session.addShake(hits > 0 ? 4 : 1.5, 0.18);
    session.audio.play('swing3');
    if (hits > 0) session.audio.play('heavy');
    session.addFloater(p.x, p.y - 44, '月牙斩！', '#dff6ff');
  }

  /** 每帧战斗推进：技能前摇判定/后摇、3 段连击判定与输入缓冲、跳斩/疾冲位移、自动锁定 */
  function updateCombat(dt: number): void {
    const p = session.player;
    session.updateAutoLock(dt);

    if (session.pendingSkill) {
      const ps = session.pendingSkill;
      const timer = stepSkillTimer(ps.t, dt);
      ps.t = timer.remaining;
      if (timer.due) {
        session.pendingSkill = null;
        session.executeSkill(ps.id, ps.target);
        session.motion.recover(ps.recover);
      }
    }

    if (session.jump) {
      const timer = stepSkillTimer(session.jump.t, dt);
      session.jump.t = timer.remaining;
      if (timer.due) session.landJumpSlash();
    }

    if (session.dash) {
      const d = session.dash;
      const step = stepGust({ t: d.t, vx: d.vx, vy: d.vy }, dt);
      d.t = step.remaining;
      session.motion.displace(session.activeCollision(), step.dx, step.dy, 5);
      for (const m of session.activeMonsters()) {
        if (m.dead || d.hit.has(m)) continue;
        if (inSkillArea({ kind: 'gust' }, { x: p.x, y: p.y - 10 }, candidate(m))) {
          d.hit.add(m);
          session.damageMonster(m, d.dmg, 'skill', { kb: step.kb, color: d.color });
          session.burst(p.x, p.y - 12, d.color, 8);
        }
      }
      if (session.rng.effects() < 0.7) {
        session.particles.spawn({
          x: p.x + (session.rng.effects() - 0.5) * 6,
          y: p.y - 12 + (session.rng.effects() - 0.5) * 8,
          vx: -d.vx * 0.05,
          vy: -d.vy * 0.05,
          life: 0.22,
          maxLife: 0.22,
          color: d.color,
          size: 3,
          gravity: 0,
        });
      }
      if (step.due) session.dash = null;
    }

    if (p.attackT > 0) {
      session.motion.advanceSwing(dt);
      const def = session.weaponDef();
      const base = COMBO_BASE[p.attackStage] ?? COMBO_BASE[0];
      if (!p.attackHitDone && def) {
        const [fx, fy] = DIR_VEC[p.dir];
        const lunge = swingLunge(base.lunge, def.speed, dt);
        session.motion.displace(session.activeCollision(), fx * lunge, fy * lunge, 5);
      }
      const timing = () => ({ elapsed: p.attackElapsed, hitAt: p.attackHitAt, hitDone: p.attackHitDone });
      if (swordHitDue(timing())) {
        session.motion.markHit();
        session.applySwordHit();
      }
      if (
        session.jBuffered &&
        session.equipment.sword &&
        canChainSwing({ active: true, swing: timing(), grace: COMBO_CANCEL_GRACE })
      ) {
        session.jBuffered = false;
        session.startSwing();
      }
    } else if (
      session.jBuffered &&
      session.equipment.sword &&
      canChainSwing({
        active: false, cooldown: p.attackCd, recovery: p.recoverT,
        skillBusy: Boolean(session.pendingSkill || session.jump || session.dash),
      })
    ) {
      session.jBuffered = false;
      session.startSwing();
    }
  }
  return { startJumpSlash, landJumpSlash, executeStarlight, startGust, executeCrescent, updateCombat };
}
