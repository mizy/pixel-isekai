import { decideResidents } from './residentDecisions';
import { residentIntent } from '../../characters';
import { createEntityFrame, type WorldEntity } from '../../world';
import { DIR_VEC, type Npc } from '../../data';
import type { PlayState } from './state';

type Context = Readonly<
  Pick<PlayState, 'player' | 'npcs' | 'monsters' | 'entities' | 'world' | 'simTick' | 'sceneGeneration'>
>;
type Intent = ReturnType<typeof residentIntent>;

// No references to game actors escape into the observation frame.
export function townFrame(s: Context) {
  const space = 'world';
  const rows: WorldEntity[] = [{ id: 'player', space, x: s.player.x, y: s.player.y, traits: { player: true } }];
  for (const n of s.npcs) {
    const home = 'home/' + n.id;
    rows.push(
      { id: home, space, x: n.homeX, y: n.homeY, traits: { home: true } },
      {
        id: 'npc/' + n.id,
        space,
        x: n.x,
        y: n.y,
        traits: {
          resident: true,
          mobile: n.wander,
          identity: n.id,
          faceX: DIR_VEC[n.dir][0],
          faceY: DIR_VEC[n.dir][1],
        },
        links: { home },
      },
    );
  }
  for (const m of s.monsters)
    if (!m.dead && m.hp > 0 && s.entities.monsterTracked(m))
      rows.push({
        id: 'monster/' + s.entities.monsterId(m),
        space,
        x: m.x,
        y: m.y,
        traits: { threat: true, kind: m.kind },
      });
  return createEntityFrame(s.simTick, rows);
}

export function createResidentSense(s: Context) {
  let minds = new WeakMap<Readonly<Npc>, Intent>();
  let scene = -1;
  let elapsed = 0;
  function observe(dt: number) {
    const generation = s.sceneGeneration();
    if (scene !== generation) {
      scene = generation;
      minds = new WeakMap();
      elapsed = 0;
    }
    elapsed += dt;
    if (!s.npcs.length || (elapsed < 0.15 && minds.has(s.npcs[0]))) return;
    const frame = townFrame(s);
    const current = new Map(s.npcs.map((n) => ['npc/' + n.id, n]));
    const intent = decideResidents(
      frame,
      'world',
      s.world.circleBlocked,
      elapsed,
      (n) => minds.get(current.get(n.id)!)?.memory,
      (n) => minds.get(current.get(n.id)!)?.attention,
    );
    for (const [id, n] of current) minds.set(n, intent(id)!);
    elapsed = 0;
  }
  return Object.freeze({ observe, read: (n: Readonly<Npc>) => minds.get(n) });
}
