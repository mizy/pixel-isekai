import { spawnSwingSparks } from '../../effects';
import {
  type createProjectileForecast,
  barrierImpact,
  createProjectileSweep,
  distinctTargets,
  liveTarget,
  protectionFlags,
  selectSwordTargets,
  swingImpact,
  swingStage,
} from '../../combat';
import type { Projectile } from '../../data';
import { COMBO_BASE } from './rules';
import type { PlayState } from './state';

export function createAttackResolution(
  session: Pick<
    PlayState,
    | 'heroCastOrigin'
    | 'entities'
    | 'simTick'
    | 'activeMonsters'
    | 'activeCollision'
    | 'player'
    | 'motion'
    | 'projectiles'
    | 'monsterCenterY'
    | 'particles'
    | 'lowDetail'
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
  forecast?: ReturnType<typeof createProjectileForecast>,
) {
  const sweep = createProjectileSweep(monsterId);
  const indexed = new Map<number, PlayState['monsters'][number]>();
  function updateProjectiles(dt: number): void {
    session.particles?.setDetail(session.lowDetail);
    const batch = session.projectiles;
    if (!batch.length) return;
    const remain: Projectile[] = [];
    const monsters = session.activeMonsters();
    const generation = forecast ? session.combatEvents.sceneGeneration() : 0;
    forecast?.begin(session.simTick, generation, batch, monsters, monsterId);
    indexed.clear();
    sweep.index(monsters);
    for (const m of monsters) if (!m.dead) indexed.set(monsterId(m), m);
    const valid = (id: number) => indexed.get(id)?.dead === false;
    const solid = session.activeCollision().isSolidAt;
    const p = session.player;
    for (const pr of batch) {
      // 玩家火球轻微追踪自动锁定目标（避免朝向差一点打空）
      const tracked = pr.owner === 'player' ? liveTarget(pr.target) : null;
      const steerToward = tracked ? { x: tracked.x, y: session.monsterCenterY(tracked) } : null;
      // 位置、速度、寿命与轨迹间隔由 combat 弹道登记表推进；过期引用不产生副作用。
      const step = session.entities.advanceProjectile(pr, dt, steerToward);
      if (!step) {
        session.particles?.cancelTrail(pr);
        continue;
      }
      const candidate = pr.owner === 'player' ? forecast?.first(pr, step.from, step.to, valid) : undefined;
      const hit = sweep.trace(step.from, step.to, pr.owner === 'enemy' ? p : null, valid, solid, candidate);
      session.particles?.sampleTrail(
        pr, hit ? { ...step, to: hit } : step, () => session.rng.effects(), !!hit || step.exhausted,
      );
      if (hit && !session.entities.contactProjectile(pr, hit.x, hit.y)) continue;
      if (hit?.kind === 'actor') {
        if (pr.owner === 'enemy') {
          if (protectionFlags(p).barrier) {
            session.motion.receiveHit(barrierImpact(p.invulnT));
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
      if (hit || step.exhausted) {
        session.burst(pr.x, pr.y, pr.owner === 'enemy' ? '#c9b8ff' : '#ffb066', 10);
        session.audio.play('explode');
        // 首领或玩家死亡会同步替换弹道列表，登记表要到步末才回收。
        if (session.projectiles !== batch) {
          for (const shot of batch) session.particles?.cancelTrail(shot);
          forecast?.end(session.simTick, generation, []);
          indexed.clear();
          return;
        }
        continue;
      }
      remain.push(pr);
    }
    forecast?.end(session.simTick, generation, remain);
    session.projectiles = remain;
  }

  /** 3 段普攻命中判定：围绕自动锁定目标/朝向扇形，第 3 段重击带击退与踉跄 */
  function applySwordHit(): void {
    const p = session.player;
    const def = session.weaponDef();
    if (!def) return;
    const stageIdx = swingStage(p.attackStage);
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
    const { damage, range, options } = swingImpact(
      stageIdx,
      base,
      def,
      session.swordDamage(),
      session.rng.combat(),
    );
    const strike = { x: p.x, y: p.y, aimX: fx, aimY: fy, range, dot: base.dot };
    const targets = selectSwordTargets(strike, distinctTargets(session.activeMonsters()), (m) => ({
      x: m.x,
      centerY: session.monsterCenterY(m),
      boss: m.kind === 'goblin_king',
      dead: m.dead,
    }));
    let hits = 0;
    for (const m of targets) {
      if (session.damageMonster(m, damage, 'sword', { ...options, color: def.accent }) !== null) hits++;
    }
    const cx = p.x + fx * (range * 0.55);
    const cy = p.y - 10 + fy * (range * 0.5);
    if (hits > 0) {
      session.comboHits++;
      session.addHitstop(base.heavy ? 0.075 : 0.036, def.stagger);
      session.addShake(base.heavy ? 4.5 : 1.6, base.heavy ? 0.18 : 0.09);
      session.burst(cx, cy, options.crit ? '#fff3b0' : def.accent, base.heavy ? 12 : 7);
      if (stageIdx === 2) session.burst(cx, cy, '#ffffff', 6);
    } else {
      spawnSwingSparks(session.particles, () => session.rng.effects(), cx, cy, fx, fy, def.color, session.lowDetail);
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
        target: liveTarget(session.lockTarget) ?? undefined,
        crit,
      }),
    );
    const origin = session.heroCastOrigin();
    session.burst(origin.x, origin.y, '#7fe7ff', 6);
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
  return {
    collisionView: sweep.collisionView,
    updateProjectiles,
    applySwordHit,
    castFireball,
    monsterId,
    projectileId,
  };
}
