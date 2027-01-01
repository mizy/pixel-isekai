import { onDuty, type ResidentMemory } from '../../characters';
import type { EntitySystem, WorldEntity, createWorldSpace } from '../../world';
import { decideResidents } from '../sessions/residentDecisions';

type Space = ReturnType<typeof createWorldSpace>;
type Point = Readonly<{ x: number; y: number }>;
function recall(n: WorldEntity): ResidentMemory | undefined {
  const { alarmId, alarmX, alarmY, alarmSeconds, warnedBy } = n.traits;
  if (
    typeof alarmId !== 'string' ||
    typeof alarmX !== 'number' ||
    typeof alarmY !== 'number' ||
    typeof alarmSeconds !== 'number'
  )
    return;
  return {
    last: { id: alarmId, x: alarmX, y: alarmY },
    seconds: alarmSeconds,
    observed: Number(n.traits.observed ?? 0),
    escaping: n.traits.escaping === true,
    source: typeof warnedBy === 'string' ? warnedBy : undefined,
  };
}

export function createResidentSystem(space: Space, hourAt: (tick: number) => number, dt = 0.15): EntitySystem {
  if (!Number.isFinite(dt) || dt <= 0 || dt > 1) throw Error('Invalid resident time step');
  return (frame) => {
    const hours = hourAt(frame.tick);
    if (!Number.isFinite(hours) || hours < 0 || hours >= 24) throw Error('Invalid hour');
    function work(n:WorldEntity){
      if(!n.links?.work||!onDuty(hours,Number(n.traits.leave??8),Number(n.traits.returnAt??18)))return;
      const goal=frame.related(n.id,'work');
      if(goal?.space===space.id)return goal;
    }
    const get = decideResidents(frame, space.id, space.circleBlocked, dt, recall, (n) => ({
      glance: Number(n.traits.glance ?? 0),
      away: Number(n.traits.away ?? 0),
    }),work);
    return frame
      .select({ resident: true })
      .filter((n) => n.space === space.id)
      .map((n) => {
        const { chosen, memory, attention, witnessed } = get(n.id)!;
        const t = n.traits;
        const speed = Number(t.speed ?? 20);
        const leave = Number(t.leave ?? 8),
          returnAt = Number(t.returnAt ?? 18);
        if (!Number.isFinite(speed) || speed < 0 || ![leave, returnAt].every((v) => v >= 0 && v < 24))
          throw Error('Invalid routine');
        let action: string = chosen.action;
        let target: Point | undefined;
        if (action === 'evade' || action === 'cover') target = chosen.target;
        if (action === 'routine' && t.mobile === true) {
          const job=work(n);
          for(const goal of [job,frame.related(n.id,'home')]){
            if(goal?.space!==space.id)continue;
            const duty=goal===job;
            const door = { x: Number(goal.traits.doorX ?? goal.x), y: Number(goal.traits.doorY ?? goal.y) };
            target = space.waypoint(n, door);
            action = !target
              ? 'blocked'
              : n.x === door.x && n.y === door.y
                ? duty
                  ? 'work'
                  : 'home'
                : duty
                  ? 'commute'
                  : 'return';
            if(target)break;
          }
        }
        let point: Point = n;
        if (target) {
          const dx = target.x - n.x,
            dy = target.y - n.y;
          const f = Math.min(1, (speed * dt) / (Math.hypot(dx, dy) || 1));
          point = space.move(n, dx * f, dy * f, 4);
          if ((dx || dy) && point.x === n.x && point.y === n.y) action = 'blocked';
        }
        const look = chosen.target ?? point;
        const dx = look.x - n.x,
          dy = look.y - n.y;
        const length = Math.hypot(dx, dy);
        return {
          id: n.id,
          position: { space: n.space, x: point.x, y: point.y },
          traits: {
            activity: action, witnessed,
            faceX: length ? dx / length : (t.faceX ?? null),
            faceY: length ? dy / length : (t.faceY ?? null),
            glance: attention.glance,
            away: attention.away,
            observed: memory?.observed ?? null,
            escaping: memory?.escaping ?? null,
            alarmId: memory?.last.id ?? null,
            alarmX: memory?.last.x ?? null,
            alarmY: memory?.last.y ?? null,
            alarmSeconds: memory?.seconds ?? null,
            warnedBy: memory?.source ?? null,
          },
        };
      });
  };
}
