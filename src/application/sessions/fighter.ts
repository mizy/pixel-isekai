import { outgoingDamage, recordContact } from './strikeRules';
import type { PracticeAction } from '../../progression';
import type { DamageSource } from '../../combat';
import { weaponFlourish } from './battleFeedback';
import { createCpuArena } from '../../memory';
import { createParticleCloud } from '../../effects';
import { createPages } from './pages';
import { equipmentMana } from './playerCreation';
import { brushAvailable, kitBonus, type Kit } from '../../data';
import { skillUnlocked, type ProgressionSnapshot } from '../../progression';
import {
  createBattleActions,
  createCasting,
  lockAim,
  lockDirection,
  targetCenterY,
  skillCooldownDuration,
  type PendingSkill,
} from '../../combat';
import {
  ACTIVE_SKILL_BY_ID, ACTIVE_SKILL_IDS, ACTIVE_SKILL_RANK_KEY,
  DIR_VEC,
  SKILL_SLOT_KEYS,
  combatSlots,
  DEFAULT_SKILL_SLOTS,
  type ActiveSkillId,
  type Monster,
  type WeaponDef,
} from '../../data';
import { createWeaponStrikes } from './attackResolution';
import { createCombatInput } from './battleControls';
import { createFighterMovement } from './movement';
import { createPlayerRuntime } from './initialActors';
import { createWeaponActions } from './playerActions';
import { createSkillPhases } from './skillPhases';
import { absorbProjectile, receiveStrike } from './receiveStrike';
import { LOCK_CANCEL_RANGE, dirFromVec, facingVector } from './rules';
import type { FighterPort } from './fighterPort';
import type { SkillResult } from './commands';

type Aim = Readonly<Pick<Monster, 'x' | 'y' | 'kind'>>;
type Intent = Readonly<{
  aim?: Aim;
  target?: Monster;
  x?: number;
  y?: number;
  hold?: boolean;
  action?: 'kick' | 'throw' | 'attack' | 'jump' | 'jump_attack' | ActiveSkillId;
}>;
type Host = FighterPort<
  | 'physics' | 'physicsOwner'
  | 'activeMonsters'
  | 'activeCollision'
  | 'damageMonster'
  | 'rng'
  | 'entities'
  | 'flight'
  | 'audio'
  | 'spawnSlashArc'
  | 'addShake'
> & {
  onSwing(stage: number): void;
  onRelease(id: ActiveSkillId): void;
};
type Build = Readonly<{
  x: number;
  y: number;
  weapon: WeaponDef;
  weaponRecord?: Omit<import('../../data').Wielded, 'life' | 'id'>;
  gear?: Readonly<{
    tone?: import('../../data').BrushTone;
    kit?: Kit;
    boots?: boolean;
    cloak?: boolean;
    amulet?: boolean;
    crown?: boolean;
    relics?: readonly string[];
  }>;
  level: number;
  practice?: import('../../data').PracticeHistory;
  skillSlots: readonly ActiveSkillId[];
  ranks: Partial<ProgressionSnapshot['skills']>;
  brush: boolean;
  candidate?: Readonly<{id:ActiveSkillId;mp:number;windup:number;recover:number;cooldown:number;radius?:number}>;
  initial?: Readonly<{
    lessons?: readonly ActiveSkillId[]; hp: number; mp: number; exp: number; dir: string; fireLearned: boolean;
    cooldowns?: Partial<Record<ActiveSkillId, number>>;
    pages?: Readonly<{ring:number;undo:number}>;
  }>;
}>;

// Detached combatant. The arena owns opponents, terrain, projectiles and the
// recording. The same commands as adventure mode own all player state.
export function createFighter(build: Build, host: Host) {
  const { level, weapon, brush, gear } = build;
  const initial = build.initial;
  const candidate=build.candidate;
  function trialDefinitions() {
    if(!candidate)return ACTIVE_SKILL_BY_ID;
    const {id,mp,windup,recover,cooldown,radius}=candidate;
    const base=ACTIVE_SKILL_BY_ID[id];
    if(!base?.action || ![mp,windup,recover,cooldown].every(n=>Number.isFinite(n)&&n>=0) ||
       !Number.isInteger(mp) || (radius!==undefined && (base.action.kind!=='pulse'||!Number.isFinite(radius)||radius<=0)))
      throw Error('Invalid skill trial');
    const action=base.action.kind==='pulse' ? {...base.action,radius:radius??base.action.radius} : base.action;
    return {...ACTIVE_SKILL_BY_ID,[id]:{...base,mp,windup,recover,cooldown,action}};
  }
  const definitions=trialDefinitions();
  const pages = gear?.relics?.length || initial?.pages ? createPages() : undefined;
  pages?.restore(gear?.relics, initial?.pages);
  const {guard:armor,hp:equipmentHp} = kitBonus(gear?.kit);
  if (!brushAvailable(level, gear?.tone)) throw Error('Locked brush tone');
  const access = { lessons: initial?.lessons ?? ACTIVE_SKILL_IDS, level, family: weapon.family, sword: true, hasFireball: initial?.fireLearned ?? true, rewriteUnlocked: brush };
  const activeSkillUnlocked = (id: ActiveSkillId) => skillUnlocked(ACTIVE_SKILL_RANK_KEY[id], access);
  const slots = build.skillSlots.length ? combatSlots(build.skillSlots) : [];
  if (
    build.skillSlots.length !== slots.length ||
    slots.some((id, i) => id !== build.skillSlots[i] || (!initial && !activeSkillUnlocked(id)))
  )
    throw Error('Invalid or locked skill slots');
  const arena = createCpuArena(4096);
  const runtime = createPlayerRuntime(arena);
  const { player: p, motion, progression, vitals, cooldowns } = runtime.reset(build);
  progression.restore({
    level,
    exp: initial?.exp,
    practice: build.practice,
    skillPoints: 0,
    skillSlots: slots.length ? slots : DEFAULT_SKILL_SLOTS,
    skills: { ...progression.read().skills, ...build.ranks },
  });
  const { skills } = progression.read();
  const skillSlots = Object.freeze(slots);
  vitals.restore(level, !!gear?.cloak, initial?.hp ?? Number.MAX_SAFE_INTEGER, initial?.mp ?? Number.MAX_SAFE_INTEGER, equipmentHp);
  if (initial) {
    if (!motion.face(initial.dir as keyof typeof DIR_VEC)) motion.face('down');
    for (const id of Object.keys(ACTIVE_SKILL_RANK_KEY) as ActiveSkillId[]) {
      const seconds = initial.cooldowns?.[id];
      if (seconds) cooldowns.start(id, seconds);
    }
  }
  const skillRank = (id: ActiveSkillId) => skills[ACTIVE_SKILL_RANK_KEY[id]];
  const particles = createParticleCloud(arena, 32);
  let equipped = build.weaponRecord && { ...build.weaponRecord, id: weapon.id, life: Symbol() };
  const actions = createBattleActions(undefined, () => equipped),
    casting = createCasting();
  let closed = false;
  let input: Intent = {};
  let aim: Aim | undefined;
  function direction() {
    return lockDirection(
      p,
      aim ? { x: aim.x, centerY: targetCenterY(aim.y, aim.kind === 'goblin_king') } : null,
      LOCK_CANCEL_RANGE,
    );
  }
  const noop = () => {};
  const port = {
    ...host,
    progression,
    motion,
    cooldowns,
    vitals,
    actions,
    casting,
    particles,
    skills,
    skillSlots,
    player: p,
    activeSkillUnlocked,
    skillRank,
    weaponDef: () => weapon,
    equipment: { sword: true, boots: !!gear?.boots, tone: gear?.tone, kit: gear?.kit },
    pages,
    story: { tryRewrite: noop },
    burst: noop,
    addFloater: noop,
    addToast: noop,
    lowDetail: true,
    suppressImpacts: true,
    mpRegenRate: () => equipmentMana(!!gear?.amulet, gear?.kit),
    skillCooldown: (id: ActiveSkillId) => skillCooldownDuration(id, skillRank(id),definitions[id].cooldown),
    mode: 'play' as const,
    input: {
      axis: () => ({ x: input.x ?? 0, y: input.y ?? 0, mag: Math.hypot(input.x ?? 0, input.y ?? 0) }),
      isSprinting: () => false,
    },
    down: (key: string) => !!input.hold && key === SKILL_SLOT_KEYS[skillSlots.indexOf('parry')],
    pressed: () => false,
    sceneGeneration: () => Number(closed),
    heroCastOrigin: () => ({ x: p.x, y: p.y - 12 }),
    get pendingSkill() {
      return casting.read();
    },
    get jBuffered() {
      return actions.buffered;
    },
    get lockTarget() {
      return actions.target;
    },
    get dash() {
      return actions.dash;
    },
    get jump() {
      return actions.jump;
    },
    monsterCenterY: (m: Monster) => targetCenterY(m.y, m.kind === 'goblin_king'),
    // An AI can aim only at its last observation. Never auto-acquire a hidden opponent.
    updateAutoLock: noop,
    aimVec: () => lockAim(direction(), facingVector(p)),
    faceLock() {
      const v = direction();
      if (v) motion.face(v);
    },
    startSwing() {
      weapons.startSwing();
      host.onSwing(p.attackStage);
    },
    executeSkill(id: ActiveSkillId, target: Monster | null, dir?: PendingSkill['gustDirection']) {
      host.onRelease(id);
      buttons.executeSkill(id, target, dir);
    },
    swordDamage: () => weapons.swordDamage(),
    fireballDamage: () => weapons.fireballDamage(),
    castFireball: (element?: 'fire' | 'ice') => strikes.castFireball(element),
    applySwordHit: () => strikes.applySwordHit(),
    stepBonus: () => buttons.stepBonus(),
    addHitstop: (sec: number, stagger?: number) => buttons.addHitstop(sec, stagger),
    pressAttack: () => buttons.pressAttack(),
    tryActiveSkill: (id: ActiveSkillId, slot: number) => buttons.tryActiveSkill(id, slot),
    rewriteBarrierDur: () => buttons.rewriteBarrierDur(),
    rewriteStunDur: () => buttons.rewriteStunDur(),
    executeRewrite: () => buttons.executeRewrite(),
    startJump: () => phases.startJump(),
    armJumpAttack: () => phases.armJumpAttack(),
    findInteractable: () => null,
    cancelJump: () => phases.cancelJump(),
    startGust: (dir?: PendingSkill['gustDirection']) => phases.startGust(dir),
    startJumpSlash: (m: Monster | null) => phases.startJumpSlash(m),
    executeCrescent: () => phases.executeCrescent(),
    executeFrost: (id?: ActiveSkillId) => phases.executeFrost(id),
    executeStarlight: () => phases.executeStarlight(),
    landJumpSlash: () => phases.landJumpSlash(),
  };
  const weapons: ReturnType<typeof createWeaponActions> = createWeaponActions(port);
  const buttons: ReturnType<typeof createCombatInput> = createCombatInput(port,definitions);
  const strikes: ReturnType<typeof createWeaponStrikes> = createWeaponStrikes(port);
  const phases: ReturnType<typeof createSkillPhases> = createSkillPhases(port,definitions);
  const movement = createFighterMovement(port);
  function step(dt: number, command: Intent): SkillResult | undefined {
    if (closed || p.hp <= 0) return 'inactive';
    input = command;
    if (input.aim) {
      aim = { x: input.aim.x, y: input.aim.y, kind: input.aim.kind };
      actions.lock(
        input.target && !input.target.dead && host.activeMonsters().includes(input.target)
          ? input.target
          : null,
      );
    } else if (input.action && (['kick','throw'].includes(input.action) || definitions[input.action as ActiveSkillId]?.action?.kind==='launch')) {
      aim = undefined;
      actions.lock(null);
    }
    pages?.advance(dt, p);
    const echo = pages?.relics.tick(dt);
    if (echo && host.activeMonsters().includes(echo.target)) {
      host.damageMonster(echo.target, echo.damage, 'skill', { stun: echo.stun, kb: echo.kb });
    }
    particles.advance(dt);
    movement.tickPlayerTimers(dt);
    phases.updateCombat(dt);
    const id = input.action;
    let result: SkillResult | undefined;
    if (id === 'kick' || id==='throw') {
      result = buttons.useProp(id,input.aim) ? 'accepted' : 'invalid';
    } else if (id === 'jump') {
      if (!phases.startJump()) return 'busy';
      actions.buffer(false);
      result = 'accepted';
    } else if (id === 'jump_attack') {
      if (!phases.armJumpAttack()) return 'busy';
      actions.buffer(false);
      result = 'accepted';
    } else if (id === 'attack') {
      if (actions.jump && !actions.jump.attack) {
        result = phases.armJumpAttack() ? 'accepted' : 'busy';
        actions.buffer(false);
      } else buttons.pressAttack();
    } else if (id) {
      result = id === 'rewrite' ? buttons.castSkill(id) : buttons.tryActiveSkill(id, skillSlots.indexOf(id));
      if (result === 'accepted' && (id === 'parry' || id === 'dodge')) host.onRelease(id);
    }
    movement.movePlayer(dt);
    return result;
  }
  function receive(dmg: number, from: Monster | null, source?: object, attack?: object) {
    if (closed || p.hp <= 0) return null;
    if (attack && !port.actions.firstContact(attack)) return null;
    if (!from && absorbProjectile(port)) return { kind: 'absorbed' } as const;
    const result = receiveStrike(port, dmg, from, armor, host.damageMonster, source);
    if (!result || result.kind === 'parry') return result;
    const { impact } = result;
    if (impact.kind === 'hurt') {
      const past = impact.lethal && pages?.rewind();
      if (past) {
        motion.respawn(past);
        vitals.heal(past.hp);
        return { ...result, restored: past.hp };
      }
      if (from) pages?.relics.queue(from, result.dmg, true);
    }
    if (impact.kind === 'hurt' && impact.displacement)
      motion.displace(host.activeCollision(), impact.displacement.dx, impact.displacement.dy);
    return result;
  }
  function read() {
    const cast = casting.read(),
      hit = actions.swingContact;
    return Object.freeze({
      x: p.x,
      y: p.y,
      hp: p.hp,
      mp: p.mp,
      maxMp: p.maxMp,
      dir: p.dir,
      heading: p.heading,
      moving: p.moving,
      animT: p.animT,
      attackT: p.attackT,
      attackCd: p.attackCd,
      attackStage: p.attackStage,
      attackElapsed: p.attackElapsed,
      attackDur: p.attackDur,
      hitAt: p.attackHitAt,
      combo: p.comboNext,
      buffered: actions.buffered,
      contactAt: hit?.elapsed,
      critical: hit?.critical,
      angle: hit?.angle,
      credit: hit?.freeze,
      hurtT: p.hurtT,
      flashT: p.flashT,
      castT: p.castT,
      starStaff: p.castT>0 && pages?.has('staff') ? actions.spell : undefined,
      invulnT: p.invulnT,
      recoverT: p.recoverT,
      barrierT: p.barrierT,
      starlightT: p.starlightT,
      starlightCharges: p.starlightCharges,
      pending: cast?.id,
      windup: cast?.windup,
      remaining: cast?.t,
      shield: actions.shield,
      leap: actions.jump ? 1 - actions.jump.t / actions.jump.total : undefined,
      dash: actions.dash ? dirFromVec(actions.dash.vx, actions.dash.vy) : undefined,
      defense: actions.defense?.kind,
      defenseProgress: actions.defense?.progress,
      freeze: actions.freeze,
    });
  }
  return Object.freeze({
    step,
    interrupt: () => casting.cancel(),
    receive,
    read,
    contribution: progression.training.pending,
    shotAction: progression.training.shot,
    outgoingDamage(source: DamageSource, raw: number, action?: PracticeAction) {
      return closed ? 0 : outgoingDamage(port, source, raw, action);
    },
    recordContact(source: DamageSource, action: PracticeAction | undefined, enemy: Monster, applied: number) {
      if (closed) return;
      const proof = recordContact(port, source, action, enemy, applied, enemy.dead);
      if (!proof || !equipped) return;
      if (proof.first) equipped = { ...equipped, deed: proof.deed };
      return weaponFlourish(proof, p, enemy.x, enemy.y);
    },
    resume: actions.resume,
    cooldown: cooldowns.remaining,
    heal: (amount: number) => !closed && p.hp > 0 && vitals.heal(amount),
    dispose() {
      if (closed) return;
      closed = true;
      pages?.clear();
      casting.dispose();
      actions.dispose();
      particles.dispose();
      runtime.dispose();
    },
  });
}
