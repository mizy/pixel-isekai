import { SPELL_EFFECTS } from '../../data';
import type { SkillPoint } from '../skills/strikes';

export type ImpactOptions = Readonly<{
  crit?: boolean;
  heavy?: boolean;
  color?: string;
  kb?: number;
  stun?: number;
  launch?: boolean;
}>;

function push(from: SkillPoint, to: SkillPoint, strength: number) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy) || 1;
  return { dx: (dx / distance) * strength, dy: (dy / distance) * strength };
}

// Facing is locked for the entire windup. Apply before lethal checks and hit feedback.
export function shellDamage(target: SkillPoint & Readonly<{kind:string;fieldBoss?:string;castT:number;targetX:number;targetY:number}>,
  attacker:SkillPoint, damage:number) {
  if((target.kind!=='shell_beetle'&&target.fieldBoss!=='broken_thread_knight')||target.castT<=0)return damage;
  const dx=target.targetX-target.x, dy=target.targetY-target.y;
  const front=(attacker.x-target.x)*dx+(attacker.y-target.y)*dy;
  return front>0 ? Math.ceil(damage/2) : damage;
}

export function monsterImpact(
  target: SkillPoint & Readonly<{ kind: string; role?: string; stunT?: number }>,
  attacker: SkillPoint, source: 'sword' | 'fire' | 'ice' | 'skill', opts: ImpactOptions, lethal: boolean,
) {
  const crit = opts.crit === true;
  const king = target.kind === 'goblin_king';
  const kb = target.role === 'tide' ? Math.min(6, opts.kb ?? 4) : (opts.kb ?? 7);
  const element = source === 'skill' || source === 'sword' ? undefined : SPELL_EFFECTS[source].impact;
  const color = crit ? '#ffe45c' : element?.color ?? (source === 'skill' ? (opts.color ?? '#dffcff') : '#ffffff');
  return {
    hurtT: 0.24, flashT: crit ? 0.2 : 0.16, crit,
    sound: crit ? 'crit' : opts.heavy ? 'heavy' : 'hit',
    color, scale: crit ? 1.3 : opts.heavy ? 1.15 : 1,
    textOffset: king ? 66 : 34, arcOffset: king ? 30 : 11,
    radius: crit ? 25 : opts.heavy ? 21 : 14,
    arcColor: element?.arc ?? (crit ? '#ffdb44' : '#68dfff'),
    burstColor: element?.frost ? '#97dcff' : target.kind === 'slime' ? '#9af0a0' : target.kind === 'eraser' ? '#d9dcf0' : '#c0e08a',
    particles: crit ? 10 : opts.heavy ? 9 : 5,
    displacement: king ? null : push(attacker, target, kb),
    stunT: !king && opts.stun && opts.stun > 0 ? Math.max(target.stunT ?? 0, opts.stun) : null,
    defeat: !lethal ? null : target.role === 'boss' ? 'boss' : 'monster',
  } as const;
}

type Defense = Readonly<{
  invulnT: number; barrierT: number; starlightT: number; starlightCharges: number;
}>;

export function protectionFlags(player: Defense) {
  return {
    invulnerable: player.invulnT > 0,
    barrier: player.barrierT > 0,
    starlight: player.starlightT > 0 && player.starlightCharges > 0,
  };
}

// Enemy projectiles can consume a barrier before the ordinary invulnerability check.
export function barrierImpact(invulnT: number) {
  return { barrierT: 0, invulnT: Math.max(invulnT, 0.7) } as const;
}

export function playerImpact(
  player: Defense & SkillPoint & { readonly level: number },
  ward: number, from: (SkillPoint & {readonly kind?:string}) | null,
  hit: Readonly<{ blocked?: 'barrier' | 'starlight' | null; lethal: boolean }>,
) {
  if (hit.blocked === 'barrier')
    return { kind: 'barrier', timers: barrierImpact(player.invulnT) } as const;
  if (hit.blocked === 'starlight') {
    const charges = player.starlightCharges - 1;
    return {
      kind: 'starlight',
      timers: {
        starlightCharges: charges, starlightT: charges <= 0 ? 0 : player.starlightT,
        invulnT: Math.max(player.invulnT, 0.8),
      },
    } as const;
  }
  return {
    kind: 'hurt', lethal: hit.lethal,
    timers: { invulnT: (player.level >= 2 ? 1.25 : 0.95) + ward * 0.25, hurtT: 0.26, flashT: 0.16 },
    displacement: from ? push(from, player, from.kind==='thread_soldier'?18:9) : null,
  } as const;
}

// The owner commits the receipt, then handles rewards or arena scoring.
export function resolveMonsterHit(
  target: Parameters<typeof shellDamage>[0] & Parameters<typeof monsterImpact>[0] & {readonly hp:number},
  attacker: SkillPoint, source: Parameters<typeof monsterImpact>[2], raw: number, options: ImpactOptions,
) {
  const amount = source === 'sword' ? shellDamage(target, attacker, raw) : raw;
  const impact = monsterImpact(target, attacker, source, options, target.hp <= amount);
  return { amount, impact: target.kind==='shell_beetle' && amount<raw ? {...impact,guarded:true} : impact };
}
