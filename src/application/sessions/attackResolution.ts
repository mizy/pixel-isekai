import { createProjectileSweep } from '../../combat';
import type { Projectile } from '../../data';
import { COMBO_BASE } from './rules';
import type { PlayState } from './state';

export function createAttackResolution(
  session: Pick<
    PlayState,
    | 'entities'
    | 'activeMonsters'
    | 'activeCollision'
    | 'player'
    | 'projectiles'
    | 'monsterCenterY'
    | 'particles'
    | 'rng'
    | 'addFloater'
    | 'burst'
    | 'audio'
    | 'damagePlayer'
    | 'damageMonster'
    | 'fireballDamage'
    | 'combatEvents'
    | 'monsterId'
    | 'weaponDef'
    | 'aimVec'
    | 'spawnSlashArc'
    | 'swordDamage'
    | 'comboHits'
    | 'addHitstop'
    | 'addShake'
    | 'lockTarget'
    | 'monsterIds'
    | 'nextMonsterId'
    | 'projectileIds'
    | 'nextProjectileId'
  >,
) {
  const sweep = createProjectileSweep(monsterId);
  const indexed = new Map<number, PlayState['monsters'][number]>();
  function updateProjectiles(dt: number): void {
    if (!session.projectiles.length) return;
    const remain: Projectile[] = [];
    const monsters = session.activeMonsters();
    indexed.clear();
    sweep.index(monsters);
    for (const m of monsters) if (!m.dead) indexed.set(monsterId(m), m);
    const valid = (id: number) => indexed.get(id)?.dead === false;
    const solid = session.activeCollision().isSolidAt;
    const p = session.player;
    for (const pr of session.projectiles) {
      pr.life -= dt;
      // 玩家火球轻微追踪自动锁定目标（避免朝向差一点打空）
      if (pr.owner === 'player' && pr.target && !pr.target.dead) {
        const ty = session.monsterCenterY(pr.target);
        const dx = pr.target.x - pr.x;
        const dy = ty - pr.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.hypot(pr.vx, pr.vy) || 1;
        const blend = Math.min(1, dt * 7);
        pr.vx += ((dx / d) * sp - pr.vx) * blend;
        pr.vy += ((dy / d) * sp - pr.vy) * blend;
        const nsp = Math.hypot(pr.vx, pr.vy) || 1;
        pr.vx = (pr.vx / nsp) * sp;
        pr.vy = (pr.vy / nsp) * sp;
      }
      const start = { x: pr.x, y: pr.y };
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.trail -= dt;
      if (pr.trail <= 0) {
        pr.trail = 0.03;
        session.particles.spawn({
          x: pr.x + (session.rng.effects() - 0.5) * 4,
          y: pr.y + (session.rng.effects() - 0.5) * 4,
          vx: -pr.vx * 0.06,
          vy: -pr.vy * 0.06 - 4,
          life: 0.28,
          maxLife: 0.28,
          color:
            pr.owner === 'enemy'
              ? session.rng.effects() < 0.5
                ? '#ff5fd2'
                : '#b58cff'
              : session.rng.effects() < 0.5
                ? '#ffb066'
                : '#7fe7ff',
          size: 2,
          gravity: 0,
        });
      }
      const hit = sweep.trace(start, pr, pr.owner === 'enemy' ? p : null, valid, solid);
      if (hit) {
        pr.x = hit.x;
        pr.y = hit.y;
      }
      if (hit?.kind === 'actor') {
        if (pr.owner === 'enemy') {
          if (p.barrierT > 0) {
            p.barrierT = 0;
            p.invulnT = Math.max(p.invulnT, 0.7);
            session.addFloater(p.x, p.y - 38, '屏障抵消！', '#c9b8ff');
            session.burst(pr.x, pr.y, '#c9b8ff', 10);
            session.audio.play('explode');
          } else {
            session.damagePlayer(pr.dmg ?? 8, null);
            session.burst(pr.x, pr.y, '#ff8b92', 8);
          }
        } else {
          const target = indexed.get(hit.id);
          if (target)
            session.combatEvents.resolveFire(
              pr,
              target,
              { x: pr.x, y: pr.y },
              session.fireballDamage(),
              pr.crit === true,
            );
        }
      }
      if (hit || pr.life <= 0) {
        session.burst(pr.x, pr.y, pr.owner === 'enemy' ? '#c9b8ff' : '#ffb066', 10);
        session.audio.play('explode');
        continue;
      }
      remain.push(pr);
    }
    session.projectiles = remain;
  }

  /** 3 段普攻命中判定：围绕自动锁定目标/朝向扇形，第 3 段重击带击退与踉跄 */
  function applySwordHit(): void {
    const p = session.player;
    const def = session.weaponDef();
    if (!def) return;
    const stageIdx = Math.max(0, Math.min(2, p.attackStage));
    const base = COMBO_BASE[stageIdx]!;
    const aim = session.aimVec();
    const fx = aim.x;
    const fy = aim.y;
    session.spawnSlashArc(
      p.x + fx * 8,
      p.y - 10 + fy * 6,
      Math.atan2(fy, fx),
      (stageIdx === 2 ? 36 : 30) * base.reach * def.reach,
      base.sweep,
      def.color,
      def.accent,
      stageIdx === 2 ? 0.3 : 0.2,
      'arc',
      stageIdx === 1,
    );
    const baseDmg = session.swordDamage();
    const critChance = def.crit + (stageIdx === 2 ? 0.08 : 0);
    const isCrit = session.rng.combat() < critChance;
    let dmg = Math.max(1, Math.round(baseDmg * base.dmg * def.comboScale[stageIdx]!));
    if (isCrit) dmg = Math.round(dmg * 1.5);
    const range = (stageIdx === 2 ? 44 : 36) * base.reach * def.reach;
    let hits = 0;
    for (const m of session.activeMonsters()) {
      if (m.dead) continue;
      const dx = m.x - p.x;
      const dy = session.monsterCenterY(m) - (p.y - 10);
      const dist = Math.hypot(dx, dy);
      const dot = dist > 0 ? (dx * fx + dy * fy) / dist : 1;
      const isBoss = m.kind === 'goblin_king';
      const reach = range + (isBoss ? 14 : 0);
      if (dist < reach && (dot > base.dot || dist < (isBoss ? 26 : 18))) {
        session.damageMonster(m, dmg, 'sword', {
          crit: isCrit,
          kb: base.kb * def.knockback,
          stun: stageIdx === 2 ? 0.45 : 0,
          heavy: base.heavy,
          color: def.accent,
        });
        hits++;
      }
    }
    const cx = p.x + fx * (range * 0.55);
    const cy = p.y - 10 + fy * (range * 0.5);
    if (hits > 0) {
      session.comboHits++;
      session.addHitstop(base.heavy ? 0.075 : 0.036, def.stagger);
      session.addShake(base.heavy ? 4.5 : 1.6, base.heavy ? 0.18 : 0.09);
      session.burst(cx, cy, isCrit ? '#fff3b0' : def.accent, base.heavy ? 12 : 7);
      if (stageIdx === 2) session.burst(cx, cy, '#ffffff', 6);
    } else {
      for (let i = 0; i < 3; i++) {
        session.particles.spawn({
          x: cx + (session.rng.effects() - 0.5) * 10,
          y: cy + (session.rng.effects() - 0.5) * 10,
          vx: fx * 26 + (session.rng.effects() - 0.5) * 24,
          vy: fy * 26 + (session.rng.effects() - 0.5) * 24,
          life: 0.18,
          maxLife: 0.18,
          color: def.color,
          size: 2,
          gravity: 0,
        });
      }
    }
  }

  /** 火球：朝自动锁定目标（无目标按朝向）发射，并带轻微追踪 */
  function castFireball(): void {
    const p = session.player;
    const aim = session.aimVec();
    const fx = aim.x;
    const fy = aim.y;
    const speed = 205;
    const crit = session.rng.combat() < 0.12;
    session.projectiles.push(
      session.entities.projectile({
        x: p.x + fx * 16,
        y: p.y - 12 + fy * 12,
        vx: fx * speed,
        vy: fy * speed,
        life: 1.15,
        trail: 0,
        owner: 'player',
        kind: 'fireball',
        dmg: session.fireballDamage(),
        target: session.lockTarget && !session.lockTarget.dead ? session.lockTarget : undefined,
        crit,
      }),
    );
    session.burst(p.x + fx * 14, p.y - 12 + fy * 12, '#7fe7ff', 6);
    session.audio.play('fireball');
  }

  function monsterId(m: PlayState['monsters'][number]): number {
    let id = session.monsterIds.get(m);
    if (id === undefined) {
      id = session.nextMonsterId++;
      session.monsterIds.set(m, id);
    }
    return id;
  }

  function projectileId(pr: PlayState['projectiles'][number]): number {
    let id = session.projectileIds.get(pr);
    if (id === undefined) {
      id = session.nextProjectileId++;
      session.projectileIds.set(pr, id);
    }
    return id;
  }
  return { updateProjectiles, applySwordHit, castFireball, monsterId, projectileId };
}
