import { practiceAction } from '../../progression';
import { absorbProjectile } from './receiveStrike';
import type { FighterPort } from './fighterPort';
import { clearStrike } from './sight';
import { sessionPort } from './ports';
import { present, showSkillCue } from './battleFeedback';
import { flameCue, spawnSwingSparks } from '../../effects';
import {
  type createProjectileForecast,
  chargedReach,createProjectileSweep,
  distinctTargets,
  liveTarget,
  selectSwordTargets,
  swingImpact,
  swingStage,
} from '../../combat';
import { heavyProfile,canEquipShield,strikeFeedback, ARROW_RANGE, ARROW_SPEED, ARROW_LIFETIME, FIREBALL_SPEED, FIREBALL_LIFETIME, SPELL_EFFECTS, weaponStage, type Projectile } from '../../data';
import type { PlayState } from './state';

export const attackResolutionPort = sessionPort(
  ['suppressImpacts','physics','physicsOwner','progression','pages','lowDetail', 'monsterId', 'damageMonster', 'actions', 'flight', 'combatEvents', 'entities',
    'particles', 'lockTarget', 'motion', 'simTick', 'player', 'activeMonsters', 'projectiles',
    'dash','rng', 'comboHits', 'audio', 'burst', 'weaponDef', 'monsterCenterY', 'addFloater',
    'spawnSlashArc', 'aimVec', 'activeCollision', 'addHitstop', 'addShake', 'damagePlayer',
    'heroCastOrigin', 'fireballDamage', 'swordDamage'],
  [],
);

export function createAttackResolution(
  session: ReturnType<typeof attackResolutionPort>,
  forecast?: ReturnType<typeof createProjectileForecast>,
) {
  const monsterId = (m: PlayState['monsters'][number]) => session.entities.monsterId(m);
  const sweep = createProjectileSweep(monsterId);
  const indexed = new Map<number, PlayState['monsters'][number]>();
  const remain: Projectile[] = [];
  const valid = (id: number) => indexed.get(id)?.dead === false;
  let resolving = false;
  function updateProjectiles(dt: number): void {
    // A synchronous hit subscriber cannot re-enter the same scratch buffers.
    if (resolving) return;
    resolving = true;
    try {
      const hit=session.pages?.relics.tick(dt);
      if(hit && session.activeMonsters().includes(hit.target)){
        const m=hit.target;
        if(session.damageMonster(m,hit.damage,'skill',{color:'#b39aff',stun:hit.stun,kb:hit.kb})!==null)
          present(()=>session.addFloater(m.x,m.y-46,hit.name,'#b39aff'));
      }
      const physics=session.physics;
      if(physics) {
        physics.advance(dt,session.activeMonsters(),session.activeCollision().isSolidAt,({owner})=>owner===session.physicsOwner,
          ({practice},m,physical,damage,kb)=>{
            session.damageMonster(m,damage,'physical',{physical,kb,practice});
          },({practice},m,effect)=>{
            session.damageMonster(m,effect.damage,'skill',{kb:0,stun:effect.stun,practice,
              color:effect.type==='burn'?'#ffac54':'#90efff'});
          });
        if(physics!==session.physics)return;
      }
      advanceBatch(dt);
    } finally {
      remain.length = 0;
      indexed.clear();
      resolving = false;
    }
  }

  function advanceBatch(dt: number): void {
    present(() => session.particles?.setDetail(session.lowDetail));
    const batch = session.projectiles;
    if (!batch.length) return;
    const monsters = session.activeMonsters();
    const generation = session.combatEvents.sceneGeneration?.() ?? 0;
    forecast?.begin(session.simTick, generation, batch, monsters, monsterId);
    sweep.index(monsters);
    for (const m of monsters) if (!m.dead) indexed.set(monsterId(m), m);
    const solid = session.activeCollision().isSolidAt;
    const p = session.player;
    for (const pr of batch) {
      if (session.entities.currentShot?.(pr) === false) continue;
      // 玩家火球轻微追踪自动锁定目标（避免朝向差一点打空）
      const guided = pr.owner === 'player' ? session.entities.guidedTarget?.(pr) : null;
      const tracked = guided && indexed.get(monsterId(guided)) === guided ? guided : null;
      const steerToward = tracked ? { x: tracked.x, y: session.monsterCenterY(tracked) } : null;
      // 位置、速度、寿命与轨迹间隔由 combat 弹道登记表推进；过期引用不产生副作用。
      const step = session.entities.advanceProjectile(pr, dt, steerToward);
      if (!step) {
        present(() => session.particles?.cancelTrail(pr));
        continue;
      }
      const candidate = pr.owner === 'player' ? forecast?.first(pr, step.from, step.to, valid) : undefined;
      const prop=session.physics?.projectileTrace(pr,step.from,step.to);
      const hit = sweep.trace(step.from, step.to, pr.owner === 'enemy' ? p : null, valid, solid, candidate,prop?.t);
      if (hit && !session.entities.contactProjectile(pr, hit.x, hit.y)) continue;
      if(hit?.kind==='prop' && prop) {
        session.physics.projectile(prop,pr,step.velocity,pr.owner==='player'
          ? {owner:session.physicsOwner,practice:session.progression?.training.shot(pr)}
          : {owner:-1});
      }
      if (hit?.kind === 'actor') {
        if (pr.owner === 'enemy') {
          const volley = session.entities.volleyOf?.(pr);
          if (volley && !session.actions.firstContact(volley)) continue;
          if (absorbProjectile(session)) {
            present(() => session.addFloater(p.x, p.y - 38, '屏障抵消！', '#c9b8ff'));
            present(() => session.burst(pr.x, pr.y, '#c9b8ff', 10));
            present(() => session.audio.play('explode'));
          } else {
            session.damagePlayer(pr.dmg ?? 8, null, volley?.source);
            present(() => session.burst(pr.x, pr.y, '#ff8b92', 8));
          }
        } else {
          const target = indexed.get(hit.id);
          if (target && pr.kind==='arrow') {
            const practice=session.progression?.training.shot(pr);
            session.damageMonster(target,pr.dmg!,'sword',{crit:pr.crit,kb:0,...(practice&&{practice})});
          } else if (target)
            session.combatEvents.resolveFire(
              pr,
              target,
              { x: pr.x, y: pr.y },
              pr.dmg ?? session.fireballDamage(),
              pr.crit === true, pr.element,
            );
        }
      }
      if ((session.combatEvents.sceneGeneration?.() ?? 0) !== generation) {
        // A listener can synchronously leave the scene. Never advance the
        // remaining old shots or overwrite the replacement scene's flight.
        if (session.projectiles === batch) session.flight.clear();
        forecast?.end(session.simTick, generation, []);
        return;
      }
      if (pr.kind!=='arrow') present(() => session.particles?.sampleTrail(
        pr, hit ? { ...step, to: hit } : step, () => session.rng.effects(), !!hit || step.exhausted,
      ));
      if (hit || step.exhausted) {
        if (hit && !session.suppressImpacts && typeof session.spawnSlashArc==='function' && pr.owner==='player' && pr.kind==='fireball' && pr.element==='fire') {
          present(()=>showSkillCue(session,flameCue(hit,Math.atan2(pr.vy,pr.vx),true)));
        }
        if (pr.kind!=='arrow') present(() => session.burst(pr.x, pr.y, pr.owner === 'enemy' ? '#c9b8ff' : SPELL_EFFECTS[pr.element ?? 'fire'].impact.burst, 10));
        if (pr.kind!=='arrow') present(() => session.audio.play(SPELL_EFFECTS[pr.element ?? 'fire'].impact.sound));
        // 首领或玩家死亡会同步替换弹道列表，登记表要到步末才回收。
        if (session.projectiles !== batch) {
          for (const shot of batch) present(() => session.particles?.cancelTrail(shot));
          forecast?.end(session.simTick, generation, []);
          return;
        }
        continue;
      }
      remain.push(pr);
    }
    forecast?.end(session.simTick, generation, remain);
    session.flight.finish(batch, remain);
  }

  /** 3 段普攻命中判定：围绕自动锁定目标/朝向扇形，第 3 段重击带击退与踉跄 */
  return {
    clearCollision: sweep.clear,
    collisionView: sweep.collisionView,
    updateProjectiles,
    ...createWeaponStrikes(session),
    monsterId,
    projectileId: (pr: Projectile) => session.entities.projectileId(pr),
  };
}

export function createWeaponStrikes(session: FighterPort<
    'progression' | 'actions' | 'activeCollision' | 'activeMonsters' | 'addFloater' | 'addHitstop' | 'addShake'
    | 'aimVec' | 'audio' | 'burst' | 'damageMonster' | 'entities' | 'fireballDamage'
    | 'suppressImpacts' | 'flight' | 'heroCastOrigin' | 'lockTarget' | 'lowDetail' | 'monsterCenterY' | 'pages'
    | 'particles' | 'player' | 'rng' | 'spawnSlashArc' | 'swordDamage' | 'weaponDef'
  >) {
  function applySwordHit(): void {
    const p = session.player;
    const def = session.weaponDef();
    if (!def) return;
    const stageIdx = swingStage(p.attackStage);
    const base = weaponStage(def, stageIdx);
    const aim = session.aimVec();
    const fx = aim.x;
    const fy = aim.y;
    const impact = swingImpact(
      stageIdx,
      base,
      def,
      session.swordDamage(),
      session.rng.combat(),
      p.barrierT,
    );
    const heavy=session.actions?.heavy;
    if(heavy&&heavy.id!==def.id)return;
    const {range,stroke,spin,split}=impact;
    const damage=heavy?Math.round(impact.damage*(1+(heavy.profile.damage-1)*heavy.power)):impact.damage;
    const options=heavy?{...impact.options,heavy:true,kb:impact.options.kb*heavy.profile.push}:impact.options;
    const practice=practiceAction('weapon',base.dur/def.speed);
    session.actions?.recordSwing?.(practice, stageIdx);
    session.pages?.relics.capture(practice);
    const pierce=def.family==='bow'&&heavy;
    const wave=heavy&&canEquipShield(def.id)&&heavy.profile===heavyProfile(def.id);
    if (def.family==='bow'&&!pierce) {
      if(stageIdx===2){
        const target=liveTarget(session.lockTarget,session.activeMonsters());
        const reach=target?Math.min(ARROW_RANGE,Math.hypot(target.x-p.x,session.monsterCenterY(target)-p.y+10)):ARROW_RANGE;
        const radius=59,flight=.18/def.speed,x=p.x+fx*reach,y=p.y-10+fy*reach;
        if(session.actions.launchRain({x,y,fromX:p.x,fromY:p.y,radius,damage,crit:options.crit,practice,color:def.accent},flight)){
          present(()=>session.spawnSlashArc(x,y,Math.atan2(fy,fx),radius,flight,def.color,def.accent,flight+.17,'rain'));
        }
        if(!split)return;
      }
      const speed=stroke?.kind==='feather'?stroke.speed:ARROW_SPEED;
      const pair=stageIdx===1||split;
      const count=pair&&session.entities.canSpawnProjectiles(2)?2:1;
      if(split&&count<2)return;
      const arrows=session.entities.spawnProjectiles(count,(i=0)=>{
        const angle=count===1?0:(i===0?1:-1)*(split?.28:.045);
        const c=Math.cos(angle),s=Math.sin(angle);
        return {x:p.x,y:p.y-10,vx:(fx*c-fy*s)*speed,vy:(fy*c+fx*s)*speed,life:ARROW_LIFETIME,trail:0,
          owner:'player',kind:'arrow',dmg:count===1?damage:i||split?Math.ceil(damage/2):Math.floor(damage/2),crit:options.crit};
      });
      if (arrows) {
        session.progression?.training.group(arrows,practice);
        session.flight.append(...arrows);
        if(stroke)present(()=>session.addFloater(p.x,p.y-39,stroke.name,stroke.color));
      }
      else present(()=>session.addFloater(p.x,p.y-32,'箭道拥挤','#ffd58b'));
      return;
    }
    const fullCircle = !!spin || stroke?.kind === 'circle';
    const shape=pierce||wave?chargedReach(pierce?'pierce':'wave',heavy?.power??0,range):{...base,range};
    const reach=shape.range;
    const width=shape.thrustWidth;
    const strike = { fullCircle, x:p.x, y:p.y, aimX:fx, aimY:fy,range:reach,dot:shape.dot,
      ...(width?{thrustWidth:width}:{}) };
    const launch=stageIdx===2 || stroke?.kind==='lift';
    const targets = selectSwordTargets(strike, distinctTargets(session.activeMonsters()), (m) => ({
      x: m.x,
      centerY: session.monsterCenterY(m),
      boss: m.kind === 'goblin_king',
      dead: m.dead,
    }));
    let hits = 0;
    const solid = session.activeCollision().isSolidAt;
    for (const m of targets) {
      if (!clearStrike(p,m,solid)) continue;
      const control = def.family!=='fist' ? options : m.role==='boss'||m.fieldBoss||m.wolfKing
        ? {...options,kb:0,stun:0}
        : {...options,stun:launch?.55:stageIdx===1?.28:.22,launch};
      if (session.damageMonster(m, damage, 'sword', { ...control, ...(session.progression&&{practice}), color: stroke?.color ?? def.accent }) !== null) hits++;
    }
    if(pierce||wave)present(()=>session.spawnSlashArc(p.x,p.y-10,Math.atan2(fy,fx),reach,width??base.sweep,
      def.color,def.accent,pierce?.23:.34,pierce?'pierce':'wave'));
    else present(() => session.spawnSlashArc(
      p.x + (stroke || spin ? 0 : fx * 8),
      p.y - 10 + (stroke || spin ? 0 : fy * 6),
      Math.atan2(fy, fx),
      stroke || spin ? range : (stageIdx === 2 ? 36 : 30) * base.reach * def.reach,
      fullCircle ? Math.PI * 2 : base.sweep,
      stroke?.color ?? def.color,
      stroke ? '#ffffff' : def.accent,
      stageIdx === 2 ? 0.3 : 0.2,
      fullCircle ? 'ring' : def.family === 'sword' && !stroke ? 'blade' : 'arc',
      stageIdx === 1,
    ));
    const cx = p.x + fx * (range * 0.55);
    const cy = p.y - 10 + fy * (range * 0.5);
    if (hits > 0) {
      if (stroke) present(() => session.addFloater(p.x, p.y - 39, stroke.name, stroke.color));
      present(() => session.addHitstop(options.heavy ? 0.075 : 0.036, def.stagger));
      session.actions.hit(p.attackElapsed, options.crit, Math.atan2(fy, fx));
      const feedback = strikeFeedback(heavy?2:stageIdx, options.crit);
      present(() => session.addShake(feedback.magnitude, feedback.seconds, Math.atan2(fy,fx)));
      present(() => session.burst(cx, cy, options.crit ? '#fff3b0' : def.accent, options.heavy ? 12 : 7));
      if (stageIdx === 2) present(() => session.burst(cx, cy, '#ffffff', 6));
    } else {
      present(() => spawnSwingSparks(session.particles, () => session.rng.effects(), cx, cy, fx, fy, def.color, session.lowDetail));
    }
  }

  /** 火球：朝自动锁定目标（无目标按朝向）发射，并带轻微追踪 */
  function castFireball(element: NonNullable<Projectile['element']> = 'fire'): void {
    const split=session.entities.canSpawnProjectiles?.(3) && session.pages?.relics.canSplit();
    const batch = session.entities.spawnProjectiles(split ? 3 : 1, (index = 0) => {
      const p = session.player;
      const { x: fx, y: fy } = session.aimVec();
      const speed = FIREBALL_SPEED;
      const angle=index===0?0:index===1?0.32:-0.32;
      return {
        x: p.x + fx * 16,
        y: p.y - 12 + fy * 12,
        vx: (fx*Math.cos(angle)-fy*Math.sin(angle))*speed,
        vy: (fy*Math.cos(angle)+fx*Math.sin(angle))*speed,
        life: FIREBALL_LIFETIME,
        trail: 0,
        owner: 'player',
        kind: 'fireball', element,
        dmg: Math.ceil(session.fireballDamage()*(split?0.52:1)),
        target: index ? undefined : liveTarget(session.lockTarget, session.activeMonsters()) ?? undefined,
        crit: session.rng.combat() < 0.12,
      };
    });
    if (!batch) return;
    if (split) session.pages?.relics.split();
    session.progression?.training.group(batch,practiceAction('spell'));
    session.flight.append(...batch);
    present(() => {
      const origin = session.heroCastOrigin();
      if(element==='fire' && !session.suppressImpacts && typeof session.spawnSlashArc==='function')
        showSkillCue(session,flameCue(origin,Math.atan2(batch[0].vy,batch[0].vx),false));
      session.burst(origin.x, origin.y, SPELL_EFFECTS[element].flight.secondary, 6);
    });
    present(() => session.audio.play(SPELL_EFFECTS[element].flight.sound));
  }

  return { applySwordHit, castFireball };
}
