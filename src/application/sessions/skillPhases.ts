import { practiceAction } from '../../progression';
import type { FighterPort } from './fighterPort';
import { clearStrike } from './sight';
import { sessionPort } from './ports';
import { present, showSkillCue } from './battleFeedback';
import { skillRelease } from '../../effects';
import {
  airVolley,canChainSwing, DASH_BODY, distinctTargets, inSkillArea, independentJump, interruptSwing,
  jumpApproach, jumpImpact, JUMP_RECOVERY, JUMP_RECOVERY_SECONDS, JUMP_SECONDS, landJumpTarget, liveTarget,
  planCrescent, planGust, planJumpSlash, planStarlight, type PendingSkill,
  swordHitDue, swingLunge,
} from '../../combat';
import type { Monster } from '../../data';
import { VOLLEY_TAIL,type ActiveSkillId, frostDuration, strikePower, SKILL_SLOT_KEYS, ACTIVE_SKILL_BY_ID, DIR_VEC, weaponStage } from '../../data';
import { COMBO_CANCEL_GRACE, facingVector } from './rules';

export const skillPhasesPort = sessionPort(
  ['physics','physicsOwner','progression','down','skillSlots','lowDetail', 'heroCastOrigin', 'suppressImpacts', 'jump', 'dash', 'damageMonster', 'actions', 'casting', 'particles', 'lockTarget',
    'pendingSkill', 'jBuffered', 'motion', 'player', 'activeMonsters', 'startSwing', 'sceneGeneration',
    'equipment', 'rng', 'audio', 'addToast', 'skillRank', 'burst', 'weaponDef',
    'monsterCenterY', 'addFloater', 'spawnSlashArc', 'aimVec', 'activeCollision', 'addHitstop',
    'addShake', 'updateAutoLock', 'executeSkill', 'landJumpSlash', 'applySwordHit'],
  [],
);

export function createSkillPhases(
  session: FighterPort<
    'physics' | 'physicsOwner' | 'progression' | 'actions' | 'activeCollision' | 'activeMonsters' | 'addFloater' | 'addHitstop' | 'addShake'
    | 'addToast' | 'aimVec' | 'applySwordHit' | 'audio' | 'burst' | 'casting'
    | 'damageMonster' | 'dash' | 'down' | 'equipment' | 'executeSkill' | 'heroCastOrigin'
    | 'jBuffered' | 'jump' | 'landJumpSlash' | 'lockTarget' | 'lowDetail' | 'monsterCenterY'
    | 'motion' | 'particles' | 'pendingSkill' | 'player' | 'rng' | 'sceneGeneration'
    | 'skillRank' | 'skillSlots' | 'spawnSlashArc' | 'startSwing' | 'suppressImpacts' | 'updateAutoLock'
    | 'weaponDef'
  >,
  definitions=ACTIVE_SKILL_BY_ID,
) {
  function candidate(m: Monster) {
    return { x: m.x, centerY: session.monsterCenterY(m), boss: m.kind === 'goblin_king' };
  }

  function jumpAttackPlan(target: Monster | null) {
    const p = session.player;
    const def = session.weaponDef();
    const rank = session.skillRank('jump_slash');
    const aim = session.aimVec();
    const t = liveTarget(target, session.activeMonsters()) ?? liveTarget(session.lockTarget, session.activeMonsters());
    const plan = planJumpSlash(
      { x: p.x, y: p.y }, { x: aim.x, y: aim.y }, t ? candidate(t) : null,
      { rank, level: p.level, growth:p.growth, atkBonus: def?.atkBonus ?? 0 },
    );
    return { ...plan, color: def?.color ?? '#ffd27a', accent: def?.accent ?? '#7fe7ff' };
  }

  /** 地面独立跳跃：无位移、无伤害、无额外无敌，防连发。 */
  function startJump(): boolean {
    if (session.pendingSkill || session.jump || session.dash) return false;
    const p = session.player;
    if (p.recoverT > 0 || p.attackT > 0 || session.actions.shield) return false;
    session.actions.buffer(false);
    session.actions.leap(independentJump(p.invulnT, JUMP_SECONDS));
    session.motion.interrupt();
    session.motion.stop();
    present(() => session.audio.play('jump'));
    return true;
  }

  /** 空中按普攻一次：按当前武器提交对应跳攻，重复按压不改写。 */
  function armJumpAttack(): boolean {
    const j = session.jump;
    if (!j || j.attack || !session.equipment.sword || !session.weaponDef()) return false;
    const p = session.player;
    const weapon=session.weaponDef();
    const base=jumpAttackPlan(session.lockTarget);
    const target=liveTarget(session.lockTarget,session.activeMonsters());
    const volley=weapon?.family==='bow'?airVolley(p,session.aimVec(),
      target?Math.hypot(target.x-p.x,session.monsterCenterY(target)-p.y+10):undefined,j.t):undefined;
    const plan={...base,...volley};
    const landing = landJumpTarget({ x: p.x, y: p.y }, { x: plan.tx, y: plan.ty }, session.activeCollision().isSolidAt);
    // A late press has less time to travel. Never catch up a full leap in the last tick.
    const reach = volley?1:Math.min(1, j.t / plan.total);
    const armed = session.actions.armJumpAttack({
      sx: p.x, sy: p.y, tx: p.x + (landing.x-p.x)*reach, ty: p.y + (landing.y-p.y)*reach, dmg: plan.dmg, radius: plan.radius,
      color: plan.color, accent: plan.accent, kind: 'jump_slash',volley:volley?.volley,
    });
    if (!armed) return false;
    session.motion.interrupt(interruptSwing('jump_slash', p.invulnT, true).invulnT);
    present(() => session.addFloater(p.x, p.y - 42, volley?'凌空箭雨':weapon?.family==='fist'?'跳砸！':weapon?.family==='sword'?'流星坠斩':'跳斩！', plan.color));
    return true;
  }

  function cancelJump(): void {
    session.actions.cancelJump();
  }

  /** 旧技能槽入口：兼容旧存档与回放，仍走同一套落地结算。 */
  function startJumpSlash(target: Monster | null): void {
    const p = session.player;
    const def = session.weaponDef();
    const plan = jumpAttackPlan(target);
    session.actions.leap({
      ...plan,
      t: 0.2,
      total: 0.2,
      attack: true,
      kind: 'jump_slash',
      sx: p.x,
      sy: p.y,
    });
    session.motion.interrupt(interruptSwing('jump_slash', p.invulnT).invulnT);
    present(() => session.audio.play('jump'));
    present(() => session.addFloater(p.x, p.y - 42, '跳斩！', def?.color ?? '#ffd27a'));
  }

  function landJumpSlash(): void {
    const p = session.player;
    const j = session.jump;
    if (!j) return;
    session.actions.land();
    if (!j.attack) {
      session.motion.recover(JUMP_RECOVERY_SECONDS);
      present(() => session.audio.play('land'));
      return;
    }
    const angle = j.volley?.angle ?? Math.atan2(j.ty - (j.sy ?? p.y), j.tx - (j.sx ?? p.x));
    const { steps, stepX, stepY } = jumpApproach(p, { x: j.tx, y: j.ty });
    const collision = session.activeCollision();
    for (let i = 0; i < steps; i++) session.motion.displace(collision, stepX, stepY, 5);
    const cx = j.volley?.x ?? p.x;
    const cy = (j.volley?.y ?? p.y) - 10;
    const practice=practiceAction('weapon');
    let hits = 0;
    for (const m of distinctTargets(session.activeMonsters())) {
      if (inSkillArea({ kind: 'jump_slash', radius: j.radius }, { x: cx, y: cy }, candidate(m))) {
        if (!clearStrike(session.player, m, collision.isSolidAt)) continue;
        session.damageMonster(m, j.dmg, 'skill', {
          ...(session.progression&&{practice}),
          ...jumpImpact(session.skillRank('jump_slash')),
          color: j.color,
        });
        hits++;
      }
    }
    present(() => session.spawnSlashArc(
      cx,
      j.volley?.y ?? cy,
      angle,
      j.volley ? j.radius : j.radius + 8,
      Math.PI * 2,
      j.color,
      j.accent,
      j.volley ? VOLLEY_TAIL : .32,
      j.volley ? 'volley' : 'ring',
    ));
    present(() => session.burst(cx, cy + 6, j.accent, hits > 0 ? 18 : 10));
    present(() => session.addHitstop(hits > 0 ? 0.07 : 0.03, 0.008));
    present(() => session.addShake(hits > 0 ? 5 : 2.5, 0.2));
    present(() => session.audio.play('land'));
    session.motion.recover(JUMP_RECOVERY);
  }

  /** 星辉护体：护盾挡一次伤害 + 星辉震荡击退周围魔物 */
  function executeStarlight(): void {
    const p = session.player;
    const rank = session.skillRank('starlight');
    const { duration, charges, dmg, radius, impact } = planStarlight(rank, p.level,p.growth);
    const practice=practiceAction('spell');
    session.progression?.training.begin('starlight',practice);
    session.motion.starlight(duration, charges);
    let hits = 0;
    for (const m of distinctTargets(session.activeMonsters())) {
      if (inSkillArea({ kind: 'starlight', radius }, { x: p.x, y: p.y - 10 }, candidate(m))) {
        if (!clearStrike(session.player, m, session.activeCollision().isSolidAt)) continue;
        session.damageMonster(m, dmg, 'skill', { ...impact, ...(session.progression&&{practice}), color: '#9be6ff' });
        hits++;
      }
    }
    present(() => session.spawnSlashArc(p.x, p.y - 10, 0, radius, Math.PI * 2, '#9be6ff', '#e8fbff', 0.36, 'ring'));
    present(() => session.burst(p.x, p.y - 14, '#9be6ff', 16));
    present(() => session.addHitstop(0.03, 0));
    present(() => session.addShake(3, 0.14));
    present(() => session.addFloater(p.x, p.y - 44, '星辉护体！', '#bfeeff'));
    present(() => session.addToast(`星辉护体：护盾 ${p.starlightCharges} 层 · 震退 ${hits} 个目标`, '#9be6ff'));
    present(() => session.audio.play('shield'));
  }

  /** 疾风步：显式方向优先，静止时保留目标辅助，路径魔物受击。 */
  function startGust(direction?: PendingSkill['gustDirection']): void {
    const p = session.player;
    const rank = session.skillRank('gust');
    const aim = direction ?? session.aimVec();
    if (direction) session.motion.face(direction);
    present(()=>session.particles?.spray?.(p.x,p.y-3,'#a6ffd0',aim,session.lowDetail));
    session.progression?.training.begin('gust',practiceAction('weapon'));
    session.actions.gust({
      ...planGust({ x: aim.x, y: aim.y }, rank, p.level,p.growth),
      color: '#a6ffd0',
    });
    session.motion.interrupt(interruptSwing('gust', p.invulnT).invulnT);
    present(() => session.audio.play('dash'));
  }

  function executeFrost(id:ActiveSkillId='frost'): void {
    const action=definitions[id].action;
    if(action?.kind!=='pulse')return;
    const radius=action.radius;
    const p = session.player;
    const rank = session.skillRank(id);
    const damage = strikePower('frost', rank, p.level, 0, p.growth);
    const practice = practiceAction('spell');
    const { isSolidAt } = session.activeCollision();
    const center = { x:p.x, y:p.y };
    session.physics?.exposeArea(center,radius,'ice',{owner:session.physicsOwner,practice},isSolidAt);
    for (const m of distinctTargets(session.activeMonsters())) {
      if (Math.hypot(m.x-center.x, m.y-center.y) >= radius || !clearStrike(center,m,isSolidAt)) continue;
      const boss = m.kind === 'goblin_king' || m.wolfKing || m.fieldBoss || m.role === 'boss';
      session.damageMonster(m, damage, 'ice', {
        kb:0, stun:boss ? 0 : frostDuration(rank), ...(session.progression && {practice}),
      });
    }
    if (!session.suppressImpacts) present(() => {
      showSkillCue(session,skillRelease(center,radius,isSolidAt));
      session.audio.play('shield');
    });
  }

  /** 月牙斩：大范围扇形斩击（范围剑技） */
  function executeCrescent(): void {
    const p = session.player;
    const def = session.weaponDef();
    const rank = session.skillRank('crescent');
    const aim = session.aimVec();
    const practice=practiceAction('weapon');
    const { radius, dmg, impact } = planCrescent(
      { rank, level: p.level, growth:p.growth, atkBonus: def?.atkBonus ?? 0 }, def?.knockback ?? 1,
    );
    const area = { kind: 'crescent', radius, aim: { x: aim.x, y: aim.y } } as const;
    const cx = p.x;
    const cy = p.y - 10;
    let hits = 0;
    for (const m of distinctTargets(session.activeMonsters())) {
      if (inSkillArea(area, { x: cx, y: cy }, candidate(m))) {
        if (!clearStrike(session.player, m, session.activeCollision().isSolidAt)) continue;
        session.damageMonster(m, dmg, 'skill', { ...impact, ...(session.progression&&{practice}), color: '#bfe9ff' });
        hits++;
      }
    }
    present(() => session.spawnSlashArc(cx, cy, Math.atan2(aim.y, aim.x), radius, 3.6, '#bfe9ff', '#7fe7ff', 0.34, 'arc'));
    present(() => session.burst(cx + aim.x * 28, cy + aim.y * 24, '#dff6ff', hits > 0 ? 14 : 6));
    present(() => session.addHitstop(hits > 0 ? 0.06 : 0.025, 0.006));
    present(() => session.addShake(hits > 0 ? 4 : 1.5, 0.18));
    present(() => session.audio.play('swing3'));
    if (hits > 0) present(() => session.audio.play('heavy'));
    present(() => session.addFloater(p.x, p.y - 44, '月牙斩！', '#dff6ff'));
  }

  /** 每帧战斗推进：技能前摇判定/后摇、3 段连击判定与输入缓冲、跳斩/疾冲位移、自动锁定 */
  function updateCombat(dt: number): void {
    const p = session.player;
    if (p.hp <= 0) return;
    session.updateAutoLock(dt);
    const key = SKILL_SLOT_KEYS[session.skillSlots?.indexOf('parry')];
    session.progression?.training.advance(dt);
    const hold=session.actions.charging;
    if(hold){
      session.actions.advanceHold(dt);
      if(hold.elapsed<hold.profile.seconds&&hold.elapsed+dt>=hold.profile.seconds&&session.down('j'))
        present(()=>session.addFloater(p.x,p.y-42,hold.profile.name+' · 蓄满','#ffe1a3'));
    }
    session.actions.advanceShield(dt, !!key && session.down(key));
    if (session.actions.shield === 'guard') {
      present(()=>session.spawnSlashArc(p.x,p.y-10,0,16,Math.PI*2,'#81cdef','#dbfaff',0.04,'ring'));
    }

    // Completion listeners may replace the entire run or revisit this scene.
    const scene = session.sceneGeneration();
    const ready = session.casting.advance(dt);
    if (session.sceneGeneration() !== scene || p.hp <= 0) return;
    if (ready) {
      session.executeSkill(ready.id, ready.target, ready.gustDirection);
      if (session.sceneGeneration() !== scene || session.pendingSkill) return;
      session.motion.recover(ready.recover);
    } else if (session.pendingSkill && !session.suppressImpacts) {
      const cast = session.pendingSkill;
      const style = ACTIVE_SKILL_BY_ID[cast.id]?.presentation;
      if (style && session.heroCastOrigin) present(() => session.particles.charge(cast, session.heroCastOrigin(), style, session.lowDetail));
    }

    session.actions.advanceProtection?.(dt);
    const rain=session.actions.advanceRain?.(dt);
    if(rain){
      const origin={x:rain.fromX,y:rain.fromY},solid=session.activeCollision().isSolidAt;
      const generation=session.sceneGeneration();
      for(const m of distinctTargets(session.activeMonsters())){
        if(Math.hypot(m.x-rain.x,session.monsterCenterY(m)-rain.y)>rain.radius||!clearStrike(origin,m,solid))continue;
        session.damageMonster(m,rain.damage,'sword',{crit:rain.crit,practice:rain.practice,kb:0,color:rain.color});
        if(generation!==session.sceneGeneration())return;
      }
      present(()=>session.burst(rain.x,rain.y,rain.color,14));
    }
    const leap = session.jump;
    if(leap?.volley && leap.travelTime && leap.t>leap.travelTime*.52 && leap.t-dt<=leap.travelTime*.52)
      present(()=>session.audio.battle?.({kind:'swing',family:'bow',stage:2,windup:.05}));
    const timeLeft = leap?.t ?? 0;
    if (session.actions.advanceJump(dt)) session.landJumpSlash();
    else if (leap?.attack && timeLeft > 0 && dt > 0) {
      // Ease toward the committed landing point using the same collision steps as landing.
      const duration = leap.travelTime ?? leap.total;
      const dive=!leap.volley&&session.weaponDef()?.family==='sword'&&leap.travelTime;
      const remaining = (t: number) => {
        const u=dive?1-(1-t)**2:t;
        return u*u*(3-2*u);
      };
      const fraction = 1 - remaining(leap.t / duration) / remaining(timeLeft / duration);
      const { steps, stepX, stepY } = jumpApproach(p, {
        x: p.x + (leap.tx - p.x) * fraction, y: p.y + (leap.ty - p.y) * fraction,
      });
      const collision = session.activeCollision();
      for (let i = 0; i < steps; i++) session.motion.displace(collision, stepX, stepY, 5);
    }
    const step = session.actions.advanceDash(dt);
    if (step && session.dash) {
      const d = session.dash;
      const from={x:p.x,y:p.y}, collision=session.activeCollision();
      session.motion.displace(collision, step.dx, step.dy, DASH_BODY.radius);
      if(d.dmg)session.physics?.dash(from,p,dt,
        {owner:session.physicsOwner,practice:session.progression?.training.action('gust')},collision.isSolidAt);
      for (const m of session.activeMonsters()) {
        if (!d.dmg || m.dead || session.actions.hasContact(m)) continue;
        if (inSkillArea({ kind: 'gust' }, { x: p.x, y: p.y - 10 }, candidate(m))) {
          if (!clearStrike(p, m, session.activeCollision().isSolidAt) || !session.actions.contact(d, m)) continue;
          const practice=session.progression?.training.action('gust');
          session.damageMonster(m, d.dmg, 'skill', { ...(practice&&{practice}), kb: step.kb, color: d.color });
          present(() => session.burst(p.x, p.y - 12, d.color, 8));
        }
      }
      if (session.rng.effects() < 0.7) {
        present(() => session.particles.spawn({
          x: p.x + (session.rng.effects() - 0.5) * 6,
          y: p.y - 12 + (session.rng.effects() - 0.5) * 8,
          vx: -d.vx * 0.05,
          vy: -d.vy * 0.05,
          life: 0.22,
          maxLife: 0.22,
          color: d.color,
          size: 3,
          gravity: 0,
        }));
      }
      if (step.due) session.actions.endDash(d);
    }

    if (p.attackT > 0) {
      session.motion.advanceSwing(dt);
      const def = session.weaponDef();
      const base = weaponStage(def, p.attackStage);
      if (!p.attackHitDone && def) {
        // Free steps follow the stick. Keep locked collision steps on their established axis.
        const [fx, fy] = session.lockTarget ? DIR_VEC[p.dir] : facingVector(p);
        const lunge = swingLunge(base.lunge, def.speed, dt)*(session.actions.heavy?.profile.step??1);
        session.motion.displace(session.activeCollision(), fx * lunge, fy * lunge, 5);
      }
      const timing = () => ({ elapsed: p.attackElapsed, hitAt: p.attackHitAt, hitDone: p.attackHitDone });
      if (swordHitDue(timing())) {
        session.motion.markHit();
        session.applySwordHit();
      }
      if (
        !session.actions.heavy && session.jBuffered &&
        session.equipment.sword &&
        canChainSwing({
          active: true, swing: timing(), stage: p.attackStage,
          contactAt: session.actions.swingContactAt, grace: COMBO_CANCEL_GRACE,
        })
      ) {
        session.actions.buffer(false);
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
      session.actions.buffer(false);
      session.startSwing();
    }
    if (session.jump && session.jump.attack) session.actions.buffer(false);
  }
  return { startJump, armJumpAttack, cancelJump, startJumpSlash, landJumpSlash, executeStarlight, startGust, executeCrescent, executeFrost, updateCombat };
}
