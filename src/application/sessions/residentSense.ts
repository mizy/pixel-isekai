import { decideResidents } from './residentDecisions';
import { residentIntent } from '../../characters';
import { createEntityFrame, type WorldEntity } from '../../world';
import { DIR_VEC, type Npc } from '../../data';
import type { PlayState } from './state';

type Context = Readonly<
  Pick<PlayState, 'player' | 'npcs' | 'monsters' | 'entities' | 'world' | 'simTick' | 'sceneGeneration'|'life'>
>;
type Intent = ReturnType<typeof residentIntent>;

// No references to game actors escape into the observation frame.
export function townFrame(s: Context) {
  const space = 'world';
  const rows: WorldEntity[] = [{ id: 'player', space, x: s.player.x, y: s.player.y, traits: { player: true } }];
  for (const n of s.npcs) {
    const p=s.life?.profile(n.id);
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
          ...(p?{caution:p.caution/100,interest:.5+p.curiosity*.025,reaction:.45-p.courage*.003}:{}),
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
  const alerts=new Set<string>();
  let scene = -1;
  let elapsed = 0;
  function observe(dt: number) {
    const generation = s.sceneGeneration();
    if (scene !== generation) {
      alerts.clear();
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
    alerts.clear();
    for(const [id,n] of current){
      const value=intent(id)!;
      minds.set(n,value);
      if(value.chosen.action!=='routine'&&value.chosen.action!=='attend')alerts.add(n.id);
    }
    elapsed = 0;
  }
  return Object.freeze({ observe,danger:(id:string)=>alerts.has(id), read: (n: Readonly<Npc>) => minds.get(n) });
}
