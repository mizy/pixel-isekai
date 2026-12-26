import type { Monster } from '../../data';
import { DIR_VEC } from '../../data';
import { COMBO_BASE, COMBO_CANCEL_GRACE } from './rules';
import type { PlayState } from './state';

export function createSkillPhases(
  session: Pick<
    PlayState,
    | 'player'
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
  /** 跳斩：短位移跃起 → 落地范围横斩（击退 + 踉跄 + 重顿帧） */
  function startJumpSlash(target: Monster | null): void {
    const p = session.player;
    const def = session.weaponDef();
    const rank = session.skillRank('jump_slash');
    const aim = session.aimVec();
    const maxDist = 58 + rank * 10;
    let tx = p.x + aim.x * maxDist;
    let ty = p.y + aim.y * maxDist;
    const t = target && !target.dead ? target : session.lockTarget;
    if (t && !t.dead) {
      const d = Math.hypot(t.x - p.x, session.monsterCenterY(t) - (p.y - 10));
      const land = Math.max(0, Math.min(maxDist, d - 20));
      tx = p.x + aim.x * land;
      ty = p.y + aim.y * land;
    }
    session.jump = {
      t: 0.2,
      total: 0.2,
      sx: p.x,
      sy: p.y,
      tx,
      ty,
      dmg: Math.max(1, Math.round(10 + (def?.atkBonus ?? 0) + Math.floor((p.level - 1) / 2) + rank * 3)),
      radius: 36 + rank * 4,
      color: def?.color ?? '#ffd27a',
      accent: def?.accent ?? '#7fe7ff',
    };
    p.invulnT = Math.max(p.invulnT, 0.45);
    p.attackT = 0;
    p.attackElapsed = 0;
    p.attackHitDone = true;
    session.audio.play('jump');
    session.addFloater(p.x, p.y - 42, '跳斩！', session.jump.color);
  }

  function landJumpSlash(): void {
    const p = session.player;
    const j = session.jump;
    if (!j) return;
    session.jump = null;
    const dx = j.tx - p.x;
    const dy = j.ty - p.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6));
    for (let i = 0; i < steps; i++) session.activeCollision().moveWithCollision(p, dx / steps, dy / steps, 5);
    const cx = p.x;
    const cy = p.y - 10;
    let hits = 0;
    for (const m of session.activeMonsters()) {
      if (m.dead) continue;
      const isBoss = m.kind === 'goblin_king';
      const d = Math.hypot(m.x - cx, session.monsterCenterY(m) - cy);
      if (d < j.radius + (isBoss ? 18 : 6)) {
        session.damageMonster(m, j.dmg, 'skill', {
          kb: 12 + session.skillRank('jump_slash') * 2,
          stun: 0.45,
          heavy: true,
          color: j.color,
        });
        hits++;
      }
    }
    session.spawnSlashArc(
      cx,
      cy,
      Math.atan2(dy, dx),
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
    session.player.recoverT = 0.16;
  }

  /** 星辉护体：护盾挡一次伤害 + 星辉震荡击退周围魔物 */
  function executeStarlight(): void {
    const p = session.player;
    const rank = session.skillRank('starlight');
    p.starlightT = 5 + rank * 0.8;
    p.starlightCharges = 1 + (rank >= 2 ? 1 : 0);
    const dmg = 6 + rank * 3 + Math.floor((p.level - 1) / 2);
    const radius = 52 + rank * 5;
    let hits = 0;
    for (const m of session.activeMonsters()) {
      if (m.dead) continue;
      const isBoss = m.kind === 'goblin_king';
      const d = Math.hypot(m.x - p.x, session.monsterCenterY(m) - (p.y - 10));
      if (d < radius + (isBoss ? 16 : 0)) {
        session.damageMonster(m, dmg, 'skill', { kb: 14, stun: 0.35, color: '#9be6ff' });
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
    const speed = 520 + rank * 30;
    session.dash = {
      t: 0.15 + rank * 0.01,
      vx: aim.x * speed,
      vy: aim.y * speed,
      dmg: 5 + rank * 2 + Math.floor((p.level - 1) / 2),
      color: '#a6ffd0',
      hit: new Set<Monster>(),
    };
    p.invulnT = Math.max(p.invulnT, 0.36);
    p.attackT = 0;
    p.attackElapsed = 0;
    p.attackHitDone = true;
    session.audio.play('dash');
  }

  /** 月牙斩：大范围扇形斩击（范围剑技） */
  function executeCrescent(): void {
    const p = session.player;
    const def = session.weaponDef();
    const rank = session.skillRank('crescent');
    const aim = session.aimVec();
    const radius = 56 + rank * 6;
    const dmg = Math.max(1, Math.round(11 + (def?.atkBonus ?? 0) + Math.floor((p.level - 1) / 2) + rank * 4));
    const cx = p.x;
    const cy = p.y - 10;
    let hits = 0;
    for (const m of session.activeMonsters()) {
      if (m.dead) continue;
      const dx = m.x - cx;
      const dy = session.monsterCenterY(m) - cy;
      const d = Math.hypot(dx, dy);
      const dot = d > 0 ? (dx * aim.x + dy * aim.y) / d : 1;
      const isBoss = m.kind === 'goblin_king';
      if (d < radius + (isBoss ? 18 : 6) && (dot > -0.35 || d < 22)) {
        session.damageMonster(m, dmg, 'skill', {
          kb: 16 * (def?.knockback ?? 1),
          stun: 0.5,
          heavy: true,
          color: '#bfe9ff',
        });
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
      ps.t -= dt;
      if (ps.t <= 0) {
        session.pendingSkill = null;
        session.executeSkill(ps.id, ps.target);
        p.recoverT = ps.recover;
      }
    }

    if (session.jump) {
      session.jump.t -= dt;
      if (session.jump.t <= 0) session.landJumpSlash();
    }

    if (session.dash) {
      const d = session.dash;
      d.t -= dt;
      session.activeCollision().moveWithCollision(p, d.vx * dt, d.vy * dt, 5);
      for (const m of session.activeMonsters()) {
        if (m.dead || d.hit.has(m)) continue;
        const isBoss = m.kind === 'goblin_king';
        if (Math.hypot(m.x - p.x, session.monsterCenterY(m) - (p.y - 10)) < (isBoss ? 34 : 24)) {
          d.hit.add(m);
          session.damageMonster(m, d.dmg, 'skill', { kb: 5, color: d.color });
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
      if (d.t <= 0) session.dash = null;
    }

    if (p.attackT > 0) {
      p.attackElapsed += dt;
      const def = session.weaponDef();
      const base = COMBO_BASE[p.attackStage] ?? COMBO_BASE[0];
      if (!p.attackHitDone && def) {
        const [fx, fy] = DIR_VEC[p.dir];
        const lunge = base.lunge * 8 * def.speed * dt;
        session.activeCollision().moveWithCollision(p, fx * lunge, fy * lunge, 5);
      }
      if (!p.attackHitDone && p.attackElapsed >= p.attackHitAt) {
        p.attackHitDone = true;
        session.applySwordHit();
      }
      if (
        session.jBuffered &&
        session.equipment.sword &&
        p.attackHitDone &&
        p.attackElapsed >= p.attackHitAt + COMBO_CANCEL_GRACE
      ) {
        session.jBuffered = false;
        session.startSwing();
      }
    } else if (
      session.jBuffered &&
      session.equipment.sword &&
      p.attackCd <= 0 &&
      p.recoverT <= 0 &&
      !session.pendingSkill &&
      !session.jump &&
      !session.dash
    ) {
      session.jBuffered = false;
      session.startSwing();
    }
  }
  return { startJumpSlash, landJumpSlash, executeStarlight, startGust, executeCrescent, updateCombat };
}
