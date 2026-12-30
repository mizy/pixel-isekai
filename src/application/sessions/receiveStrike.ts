import type { FighterPort } from './fighterPort';
import { barrierImpact, playerImpact, protectionFlags } from '../../combat';
import { type Monster, incomingDamage, strikePower } from '../../data';
import type { PlayState } from './state';
import { present } from './battleFeedback';
import { clearStrike } from './sight';

export function receiveStrike(
  session: FighterPort<
    'progression' | 'entities' | 'actions' | 'activeCollision' | 'addFloater' | 'audio' | 'motion' | 'skills' | 'vitals' | 'player'
  >,
  dmg: number,
  from: Monster | null,
  armor: number,
  damageMonster: PlayState['damageMonster'],
  source: object | null = from,
) {
  const p = session.player;
  const practice=session.progression?.training;
  dmg = incomingDamage(dmg, (session.skills.guard ?? 0)+(p.growth?.guard??0), armor);
  if(dmg>0 && Number.isFinite(dmg) && p.hp>0 && p.invulnT>0) practice?.evade();
  if (dmg > 0 && Number.isFinite(dmg) && p.invulnT <= 0 && session.actions?.parry()) {
    practice?.credit(practice.action('shield'));
    session.motion.protect(0.35);
    present(() => session.addFloater(p.x, p.y - 38, '盾反！', '#99f7ff'));
    present(() => session.audio.play('shield'));
    if (
      from &&
      Math.hypot(from.x - p.x, from.y - p.y) <= 60 &&
      clearStrike(p, from, session.activeCollision().isSolidAt)
    ){
      session.actions.counterWindow?.(from);
      if(from.fieldBoss==='broken_thread_knight')session.entities.monsterActions(from)?.parried();
      damageMonster(from, strikePower('parry', session.skills.parry ?? 0, p.level,0,p.growth), 'skill', { stun: 0.35, kb: 5, color: '#a9edff' });
    }
    return { kind: 'parry' } as const;
  }
  if (source && session.actions?.crowdProtected?.(source)) return null;
  const raw=dmg;
  if (session.actions?.shield === 'guard') dmg = Math.ceil(dmg * 0.35);
  const hit = session.vitals.damage(dmg, protectionFlags(p));
  if (!hit) return null;
  if(hit.blocked) practice?.credit(practice.action(hit.blocked));
  else if(dmg<raw) practice?.credit(practice.action('shield'));
  const impact = playerImpact(p, session.skills.ward, from, hit);
  if (source && hit.damage > 0) session.actions?.injuredBy?.(source, session.skills.ward);
  session.motion.receiveHit(impact.timers);
  return { kind: 'resolved', impact, dmg, damage: hit.damage } as const;
}

// A projectile can spend the brush barrier even during ordinary invulnerability.
export function absorbProjectile(session: FighterPort<'progression' | 'player' | 'motion' | 'actions' | 'dash'>) {
  const p = session.player;
  if (
    !protectionFlags(p).barrier ||
    session.actions?.shield === 'parry' ||
    (session.dash?.dmg === 0 && p.invulnT > 0)
  )
    return false;
  const practice=session.progression?.training;
  practice?.credit(practice.action('barrier'));
  session.motion.receiveHit(barrierImpact(p.invulnT));
  return true;
}
