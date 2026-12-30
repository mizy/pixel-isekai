import { MONSTER_STRIKE, FIELD_BOSSES, knightThrust, wildContact, fieldZones, type Monster, type FieldBoss } from '../../../data';
import { clearPath, offset, type Blocked } from '../../movement/step';
import { facing } from '../../appearance/facing';
import type { PlayerSight } from '../perception/range';

type Actor = Readonly<Pick<Monster, 'x'|'y'|'targetX'|'targetY'|'attackT'|'castT'>>;

// Snap only floating-point residue at the 60 Hz phase boundaries.
function countdown(value: number, dt: number) {
  const next = value - dt;
  if (next < 1e-9) return 0;
  return Math.abs(next - MONSTER_STRIKE.contact) < 1e-9 ? MONSTER_STRIKE.contact : next;
}

export function fieldBossTurn(id: FieldBoss, m: Actor, player: PlayerSight | null, dt: number,
  timers: { attackCd:number; idleT:number }, blocked: Blocked) {
  const spec = FIELD_BOSSES[id];
  if (m.castT > 0) {
    const castT = countdown(m.castT,dt);
    return {state:{...timers,castT,attackT:castT ? 0 : MONSTER_STRIKE.duration},step:null,hit:false};
  }
  if (m.attackT > 0) {
    const attackT = countdown(m.attackT,dt);
    let hit = false;
    if (m.attackT > MONSTER_STRIKE.contact && attackT <= MONSTER_STRIKE.contact && player) {
      hit = id==='broken_thread_knight'
        ? wildContact(knightThrust(m),player) && clearPath(m,player,blocked,0)
        : fieldZones(id,m).some(zone => {
        const distance = Math.hypot(zone.x-player.x,zone.y-player.y);
        return distance >= zone.inner && distance <= zone.outer;
      }) && clearPath(m,player,blocked,0);
    }
    return {state:{...timers,attackT,attackCd:attackT ? 0 : spec.recovery},step:null,hit};
  }
  if (timers.attackCd > 0) return {state:timers,step:null,hit:false};
  if (!player || player.invulnT >= 1.5) return null;
  const target = offset(m,player);
  if (target.distance > spec.reach || !clearPath(m,player,blocked,0)) return null;
  return {state:{...timers,castT:spec.windup,dir:facing(target.dx,target.dy),
    targetX:player.x,targetY:player.y},step:null,hit:false};
}
