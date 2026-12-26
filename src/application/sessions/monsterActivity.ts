import {
  COLOR,
  STRONGHOLDS,
  STRONGHOLD_BY_ID,
  SUPPRESS_RADIUS,
  strongholdAnchorPos,
  type StrongholdId,
} from '../../data';
import { monsterTurn, monsterStride, eraserTurn, type MonsterStep } from '../../characters';
import type { PlayState } from './state';

export function createMonsterActivity(
  session: Pick<
    PlayState,
    | 'strongholds'
    | 'player'
    | 'monsters'
    | 'entities'
    | 'updateEraser'
    | 'monsterSuppressed'
    | 'burst'
    | 'story'
    | 'onFirstRespawn'
    | 'mode'
    | 'world'
    | 'damagePlayer'
    | 'rng'
    | 'damageAnchor'
    | 'setThought'
    | 'addToast'
    | 'saveNow'
  >,
) {
  // ---------- 主世界魔物 ----------
  function monsterSuppressed(m: PlayState['monsters'][number]): boolean {
    if (m.strongholdId) {
      const ss = session.strongholds[m.strongholdId as StrongholdId];
      if (ss?.captured) return true;
    }
    for (const def of STRONGHOLDS) {
      if (!session.strongholds[def.id]!.captured) continue;
      const pos = strongholdAnchorPos(def);
      if (Math.hypot(m.homeX - pos.x, m.homeY - pos.y) < SUPPRESS_RADIUS) return true;
    }
    return false;
  }

  function updateMonsters(dt: number): void {
    const p = session.player;
    if (!Number.isFinite(dt) || dt < 0) return;
    for (const m of session.monsters) {
      if (!session.entities.advanceMonsterTimers(m, dt, 'world')) continue;
      if (m.role === 'tide') {
        if (!m.dead) session.updateEraser(m, dt);
        continue;
      }
      // 死亡倒计时、复活与压制写入全部交给 characters 怪物登记表命令，
      // 这里只读取冻结结果并触发剧情与特效。
      const maySuppress = m.dead ? m.respawnT <= dt : m.role !== 'guard';
      const suppressed = maySuppress && session.monsterSuppressed(m);
      const life = session.entities.advanceMonsterLife(m, dt, suppressed, m.role !== 'guard');
      if (life === null) continue;
      if (life.outcome === 'dead') continue;
      if (life.outcome === 'respawned') {
        session.burst(life.x, life.y - 8, '#b58cff', 8);
        if (m.role === 'normal' || m.role === 'guard') {
          session.onFirstRespawn(m);
        }
        continue;
      }
      if (life.outcome === 'suppressed') {
        session.burst(life.x, life.y - 8, '#7fe7ff', 6);
        continue;
      }
      if (life.outcome !== 'active') continue;
      if (session.entities.consumeMonsterStun(m, dt)) continue;
      const turn = monsterTurn(m, session.mode === 'play' ? p : null, dt, samples, blocked);
      if (!turn) continue;
      Object.assign(m, turn.state);
      if (turn.step) moveMonster(m, turn.step);
      if (turn.hit) session.damagePlayer(m.dmg, m);
    }
  }

  const samples = { behavior: () => session.rng.behavior() };
  const blocked = (x: number, y: number, r: number) => session.world.circleBlocked(x, y, r);

  function moveMonster(m: PlayState['monsters'][number], step: MonsterStep) {
    const { x, y } = m;
    session.world.moveWithCollision(m, step.vx, step.vy, step.radius);
    Object.assign(m, monsterStride(step, Math.hypot(m.x - x, m.y - y), m.animT));
  }

  /** 夜潮擦除团：无视玩家，直奔墨锚；贴身时才会擦到玩家 */
  function updateEraser(m: PlayState['monsters'][number], dt: number): void {
    const p = session.player;
    const id = m.strongholdId as StrongholdId | undefined;
    const st = id ? session.strongholds[id] : null;
    const def = id ? STRONGHOLD_BY_ID[id] : null;
    if (!st || !def || !st.captured) {
      session.entities.retireMonster(m);
      return;
    }
    if (session.entities.consumeMonsterStun(m, dt)) return;
    const turn = eraserTurn(m, p, strongholdAnchorPos(def), dt);
    if (!turn) return;
    Object.assign(m, turn.state);
    if (turn.touch) session.damagePlayer(m.dmg, m);
    if (turn.step) moveMonster(m, turn.step);
    if (turn.stop) Object.assign(m, turn.stop);
    if (turn.hitAnchor) session.damageAnchor(m);
  }

  function onFirstRespawn(m: PlayState['monsters'][number]): void {
    if (!session.story.recordRespawn()) return;
    session.setThought('我怎么没被刷回去？', 3.6);
    session.addToast('镇民见怪不怪：「魔物嘛，过一会儿就刷新了。」', COLOR.text);
    session.burst(m.x, m.y - 8, '#b58cff', 12);
    session.saveNow();
  }

  return {
    monsterSuppressed,
    updateMonsters,
    updateEraser,
    onFirstRespawn,
  };
}
